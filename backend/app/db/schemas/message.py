from datetime import datetime, timezone
from typing import Literal

from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field
from pymongo import ASCENDING, IndexModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Message(Document):
    """Individual spoken user or AI turn persisted in chronological order."""

    session_id: Indexed(PydanticObjectId)  # type: ignore[valid-type]
    user_id: Indexed(PydanticObjectId)  # type: ignore[valid-type]
    turn_id: int
    role: Literal["user", "assistant"]
    content: str
    was_interrupted: bool = False
    created_at: datetime = Field(default_factory=utc_now)

    class Settings:
        name = "messages"
        indexes = [
            IndexModel([("session_id", ASCENDING), ("created_at", ASCENDING)]),
        ]
