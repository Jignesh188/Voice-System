from app.db.schemas.user import VoicePreferences
from pydantic import BaseModel


class ModelOption(BaseModel):
    id: str
    label: str
    description: str


class VoiceCatalogOut(BaseModel):
    llm_models: list[ModelOption]
    tts_voices: list[ModelOption]
    prompt_presets: list[ModelOption]
    preferences: VoicePreferences
