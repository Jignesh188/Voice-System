from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.db.repositories import user_repo
from app.db.schemas.organization import Organization
from app.db.schemas.user import User, VoicePreferences
from app.schemas.voice import ModelOption, VoiceCatalogOut

router = APIRouter(prefix="/preferences", tags=["Voice Preferences"])

LLM_MODELS = [
    ModelOption(
        id="qwen/qwen3.8-27b",
        label="Qwen 3.8 27B (Fastest Voice)",
        description="Lowest latency (~280ms TTFT) for crisp real-time voice replies.",
    ),
    ModelOption(
        id="openai/gpt-oss-20b",
        label="GPT-OSS 20B (Low Reasoning)",
        description="Balanced speed and instruction adherence on Groq.",
    ),
    ModelOption(
        id="openai/gpt-oss-120b",
        label="GPT-OSS 120B (Flagship)",
        description="High-capacity flagship open-weight model on Groq.",
    ),
    ModelOption(
        id="allam-2-7b",
        label="ALLaM 2 7B",
        description="Compact 7B conversational model on Groq LPU.",
    ),
]

TTS_VOICES = [
    ModelOption(id="af_heart", label="Heart (Female · Warm)", description="Natural American female voice"),
    ModelOption(id="af_bella", label="Bella (Female · Clear)", description="Bright conversational female voice"),
    ModelOption(id="af_nicole", label="Nicole (Female · Soft)", description="Calm, studio-like narration"),
    ModelOption(id="am_adam", label="Adam (Male · Deep)", description="Confident American male voice"),
    ModelOption(id="am_michael", label="Michael (Male · Crisp)", description="Clear, articulate male voice"),
    ModelOption(id="bf_emma", label="Emma (British · Warm)", description="Natural British female voice"),
]

PROMPT_PRESETS = [
    ModelOption(id="phone_companion", label="Natural Phone Companion", description="Warm, human-like 1–2 sentence spoken replies"),
    ModelOption(id="technical_mentor", label="Technical Voice Mentor", description="Clear spoken explanations of architecture & code"),
    ModelOption(id="concise_exec", label="Executive Brief", description="Crisp, direct answers under 15 seconds"),
    ModelOption(id="custom", label="Custom Persona", description="Use your own spoken system prompt"),
]


@router.get("", response_model=VoiceCatalogOut)
async def get_voice_catalog_and_preferences(
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, _ = ctx
    return VoiceCatalogOut(
        llm_models=LLM_MODELS,
        tts_voices=TTS_VOICES,
        prompt_presets=PROMPT_PRESETS,
        preferences=user.voice_preferences,
    )


@router.put("", response_model=VoicePreferences)
async def update_voice_preferences(
    payload: VoicePreferences,
    ctx: tuple[User, Organization] = Depends(get_current_user),
):
    user, _ = ctx
    updated = await user_repo.update_voice_preferences(user, payload)
    return updated.voice_preferences
