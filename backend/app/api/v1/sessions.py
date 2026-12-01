from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_current_user
from app.db.repositories import metric_repo, session_repo
from app.db.schemas.organization import Organization
from app.db.schemas.user import User
from app.db.schemas.voice_session import ModelSnapshot, VoiceSession
from app.schemas.session import (
    MessageOut,
    SessionCreateRequest,
    SessionDetailOut,
    SessionOut,
    SessionUpdateRequest,
)

router = APIRouter(prefix="/sessions", tags=["Voice Sessions"])


def _to_session_out(s: VoiceSession) -> SessionOut:
    return SessionOut(
        id=str(s.id),
        title=s.title,
        status=s.status,
        rolling_summary=s.rolling_summary,
        total_turns=s.total_turns,
        model_snapshot=s.model_snapshot,
        last_active_at=s.last_active_at,
        created_at=s.created_at,
    )


@router.get("", response_model=list[SessionOut])
async def list_sessions(ctx: tuple[User, Organization] = Depends(get_current_user)):
    user, _ = ctx
    sessions = await session_repo.list_user_sessions(user.id)
    return [_to_session_out(s) for s in sessions]


@router.post("", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
async def create_session(
    payload: SessionCreateRequest,
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, org = ctx
    prefs = user.voice_preferences
    session = await session_repo.create_session(
        user_id=user.id,
        organization_id=org.id,
        title=payload.title,
        model_snapshot=ModelSnapshot(
            stt_provider=prefs.stt_provider,
            llm_model=prefs.llm_model,
            tts_voice=prefs.tts_voice,
        ),
    )
    return _to_session_out(session)


@router.get("/analytics")
async def get_analytics(ctx: tuple[User, Organization] = Depends(get_current_user)):
    user, _ = ctx
    return await metric_repo.get_user_analytics(user.id)


@router.get("/{session_id}", response_model=SessionDetailOut)
async def get_session_detail(
    session_id: str,
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, _ = ctx
    session = await session_repo.get_session_for_user(session_id, user.id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    messages = await session_repo.list_session_messages(session.id)
    return SessionDetailOut(
        **_to_session_out(session).model_dump(),
        messages=[
            MessageOut(
                id=str(m.id),
                session_id=str(m.session_id),
                turn_id=m.turn_id,
                role=m.role,
                content=m.content,
                was_interrupted=m.was_interrupted,
                created_at=m.created_at,
            )
            for m in messages
        ],
    )


@router.patch("/{session_id}", response_model=SessionOut)
async def rename_session(
    session_id: str,
    payload: SessionUpdateRequest,
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, _ = ctx
    session = await session_repo.get_session_for_user(session_id, user.id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    updated = await session_repo.update_session_title(session, payload.title)
    return _to_session_out(updated)


@router.post("/{session_id}/reset", response_model=SessionOut)
async def reset_session(
    session_id: str,
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, _ = ctx
    session = await session_repo.get_session_for_user(session_id, user.id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    updated = await session_repo.reset_session_memory(session)
    return _to_session_out(updated)


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: str,
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, _ = ctx
    session = await session_repo.get_session_for_user(session_id, user.id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    await session_repo.delete_session(session)
