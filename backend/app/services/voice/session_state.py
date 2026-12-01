import asyncio
from collections.abc import Coroutine
import time
from typing import Any

from beanie import PydanticObjectId

from app.core.logging import logger
from app.db.schemas.user import VoicePreferences
from app.services.voice.vad import SpeechEndpointer


class LatencyTracker:
    """Tracks per-turn stage latencies from endpoint detection through TTS delivery."""

    def __init__(self, endpoint_wait_ms: int) -> None:
        self._started_at = time.perf_counter()
        self.data: dict[str, Any] = {"endpoint_wait_ms": endpoint_wait_ms}

    def elapsed_ms(self) -> int:
        return round((time.perf_counter() - self._started_at) * 1000)

    def mark_stt(self) -> int:
        ms = self.elapsed_ms()
        self.data["stt_ms"] = ms
        return ms

    def mark_first_audio(self) -> bool:
        if "first_audio_sent_ms" in self.data:
            return False
        ms = self.elapsed_ms()
        self.data["first_audio_sent_ms"] = ms
        self.data["perceived_after_you_stop_ms"] = self.data["endpoint_wait_ms"] + ms
        return True

    def mark_total(self) -> int:
        ms = self.elapsed_ms()
        self.data["total_turn_ms"] = ms
        return ms


class VoiceRuntimeState:
    """Ephemeral per-WebSocket audio endpointer, memory state, and turn lifecycle handle."""

    def __init__(
        self,
        session_id: PydanticObjectId,
        user_id: PydanticObjectId,
        organization_id: PydanticObjectId,
        preferences: VoicePreferences,
        history: list[dict[str, str]],
        rolling_summary: str,
        summarized_up_to: int,
        total_turns: int,
        title: str,
    ) -> None:
        self.session_id = session_id
        self.user_id = user_id
        self.organization_id = organization_id
        self.preferences = preferences
        self.history = history
        self.rolling_summary = rolling_summary
        self.summarized_up_to = summarized_up_to
        self.total_turns = total_turns
        self.title = title

        self.closed = False
        self.summarizing = False
        self.memory_revision = 0
        self.task: asyncio.Task | None = None
        self.bg_tasks: set[asyncio.Task] = set()
        self.turn_counter = total_turns
        self.active_turn_id: int | None = None
        self.client_playing = False
        self.output_pending = False
        self.playback_turn_id: int | None = None
        self.expected_seq: int | None = None
        self.send_lock = asyncio.Lock()

        self.endpointer = SpeechEndpointer(
            silence_ms=preferences.silence_ms,
            barge_ms=preferences.barge_ms,
        )

    def spawn_bg_task(self, coro: Coroutine[Any, Any, Any]) -> asyncio.Task:
        """Track background DB/summary tasks so exceptions are logged and cleanup is clean."""
        task = asyncio.create_task(coro)
        self.bg_tasks.add(task)

        def _on_done(t: asyncio.Task) -> None:
            self.bg_tasks.discard(t)
            if not t.cancelled():
                exc = t.exception()
                if exc is not None:
                    logger.warning("Background voice task failed: %s", exc)

        task.add_done_callback(_on_done)
        return task

    def reconfigure(self, new_prefs: VoicePreferences) -> None:
        self.preferences = new_prefs
        self.endpointer.configure(
            silence_ms=new_prefs.silence_ms,
            barge_ms=new_prefs.barge_ms,
        )

    def reset_audio(self) -> None:
        self.endpointer.reset()

    def is_ai_active(self) -> bool:
        return (
            self.client_playing
            or self.output_pending
            or (self.task is not None and not self.task.done())
        )

    def next_turn_id(self) -> int:
        self.turn_counter = (self.turn_counter + 1) & 0xFFFFFFFF
        return self.turn_counter
