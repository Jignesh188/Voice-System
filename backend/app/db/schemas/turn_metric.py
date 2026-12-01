from datetime import datetime, timezone

from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field
from pymongo import DESCENDING, IndexModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class TurnMetric(Document):
    """Per-turn latency telemetry captured during WebSocket voice synthesis."""

    session_id: Indexed(PydanticObjectId)  # type: ignore[valid-type]
    user_id: Indexed(PydanticObjectId)  # type: ignore[valid-type]
    turn_id: int
    endpoint_wait_ms: int = 0
    stt_ms: int = 0
    llm_first_token_ms: int = 0
    first_audio_sent_ms: int = 0
    total_turn_ms: int = 0
    stt_provider: str = "faster_whisper_local"
    llm_model: str = "llama-3.3-70b-versatile"
    tts_voice: str = "af_heart"
    created_at: datetime = Field(default_factory=utc_now)

    class Settings:
        name = "turn_metrics"
        indexes = [
            IndexModel([("user_id", 1), ("created_at", DESCENDING)]),
            IndexModel([("session_id", 1), ("turn_id", 1)]),
        ]
