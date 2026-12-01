from datetime import datetime
from pydantic import BaseModel, Field


class OrganizationUpdateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class OrganizationDetailOut(BaseModel):
    id: str
    name: str
    slug: str
    plan: str
    member_count: int
    created_at: datetime
