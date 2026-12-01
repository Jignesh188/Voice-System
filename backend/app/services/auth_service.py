from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status

from app.core.config import settings
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.db.repositories import user_repo
from app.db.schemas.organization import Organization
from app.db.schemas.user import User
from app.schemas.auth import AuthResponse, OrganizationOut, UserOut


def build_user_out(user: User, org: Organization) -> UserOut:
    return UserOut(
        id=str(user.id),
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        organization=OrganizationOut(
            id=str(org.id),
            name=org.name,
            slug=org.slug,
            plan=org.plan,
        ),
        voice_preferences=user.voice_preferences,
        created_at=user.created_at,
    )


async def register_user(
    full_name: str,
    email: str,
    password: str,
    organization_name: str | None,
    user_agent: str | None = None,
) -> tuple[AuthResponse, str]:
    existing = await user_repo.get_user_by_email(email)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    pw_hash = hash_password(password)
    user, org = await user_repo.create_user_with_organization(
        full_name=full_name,
        email=email,
        password_hash=pw_hash,
        organization_name=organization_name,
    )

    access_token = create_access_token(str(user.id), str(org.id), user.role)
    raw_refresh, refresh_hash = generate_refresh_token()
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    await user_repo.store_refresh_token(user.id, refresh_hash, expires_at, user_agent=user_agent)

    return (
        AuthResponse(
            access_token=access_token,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=build_user_out(user, org),
        ),
        raw_refresh,
    )


async def authenticate_user(
    email: str,
    password: str,
    user_agent: str | None = None,
) -> tuple[AuthResponse, str]:
    user = await user_repo.get_user_by_email(email)
    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    org = await user_repo.get_organization_by_id(user.organization_id)
    if org is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="User organization could not be found.",
        )

    access_token = create_access_token(str(user.id), str(org.id), user.role)
    raw_refresh, refresh_hash = generate_refresh_token()
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    await user_repo.store_refresh_token(user.id, refresh_hash, expires_at, user_agent=user_agent)

    return (
        AuthResponse(
            access_token=access_token,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=build_user_out(user, org),
        ),
        raw_refresh,
    )


async def rotate_refresh_token(
    raw_refresh: str | None,
    user_agent: str | None = None,
) -> tuple[AuthResponse, str]:
    if not raw_refresh:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing refresh token.")

    token_hash = hash_refresh_token(raw_refresh)
    token_doc = await user_repo.find_refresh_token(token_hash)
    if token_doc is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token.")

    if token_doc.revoked:
        # Reuse detection: revoke all active sessions for this user
        await user_repo.revoke_all_user_tokens(token_doc.user_id)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token reuse detected.")

    expires_at = token_doc.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        await user_repo.revoke_refresh_token(token_doc)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token expired.")

    user = await user_repo.get_user_by_id(token_doc.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account unavailable.")

    org = await user_repo.get_organization_by_id(user.organization_id)
    if org is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Organization unavailable.")

    await user_repo.revoke_refresh_token(token_doc)

    access_token = create_access_token(str(user.id), str(org.id), user.role)
    new_raw, new_hash = generate_refresh_token()
    new_expires = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    await user_repo.store_refresh_token(user.id, new_hash, new_expires, user_agent=user_agent)

    return (
        AuthResponse(
            access_token=access_token,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=build_user_out(user, org),
        ),
        new_raw,
    )
