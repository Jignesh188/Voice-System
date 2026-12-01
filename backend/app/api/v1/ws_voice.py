import asyncio
import json
import struct
from typing import Any, Awaitable, Callable

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from app.api.deps import get_ws_user
from app.core.config import settings
from app.core.logging import logger
from app.db.repositories import session_repo
from app.db.schemas.user import VoicePreferences
from app.db.schemas.voice_session import ModelSnapshot
from app.services.voice.llm import resolve_groq_model
from app.services.voice.pipeline import VoiceSessionOrchestrator
from app.services.voice.session_state import VoiceRuntimeState

router = APIRouter(tags=["Voice WebSocket"])

MAX_GAP_FILL_FRAMES = 50
WS_IDLE_TIMEOUT_SECONDS = 65.0
MAX_TEXT_INPUT_CHARS = 4000


class VoiceWebSocketGateway:
    """Handles WebSocket control dispatch, sequence framing, and graceful teardown."""

    def __init__(self, ws: WebSocket, orchestrator: VoiceSessionOrchestrator) -> None:
        self.ws = ws
        self.orch = orchestrator
        self.st = orchestrator.st
        self._handlers: dict[str, Callable[[dict[str, Any]], Awaitable[None]]] = {
            "ping": self._on_ping,
            "reset": self._on_reset,
            "interrupt": self._on_interrupt,
            "playback_started": self._on_playback_started,
            "playback_stopped": self._on_playback_stopped,
            "update_settings": self._on_update_settings,
            "text_message": self._on_text_message,
        }

    async def _on_ping(self, data: dict[str, Any]) -> None:
        await self.orch.send_json({"type": "pong", "ts": data.get("ts")})

    async def _on_reset(self, _data: dict[str, Any]) -> None:
        await self.orch.reset_memory()

    async def _on_interrupt(self, _data: dict[str, Any]) -> None:
        await self.orch.interrupt_turn(reason="manual_interrupt")

    async def _on_playback_started(self, data: dict[str, Any]) -> None:
        try:
            tid = int(data.get("turn_id")) & 0xFFFFFFFF
        except (TypeError, ValueError):
            return
        if tid == self.st.active_turn_id:
            self.st.client_playing = True
            self.st.output_pending = True
            self.st.playback_turn_id = tid

    async def _on_playback_stopped(self, data: dict[str, Any]) -> None:
        try:
            tid = int(data.get("turn_id")) & 0xFFFFFFFF
        except (TypeError, ValueError):
            return
        if tid == self.st.playback_turn_id:
            self.st.client_playing = False
            self.st.output_pending = False
            self.st.playback_turn_id = None

    async def _on_update_settings(self, data: dict[str, Any]) -> None:
        try:
            new_prefs = VoicePreferences(**(data.get("preferences") or {}))
            self.st.reconfigure(new_prefs)
            await self.orch.send_json({"type": "settings_ack"})
        except Exception as exc:
            await self.orch.send_json({"type": "error", "message": f"Invalid settings: {exc}"})

    async def _on_text_message(self, data: dict[str, Any]) -> None:
        text_val = (data.get("text") or "").strip()[:MAX_TEXT_INPUT_CHARS]
        if text_val:
            await self.orch.start_text_turn(text_val)

    async def handle_text(self, text_payload: str) -> None:
        if len(text_payload) > MAX_TEXT_INPUT_CHARS * 2:
            await self.orch.send_json({"type": "error", "message": "Control payload too large"})
            return
        try:
            data = json.loads(text_payload)
        except json.JSONDecodeError:
            await self.orch.send_json({"type": "error", "message": "Invalid JSON control payload"})
            return
        handler = self._handlers.get(data.get("type", ""))
        if handler:
            await handler(data)

    async def handle_binary(self, raw: bytes) -> None:
        if len(raw) <= 4:
            return
        frame_bytes = settings.frame_bytes
        seq = struct.unpack(">I", raw[:4])[0]
        if self.st.expected_seq is None:
            self.st.expected_seq = seq

        gap = (seq - self.st.expected_seq) & 0xFFFFFFFF
        if gap >= 0x80000000:
            return
        if gap:
            if gap <= MAX_GAP_FILL_FRAMES:
                silence_frame = b"\x00" * frame_bytes
                for _ in range(gap):
                    await self.orch.process_audio_frame(silence_frame)
            else:
                self.st.reset_audio()
                await self.orch.send_json(
                    {
                        "type": "audio_gap",
                        "missing_frames": gap,
                        "message": "Audio gap detected; incomplete utterance discarded.",
                    }
                )

        self.st.expected_seq = (seq + 1) & 0xFFFFFFFF
        audio_data = self.st.endpointer.leftover + raw[4:]
        while len(audio_data) >= frame_bytes:
            await self.orch.process_audio_frame(audio_data[:frame_bytes])
            audio_data = audio_data[frame_bytes:]
        self.st.endpointer.leftover = audio_data

    async def run(self) -> None:
        await self.orch.send_json(
            {
                "type": "ready",
                "session_id": str(self.orch.session_doc.id),
                "title": self.orch.session_doc.title,
                "tts_rate": settings.TTS_RATE,
                "resumed": len(self.st.history) > 0 or bool(self.orch.session_doc.rolling_summary),
                "expected_seq": self.st.expected_seq,
            }
        )
        try:
            while not self.st.closed:
                try:
                    msg = await asyncio.wait_for(self.ws.receive(), timeout=WS_IDLE_TIMEOUT_SECONDS)
                except asyncio.TimeoutError:
                    logger.info("Closing idle voice WebSocket (session=%s)", self.st.session_id)
                    await self.ws.close(code=status.WS_1000_NORMAL_CLOSURE, reason="Idle timeout")
                    break

                if msg["type"] == "websocket.disconnect":
                    break

                if msg.get("text"):
                    await self.handle_text(msg["text"])
                elif msg.get("bytes"):
                    await self.handle_binary(msg["bytes"])
        except WebSocketDisconnect:
            pass
        except Exception as exc:
            logger.warning("WebSocket loop error: %s", exc)
        finally:
            await self.shutdown()

    async def shutdown(self) -> None:
        self.st.closed = True
        if self.st.task and not self.st.task.done():
            self.st.task.cancel()
            try:
                await self.st.task
            except (asyncio.CancelledError, Exception):
                pass
        if self.st.bg_tasks:
            try:
                await asyncio.wait_for(
                    asyncio.gather(*list(self.st.bg_tasks), return_exceptions=True),
                    timeout=3.0,
                )
            except asyncio.TimeoutError:
                pass
        self.st.client_playing = False
        self.st.output_pending = False
        self.st.reset_audio()


@router.websocket("/ws/voice")
async def voice_ws_endpoint(ws: WebSocket):
    auth_ctx = await get_ws_user(ws)
    if auth_ctx is None:
        await ws.close(code=status.WS_1008_POLICY_VIOLATION, reason="Unauthorized")
        return

    user, org = auth_ctx
    await ws.accept()

    requested_sid = ws.query_params.get("session_id")
    session_doc = (
        await session_repo.get_session_for_user(requested_sid, user.id)
        if requested_sid
        else None
    )
    if session_doc is None:
        session_doc = await session_repo.create_session(
            user_id=user.id,
            organization_id=org.id,
            model_snapshot=ModelSnapshot(
                stt_provider="faster_whisper_local",
                llm_model=resolve_groq_model(user.voice_preferences.llm_model),
                tts_voice=user.voice_preferences.tts_voice,
            ),
        )

    history = await session_repo.get_recent_history(session_doc.id, limit=settings.MAX_HISTORY)
    state = VoiceRuntimeState(
        session_id=session_doc.id,
        user_id=user.id,
        organization_id=org.id,
        preferences=user.voice_preferences,
        history=history,
        rolling_summary=session_doc.rolling_summary,
        summarized_up_to=session_doc.summarized_up_to,
        total_turns=session_doc.total_turns,
        title=session_doc.title,
    )
    orchestrator = VoiceSessionOrchestrator(ws=ws, state=state, session_doc=session_doc)
    await VoiceWebSocketGateway(ws=ws, orchestrator=orchestrator).run()
