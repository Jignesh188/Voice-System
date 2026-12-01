from app.db.schemas.message import Message
from app.db.schemas.organization import Organization
from app.db.schemas.refresh_token import RefreshToken
from app.db.schemas.turn_metric import TurnMetric
from app.db.schemas.user import User, VoicePreferences
from app.db.schemas.voice_session import ModelSnapshot, VoiceSession

ALL_DOCUMENTS = [
    Organization,
    User,
    RefreshToken,
    VoiceSession,
    Message,
    TurnMetric,
]

__all__ = [
    "ALL_DOCUMENTS",
    "Organization",
    "User",
    "VoicePreferences",
    "RefreshToken",
    "VoiceSession",
    "ModelSnapshot",
    "Message",
    "TurnMetric",
]
