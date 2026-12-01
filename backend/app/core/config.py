from pathlib import Path
from typing import Literal
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "AetherVoice AI"
    API_V1_PREFIX: str = "/api/v1"
    DEBUG: bool = False

    # Groq API
    GROQ_API_KEY: str = ""

    # MongoDB
    MONGODB_URI: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "voice_agent_db"

    # Security / JWT
    JWT_SECRET_KEY: str = "dev-insecure-secret-change-in-production-64chars-minimum"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    WS_TOKEN_EXPIRE_SECONDS: int = 60
    COOKIE_SECURE: bool = False

    # CORS
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Voice Pipeline Defaults (Whisper base.en + Groq LangChain + Kokoro-82M)
    STT_MODEL_LOCAL: str = "base.en"
    STT_LANGUAGE: str = "en"
    LLM_MODEL: str = "qwen/qwen3.8-27b"
    TTS_VOICE: str = "af_heart"
    TTS_SPEED: float = 1.0
    WHISPER_CPU_THREADS: int = 4
    TORCH_NUM_THREADS: int = 4

    # Audio & VAD Tuning
    IN_RATE: int = 16000
    TTS_RATE: int = 24000
    FRAME_MS: int = 20
    SILENCE_MS: int = 420
    BARGE_MS: int = 400
    VAD_MODE: int = 2
    MIN_RMS: int = 180
    MIN_UTTERANCE_RMS: int = 180
    NO_SPEECH_THRESHOLD: float = 0.60
    LOG_PROB_THRESHOLD: float = -0.80
    RECENT_WINDOW: int = 6
    MAX_HISTORY: int = 30
    PRELOAD_VOICE_MODELS: bool = True

    @field_validator("VAD_MODE")
    @classmethod
    def validate_vad_mode(cls, v: int) -> int:
        if not 0 <= v <= 3:
            raise ValueError("VAD_MODE must be between 0 and 3")
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def frame_samples(self) -> int:
        return self.IN_RATE * self.FRAME_MS // 1000

    @property
    def frame_bytes(self) -> int:
        return self.frame_samples * 2


settings = Settings()
