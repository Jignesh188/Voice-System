from datetime import datetime
from pydantic import BaseModel, Field

from app.db.schemas.voice_session import ModelSnapshot


class SessionCreateRequest(BaseModel):
    title: str = Field(default="New Voice Session", min_length=1, max_length=120)


class SessionUpdateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class MessageOut(BaseModel):
    id: str
    session_id: str
    turn_id: int
    role: str
    content: str
    was_interrupted: bool
    created_at: datetime


class SessionOut(BaseModel):
    id: str
    title: str
    status: str
    rolling_summary: str
    total_turns: int
    model_snapshot: ModelSnapshot
    last_active_at: datetime
    created_at: datetime


class SessionDetailOut(SessionOut):
    messages: list[MessageOut]
