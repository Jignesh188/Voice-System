from datetime import datetime
from pydantic import BaseModel, EmailStr, Field

from app.db.schemas.user import VoicePreferences


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    organization_name: str | None = Field(default=None, max_length=80)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class OrganizationOut(BaseModel):
    id: str
    name: str
    slug: str
    plan: str


class UserOut(BaseModel):
    id: str
    full_name: str
    email: EmailStr
    role: str
    organization: OrganizationOut
    voice_preferences: VoicePreferences
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class WsTokenResponse(BaseModel):
    ws_token: str
    expires_in: int
