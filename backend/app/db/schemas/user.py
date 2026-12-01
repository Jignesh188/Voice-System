from datetime import datetime, timezone
from typing import Literal

from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, EmailStr, Field


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class VoicePreferences(BaseModel):
    """Embedded per-user voice, LLM, and Kokoro TTS configuration."""

    stt_language: str = "en"
    llm_model: str = "qwen/qwen3.8-27b"
    tts_voice: str = "af_heart"
    tts_speed: float = Field(default=1.0, ge=0.7, le=1.5)
    silence_ms: int = Field(default=420, ge=250, le=2000)
    barge_ms: int = Field(default=400, ge=160, le=1200)
    system_prompt_preset: Literal[
        "phone_companion", "technical_mentor", "concise_exec", "custom"
    ] = "phone_companion"
    custom_system_prompt: str | None = Field(default=None, max_length=2000)


class User(Document):
    """Registered user account belonging to an Organization."""

    full_name: str = Field(min_length=2, max_length=80)
    email: Indexed(EmailStr, unique=True)  # type: ignore[valid-type]
    password_hash: str
    organization_id: Indexed(PydanticObjectId)  # type: ignore[valid-type]
    role: Literal["owner", "admin", "member"] = "owner"
    voice_preferences: VoicePreferences = Field(default_factory=VoicePreferences)
    is_active: bool = True
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

    class Settings:
        name = "users"
