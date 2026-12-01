from datetime import datetime, timezone

from beanie import PydanticObjectId

from app.db.schemas.message import Message
from app.db.schemas.turn_metric import TurnMetric
from app.db.schemas.voice_session import ModelSnapshot, VoiceSession


async def create_session(
    user_id: PydanticObjectId,
    organization_id: PydanticObjectId,
    title: str = "New Voice Session",
    model_snapshot: ModelSnapshot | None = None,
) -> VoiceSession:
    session = VoiceSession(
        user_id=user_id,
        organization_id=organization_id,
        title=title.strip() or "New Voice Session",
        model_snapshot=model_snapshot or ModelSnapshot(),
    )
    await session.insert()
    return session


async def get_session_for_user(
    session_id: str | PydanticObjectId,
    user_id: PydanticObjectId,
) -> VoiceSession | None:
    try:
        oid = PydanticObjectId(session_id) if isinstance(session_id, str) else session_id
    except Exception:
        return None
    return await VoiceSession.find_one(
        VoiceSession.id == oid,
        VoiceSession.user_id == user_id,
    )


async def list_user_sessions(
    user_id: PydanticObjectId,
    limit: int = 50,
    skip: int = 0,
) -> list[VoiceSession]:
    return (
        await VoiceSession.find(VoiceSession.user_id == user_id)
        .sort("-last_active_at")
        .skip(skip)
        .limit(limit)
        .to_list()
    )


async def update_session_title(session: VoiceSession, title: str) -> VoiceSession:
    session.title = title.strip()[:120]
    session.last_active_at = datetime.now(timezone.utc)
    await session.save()
    return session


async def reset_session_memory(session: VoiceSession) -> VoiceSession:
    await Message.find(Message.session_id == session.id).delete()
    session.rolling_summary = ""
    session.summarized_up_to = 0
    session.total_turns = 0
    session.last_active_at = datetime.now(timezone.utc)
    await session.save()
    return session


async def delete_session(session: VoiceSession) -> None:
    await Message.find(Message.session_id == session.id).delete()
    await TurnMetric.find(TurnMetric.session_id == session.id).delete()
    await session.delete()


async def append_message(
    session_id: PydanticObjectId,
    user_id: PydanticObjectId,
    turn_id: int,
    role: str,
    content: str,
    was_interrupted: bool = False,
) -> Message:
    msg = Message(
        session_id=session_id,
        user_id=user_id,
        turn_id=turn_id,
        role=role,
        content=content,
        was_interrupted=was_interrupted,
    )
    await msg.insert()
    return msg


async def list_session_messages(
    session_id: PydanticObjectId,
    limit: int = 200,
) -> list[Message]:
    return (
        await Message.find(Message.session_id == session_id)
        .sort("+created_at")
        .limit(limit)
        .to_list()
    )


async def get_recent_history(
    session_id: PydanticObjectId,
    limit: int = 30,
) -> list[dict[str, str]]:
    msgs = (
        await Message.find(Message.session_id == session_id)
        .sort("-created_at")
        .limit(limit)
        .to_list()
    )
    msgs.reverse()
    return [{"role": m.role, "content": m.content} for m in msgs]
