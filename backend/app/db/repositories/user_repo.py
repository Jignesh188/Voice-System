from datetime import datetime, timezone
import re
import secrets

from beanie import PydanticObjectId

from app.db.schemas.organization import Organization
from app.db.schemas.refresh_token import RefreshToken
from app.db.schemas.user import User, VoicePreferences


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "workspace"
    return f"{base[:40]}-{secrets.token_hex(3)}"


async def get_user_by_email(email: str) -> User | None:
    return await User.find_one(User.email == email.lower().strip())


async def get_user_by_id(user_id: str | PydanticObjectId) -> User | None:
    try:
        oid = PydanticObjectId(user_id) if isinstance(user_id, str) else user_id
    except Exception:
        return None
    return await User.get(oid)


async def get_organization_by_id(org_id: str | PydanticObjectId) -> Organization | None:
    try:
        oid = PydanticObjectId(org_id) if isinstance(org_id, str) else org_id
    except Exception:
        return None
    return await Organization.get(oid)


async def create_user_with_organization(
    full_name: str,
    email: str,
    password_hash: str,
    organization_name: str | None = None,
) -> tuple[User, Organization]:
    first_name = (full_name.strip().split() or ["User"])[0]
    org_display = (organization_name or "").strip() or f"{first_name}'s Workspace"
    org = Organization(
        name=org_display[:80],
        slug=_slugify(org_display),
        plan="free",
    )
    await org.insert()

    user = User(
        full_name=full_name.strip(),
        email=email.lower().strip(),
        password_hash=password_hash,
        organization_id=org.id,
        role="owner",
        voice_preferences=VoicePreferences(),
    )
    await user.insert()

    org.owner_id = user.id
    org.updated_at = datetime.now(timezone.utc)
    await org.save()
    return user, org


async def update_voice_preferences(user: User, prefs: VoicePreferences) -> User:
    user.voice_preferences = prefs
    user.updated_at = datetime.now(timezone.utc)
    await user.save()
    return user


async def store_refresh_token(
    user_id: PydanticObjectId,
    token_hash: str,
    expires_at: datetime,
    user_agent: str | None = None,
) -> RefreshToken:
    token_doc = RefreshToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=expires_at,
        user_agent=user_agent,
    )
    await token_doc.insert()
    return token_doc


async def find_refresh_token(token_hash: str) -> RefreshToken | None:
    return await RefreshToken.find_one(RefreshToken.token_hash == token_hash)


async def revoke_refresh_token(token_doc: RefreshToken) -> None:
    token_doc.revoked = True
    await token_doc.save()


async def revoke_all_user_tokens(user_id: PydanticObjectId) -> None:
    await RefreshToken.find(
        RefreshToken.user_id == user_id,
        RefreshToken.revoked == False,  # noqa: E712
    ).update({"$set": {"revoked": True}})
