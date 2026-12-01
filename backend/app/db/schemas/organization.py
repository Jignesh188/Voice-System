from datetime import datetime, timezone
from typing import Literal

from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Organization(Document):
    """Organization / Workspace container for multi-tenant isolation."""

    name: str = Field(min_length=2, max_length=80)
    slug: Indexed(str, unique=True)  # type: ignore[valid-type]
    owner_id: Indexed(PydanticObjectId) | None = None  # type: ignore[valid-type]
    plan: Literal["free", "pro", "enterprise"] = "free"
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

    class Settings:
        name = "organizations"
