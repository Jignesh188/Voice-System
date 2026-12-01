from fastapi import APIRouter, Cookie, Depends, Request, Response, status

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.security import create_ws_token, hash_refresh_token
from app.db.repositories import user_repo
from app.db.schemas.organization import Organization
from app.db.schemas.user import User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserOut, WsTokenResponse
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "aether_refresh_token"


def _set_refresh_cookie(response: Response, raw_refresh: str) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_refresh,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path=f"{settings.API_V1_PREFIX}/auth",
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=f"{settings.API_V1_PREFIX}/auth",
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, request: Request, response: Response):
    auth_res, raw_refresh = await auth_service.register_user(
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        organization_name=payload.organization_name,
        user_agent=request.headers.get("user-agent"),
    )
    _set_refresh_cookie(response, raw_refresh)
    return auth_res


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, request: Request, response: Response):
    auth_res, raw_refresh = await auth_service.authenticate_user(
        email=payload.email,
        password=payload.password,
        user_agent=request.headers.get("user-agent"),
    )
    _set_refresh_cookie(response, raw_refresh)
    return auth_res


@router.post("/refresh", response_model=AuthResponse)
async def refresh(
    request: Request,
    response: Response,
    refresh_cookie: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
):
    auth_res, new_raw = await auth_service.rotate_refresh_token(
        raw_refresh=refresh_cookie,
        user_agent=request.headers.get("user-agent"),
    )
    _set_refresh_cookie(response, new_raw)
    return auth_res


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    response: Response,
    refresh_cookie: str | None = Cookie(default=None, alias=REFRESH_COOKIE_NAME),
):
    if refresh_cookie:
        token_doc = await user_repo.find_refresh_token(hash_refresh_token(refresh_cookie))
        if token_doc and not token_doc.revoked:
            await user_repo.revoke_refresh_token(token_doc)
    _clear_refresh_cookie(response)


@router.get("/me", response_model=UserOut)
async def me(ctx: tuple[User, Organization] = Depends(get_current_user)):
    user, org = ctx
    return auth_service.build_user_out(user, org)


@router.post("/ws-token", response_model=WsTokenResponse)
async def issue_ws_token(ctx: tuple[User, Organization] = Depends(get_current_user)):
    user, org = ctx
    token = create_ws_token(str(user.id), str(org.id))
    return WsTokenResponse(ws_token=token, expires_in=settings.WS_TOKEN_EXPIRE_SECONDS)
