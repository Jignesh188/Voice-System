from datetime import datetime, timezone
from typing import Literal

from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, Field
from pymongo import DESCENDING, IndexModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ModelSnapshot(BaseModel):
    stt_provider: str = "faster_whisper_local"
    llm_model: str = "llama-3.3-70b-versatile"
    tts_voice: str = "af_heart"


class VoiceSession(Document):
    """Persistent real-time voice conversation session scoped to user & organization."""

    user_id: Indexed(PydanticObjectId)  # type: ignore[valid-type]
    organization_id: Indexed(PydanticObjectId)  # type: ignore[valid-type]
    title: str = Field(default="New Voice Session", min_length=1, max_length=120)
    status: Literal["active", "archived"] = "active"
    rolling_summary: str = ""
    summarized_up_to: int = 0
    total_turns: int = 0
    model_snapshot: ModelSnapshot = Field(default_factory=ModelSnapshot)
    last_active_at: datetime = Field(default_factory=utc_now)
    created_at: datetime = Field(default_factory=utc_now)

    class Settings:
        name = "voice_sessions"
        indexes = [
            IndexModel([("user_id", 1), ("last_active_at", DESCENDING)]),
            IndexModel([("organization_id", 1), ("last_active_at", DESCENDING)]),
        ]
