from beanie import PydanticObjectId

from app.db.schemas.turn_metric import TurnMetric


async def record_turn_metric(
    session_id: PydanticObjectId,
    user_id: PydanticObjectId,
    turn_id: int,
    endpoint_wait_ms: int,
    stt_ms: int,
    llm_first_token_ms: int,
    first_audio_sent_ms: int,
    total_turn_ms: int,
    stt_provider: str,
    llm_model: str,
    tts_voice: str,
) -> TurnMetric:
    metric = TurnMetric(
        session_id=session_id,
        user_id=user_id,
        turn_id=turn_id,
        endpoint_wait_ms=endpoint_wait_ms,
        stt_ms=stt_ms,
        llm_first_token_ms=llm_first_token_ms,
        first_audio_sent_ms=first_audio_sent_ms,
        total_turn_ms=total_turn_ms,
        stt_provider=stt_provider,
        llm_model=llm_model,
        tts_voice=tts_voice,
    )
    await metric.insert()
    return metric


async def list_session_metrics(
    session_id: PydanticObjectId,
    limit: int = 100,
) -> list[TurnMetric]:
    return (
        await TurnMetric.find(TurnMetric.session_id == session_id)
        .sort("-created_at")
        .limit(limit)
        .to_list()
    )


async def get_user_analytics(user_id: PydanticObjectId, limit: int = 200) -> dict:
    metrics = (
        await TurnMetric.find(TurnMetric.user_id == user_id)
        .sort("-created_at")
        .limit(limit)
        .to_list()
    )
    if not metrics:
        return {
            "total_turns": 0,
            "avg_stt_ms": 0,
            "avg_llm_first_token_ms": 0,
            "avg_first_audio_sent_ms": 0,
            "avg_total_turn_ms": 0,
            "recent": [],
        }

    count = len(metrics)
    return {
        "total_turns": count,
        "avg_stt_ms": round(sum(m.stt_ms for m in metrics) / count),
        "avg_llm_first_token_ms": round(sum(m.llm_first_token_ms for m in metrics) / count),
        "avg_first_audio_sent_ms": round(sum(m.first_audio_sent_ms for m in metrics) / count),
        "avg_total_turn_ms": round(sum(m.total_turn_ms for m in metrics) / count),
        "recent": [
            {
                "id": str(m.id),
                "session_id": str(m.session_id),
                "turn_id": m.turn_id,
                "stt_ms": m.stt_ms,
                "llm_first_token_ms": m.llm_first_token_ms,
                "first_audio_sent_ms": m.first_audio_sent_ms,
                "total_turn_ms": m.total_turn_ms,
                "llm_model": m.llm_model,
                "stt_provider": m.stt_provider,
                "tts_voice": m.tts_voice,
                "created_at": m.created_at.isoformat(),
            }
            for m in metrics[:25]
        ],
    }
