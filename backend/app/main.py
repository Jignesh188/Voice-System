import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.logging import logger
from app.db.mongodb import close_db, init_db
from app.services.voice.stt import stt_service
from app.services.voice.tts import tts_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    if settings.PRELOAD_VOICE_MODELS:
        try:
            await asyncio.gather(
                asyncio.to_thread(tts_service.warmup),
                asyncio.to_thread(stt_service.warmup_local),
            )
        except Exception as exc:
            logger.warning("Voice model preload skipped/failed: %s", exc)
    yield
    await close_db()


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    async def health():
        return {"status": "ok", "service": settings.APP_NAME}

    app.include_router(api_router, prefix=settings.API_V1_PREFIX)
    return app


app = create_app()
