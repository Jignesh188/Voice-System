from fastapi import APIRouter

from app.api.v1 import auth, organizations, preferences, sessions, ws_voice

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(organizations.router)
api_router.include_router(sessions.router)
api_router.include_router(preferences.router)
api_router.include_router(ws_voice.router)
