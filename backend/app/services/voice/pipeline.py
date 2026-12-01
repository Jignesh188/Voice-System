import asyncio
from datetime import datetime, timezone
import struct
from typing import Any

from fastapi import WebSocket

from app.core.config import settings
from app.core.logging import logger
from app.db.repositories import metric_repo, session_repo
from app.db.schemas.voice_session import ModelSnapshot, VoiceSession
from app.services.voice.llm import clean_for_tts, llm_service, resolve_groq_model
from app.services.voice.prompts import JUNK_TRANSCRIPTS
from app.services.voice.session_state import LatencyTracker, VoiceRuntimeState
from app.services.voice.stt import stt_service
from app.services.voice.tts import tts_service


class VoiceSessionOrchestrator:
    """Coordinates real-time STT -> LangChain Groq -> Kokoro TTS streaming over WebSocket."""

    def __init__(self, ws: WebSocket, state: VoiceRuntimeState, session_doc: VoiceSession) -> None:
        self.ws = ws
        self.st = state
        self.session_doc = session_doc

    async def send_json(self, data: dict[str, Any]) -> None:
        if self.st.closed:
            return
        async with self.st.send_lock:
            if self.st.closed:
                return
            try:
                await self.ws.send_json(data)
            except Exception:
                self.st.closed = True

    async def send_bytes(self, data: bytes) -> None:
        if self.st.closed:
            return
        async with self.st.send_lock:
            if self.st.closed:
                return
            try:
                await self.ws.send_bytes(data)
            except Exception:
                self.st.closed = True

    async def process_audio_frame(self, frame: bytes) -> None:
        barge_in, raw_audio, wait_ms = self.st.endpointer.push_frame(
            frame=frame,
            is_ai_active=self.st.is_ai_active(),
            client_playing=self.st.client_playing,
        )
        if barge_in:
            await self.interrupt_turn(reason="barge_in")

        if raw_audio is not None:
            if self.st.task and not self.st.task.done():
                await self.interrupt_turn(reason="new_user_turn")
            turn_id = self.st.next_turn_id()
            self.st.active_turn_id = turn_id
            self.st.task = asyncio.create_task(
                self.run_turn(pcm=raw_audio, turn_id=turn_id, endpoint_wait_ms=wait_ms)
            )

    async def start_text_turn(self, text: str) -> None:
        if self.st.task and not self.st.task.done():
            await self.interrupt_turn(reason="new_text_turn")
        turn_id = self.st.next_turn_id()
        self.st.active_turn_id = turn_id
        self.st.task = asyncio.create_task(
            self.run_turn(pcm=None, turn_id=turn_id, endpoint_wait_ms=0, direct_text=text)
        )

    async def interrupt_turn(self, reason: str = "barge_in") -> None:
        interrupted_turn = self.st.active_turn_id
        task = self.st.task
        if task and not task.done() and task is not asyncio.current_task():
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass

        self.st.client_playing = False
        self.st.output_pending = False
        self.st.playback_turn_id = None
        self.st.active_turn_id = None
        await self.send_json({"type": "interrupt", "turn_id": interrupted_turn, "reason": reason})

    async def reset_memory(self) -> None:
        await self.interrupt_turn(reason="memory_reset")
        self.st.history.clear()
        self.st.rolling_summary = ""
        self.st.summarized_up_to = 0
        self.st.memory_revision += 1
        self.st.reset_audio()
        await session_repo.reset_session_memory(self.session_doc)
        await self.send_json({"type": "reset_ack"})

    async def run_turn(
        self,
        pcm: bytes | None,
        turn_id: int,
        endpoint_wait_ms: int,
        direct_text: str | None = None,
    ) -> None:
        tracker = LatencyTracker(endpoint_wait_ms)
        spoken: list[str] = []
        was_interrupted = False
        user_text = ""

        try:
            if direct_text is not None:
                user_text = direct_text.strip()
                tracker.data["stt_ms"] = 0
            else:
                user_text = await stt_service.transcribe(
                    pcm or b"",
                    language=self.st.preferences.stt_language,
                )
                tracker.mark_stt()

            cleaned = user_text.lower().strip(" .!?\t\n")
            if len(user_text) < 2 or cleaned in JUNK_TRANSCRIPTS:
                await self.send_json({"type": "turn_done", "turn_id": turn_id, "empty": True})
                return

            if self.st.active_turn_id != turn_id:
                return

            await self.send_json({"type": "turn_start", "turn_id": turn_id})
            await self.send_json({"type": "user_text", "text": user_text, "turn_id": turn_id})
            self.st.history.append({"role": "user", "content": user_text})

            queue: asyncio.Queue = asyncio.Queue(maxsize=6)
            producer = asyncio.create_task(
                llm_service.stream_sentences(
                    history=self.st.history,
                    summary=self.st.rolling_summary,
                    model=self.st.preferences.llm_model,
                    prompt_preset=self.st.preferences.system_prompt_preset,
                    custom_prompt=self.st.preferences.custom_system_prompt,
                    queue=queue,
                    metrics=tracker.data,
                    elapsed_ms=tracker.elapsed_ms,
                )
            )
            consumer = asyncio.create_task(
                self._tts_consumer(queue, tracker, spoken, turn_id)
            )
            try:
                await asyncio.gather(producer, consumer)
            finally:
                for t in (producer, consumer):
                    if not t.done():
                        t.cancel()
                await asyncio.gather(producer, consumer, return_exceptions=True)

            tracker.mark_total()
            if self.st.active_turn_id == turn_id:
                await self.send_json({"type": "turn_done", "turn_id": turn_id, "title": self.st.title})

        except asyncio.CancelledError:
            was_interrupted = True
            raise
        except Exception as exc:
            logger.exception("Voice turn failed: %s", exc)
            await self.send_json({"type": "error", "message": str(exc), "turn_id": turn_id})
        finally:
            assistant_reply = " ".join(spoken).strip()
            if assistant_reply:
                self.st.history.append({"role": "assistant", "content": assistant_reply})

            if len(self.st.history) > settings.MAX_HISTORY:
                dropped = len(self.st.history) - settings.MAX_HISTORY
                self.st.history[:] = self.st.history[-settings.MAX_HISTORY :]
                self.st.summarized_up_to = max(0, self.st.summarized_up_to - dropped)

            if self.st.task is asyncio.current_task():
                self.st.task = None

            if user_text:
                self.st.spawn_bg_task(
                    self._persist_turn_to_db(
                        turn_id, user_text, assistant_reply, was_interrupted, tracker.data
                    )
                )
            if len(self.st.history) > settings.RECENT_WINDOW:
                self.st.spawn_bg_task(self._persist_summary())

    async def _tts_consumer(
        self,
        queue: asyncio.Queue,
        tracker: LatencyTracker,
        spoken: list[str],
        turn_id: int,
    ) -> None:
        while True:
            sentence = await queue.get()
            if sentence is None:
                return
            sentence = clean_for_tts(sentence)
            if not sentence or self.st.active_turn_id != turn_id:
                continue

            await self.send_json({"type": "ai_text", "text": sentence, "turn_id": turn_id})
            sent_bytes = 0
            async for pcm in tts_service.stream_pcm(
                sentence,
                voice=self.st.preferences.tts_voice,
                speed=self.st.preferences.tts_speed,
            ):
                if self.st.active_turn_id != turn_id or self.st.closed:
                    break
                packet = struct.pack(">I", turn_id) + pcm
                self.st.output_pending = True
                await self.send_bytes(packet)
                sent_bytes += len(pcm)

                if tracker.mark_first_audio():
                    await self.send_json({"type": "metrics", **tracker.data})

            if sent_bytes:
                spoken.append(sentence)

    async def _persist_summary(self) -> None:
        if self.st.summarizing or len(self.st.history) <= settings.RECENT_WINDOW:
            return
        cutoff = len(self.st.history) - settings.RECENT_WINDOW
        if cutoff <= self.st.summarized_up_to:
            return

        self.st.summarizing = True
        revision = self.st.memory_revision
        turns = self.st.history[self.st.summarized_up_to : cutoff]
        try:
            new_summary = await llm_service.summarize_turns(
                self.st.rolling_summary,
                turns,
                self.st.preferences.llm_model,
            )
            if new_summary and revision == self.st.memory_revision:
                self.st.rolling_summary = new_summary
                self.st.summarized_up_to = cutoff
                session = await VoiceSession.get(self.st.session_id)
                if session:
                    session.rolling_summary = new_summary
                    session.summarized_up_to = cutoff
                    await session.save()
        except Exception as exc:
            logger.warning("Rolling summary update failed: %s", exc)
        finally:
            self.st.summarizing = False

    async def _persist_turn_to_db(
        self,
        turn_id: int,
        user_text: str,
        assistant_text: str,
        was_interrupted: bool,
        metrics: dict[str, Any],
    ) -> None:
        resolved_model = resolve_groq_model(self.st.preferences.llm_model)
        try:
            await session_repo.append_message(
                session_id=self.st.session_id,
                user_id=self.st.user_id,
                turn_id=turn_id,
                role="user",
                content=user_text,
            )
            if assistant_text:
                await session_repo.append_message(
                    session_id=self.st.session_id,
                    user_id=self.st.user_id,
                    turn_id=turn_id,
                    role="assistant",
                    content=assistant_text,
                    was_interrupted=was_interrupted,
                )

            session = await VoiceSession.get(self.st.session_id)
            if session:
                session.total_turns += 1
                session.last_active_at = datetime.now(timezone.utc)
                session.model_snapshot = ModelSnapshot(
                    stt_provider="faster_whisper_local",
                    llm_model=resolved_model,
                    tts_voice=self.st.preferences.tts_voice,
                )
                if session.title == "New Voice Session" and user_text:
                    session.title = user_text[:60].strip()
                    self.st.title = session.title
                await session.save()

            if "first_audio_sent_ms" in metrics:
                await metric_repo.record_turn_metric(
                    session_id=self.st.session_id,
                    user_id=self.st.user_id,
                    turn_id=turn_id,
                    endpoint_wait_ms=metrics.get("endpoint_wait_ms", 0),
                    stt_ms=metrics.get("stt_ms", 0),
                    llm_first_token_ms=metrics.get("llm_first_token_ms", 0),
                    first_audio_sent_ms=metrics.get("first_audio_sent_ms", 0),
                    total_turn_ms=metrics.get("total_turn_ms", 0),
                    stt_provider="faster_whisper_local",
                    llm_model=resolved_model,
                    tts_voice=self.st.preferences.tts_voice,
                )
        except Exception as exc:
            logger.error("Failed persisting turn to MongoDB: %s", exc)
