import jwt
from fastapi import Depends, HTTPException, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import decode_token
from app.db.repositories import user_repo
from app.db.schemas.organization import Organization
from app.db.schemas.user import User

bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> tuple[User, Organization]:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated.",
        )

    try:
        payload = decode_token(credentials.credentials, expected_type="access")
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        )

    user = await user_repo.get_user_by_id(payload.get("sub", ""))
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive.",
        )

    org = await user_repo.get_organization_by_id(user.organization_id)
    if org is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Organization not found.",
        )
    return user, org


async def get_ws_user(websocket: WebSocket) -> tuple[User, Organization] | None:
    """Validate short-lived WS ticket (or access token) passed via query param `token`."""
    token = websocket.query_params.get("token")
    if not token:
        return None

    payload = None
    for expected in ("ws", "access"):
        try:
            payload = decode_token(token, expected_type=expected)
            break
        except jwt.PyJWTError:
            continue

    if not payload:
        return None

    user = await user_repo.get_user_by_id(payload.get("sub", ""))
    if user is None or not user.is_active:
        return None

    org = await user_repo.get_organization_by_id(user.organization_id)
    if org is None:
        return None
    return user, org
