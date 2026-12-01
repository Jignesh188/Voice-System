import asyncio
import re
from typing import Any, Callable

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_groq import ChatGroq

from app.core.config import settings
from app.services.voice.prompts import resolve_system_prompt

SENT_RE = re.compile(r"(.+?[.!?])\s+", re.S)
FIRST_RE = re.compile(r"(.{4,}?[.!?]|.{20,}?[,;:])\s+", re.S)
FIRST_FALLBACK_CHARS = 48

SUPPORTED_GROQ_MODELS = {
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
    "allam-2-7b",
}


def resolve_groq_model(requested: str | None) -> str:
    candidate = (requested or "").strip()
    if candidate in SUPPORTED_GROQ_MODELS:
        return candidate
    return settings.LLM_MODEL


def pop_sentence(buf: str, first: bool) -> tuple[str | None, str]:
    match = (FIRST_RE if first else SENT_RE).match(buf)
    if match:
        return match.group(1).strip(), buf[match.end() :]
    if first and len(buf) >= FIRST_FALLBACK_CHARS:
        split_at = buf.rfind(" ", 0, FIRST_FALLBACK_CHARS)
        if split_at >= 20:
            return buf[:split_at].strip(), buf[split_at + 1 :]
    return None, buf


def clean_for_tts(text: str) -> str:
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"[*#`_>~]", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def _to_langchain_messages(
    system_content: str,
    history: list[dict[str, str]],
) -> list[BaseMessage]:
    messages: list[BaseMessage] = [SystemMessage(content=system_content)]
    for item in history:
        role = item.get("role")
        content = item.get("content", "")
        if role == "user":
            messages.append(HumanMessage(content=content))
        elif role == "assistant":
            messages.append(AIMessage(content=content))
    return messages


class GroqLangChainService:
    """LangChain ChatGroq streaming service with fast first-clause TTS chunking."""

    def __init__(self) -> None:
        self._models: dict[tuple[str, float, int], ChatGroq] = {}

    def _get_llm(self, model: str, temperature: float, max_tokens: int) -> ChatGroq:
        if not settings.GROQ_API_KEY:
            raise RuntimeError("GROQ_API_KEY is not configured in backend/.env")
        resolved_model = resolve_groq_model(model)
        key = (resolved_model, temperature, max_tokens)
        if key not in self._models:
            kwargs: dict[str, Any] = {
                "api_key": settings.GROQ_API_KEY,
                "model": resolved_model,
                "temperature": temperature,
                "max_tokens": max_tokens,
                "streaming": True,
            }
            if resolved_model.startswith("openai/gpt-oss"):
                kwargs["reasoning_effort"] = "low"
            self._models[key] = ChatGroq(**kwargs)
        return self._models[key]

    async def stream_sentences(
        self,
        history: list[dict[str, str]],
        summary: str,
        model: str,
        prompt_preset: str,
        custom_prompt: str | None,
        queue: asyncio.Queue,
        metrics: dict[str, Any],
        elapsed_ms: Callable[[], int],
    ) -> None:
        system_content = resolve_system_prompt(prompt_preset, custom_prompt)
        if summary:
            system_content += f"\n\n[CONVERSATION CONTEXT SO FAR:\n{summary}]"

        recent = history[-settings.RECENT_WINDOW :]
        lc_messages = _to_langchain_messages(system_content, recent)
        llm = self._get_llm(model=model, temperature=0.6, max_tokens=260)

        buf = ""
        in_think = False
        first = True

        async for chunk in llm.astream(lc_messages):
            delta = chunk.content if isinstance(chunk.content, str) else ""
            if not delta:
                continue

            if "<think>" in delta:
                in_think = True
                delta = delta.split("<think>", 1)[0]
            if in_think:
                if "</think>" in delta:
                    in_think = False
                    delta = delta.split("</think>", 1)[1]
                else:
                    continue

            if not delta:
                continue

            if "llm_first_token_ms" not in metrics:
                metrics["llm_first_token_ms"] = elapsed_ms()

            buf += delta
            while True:
                sentence, buf = pop_sentence(buf, first)
                if sentence is None:
                    break
                first = False
                await queue.put(sentence)

        if buf.strip():
            await queue.put(buf.strip())
        await queue.put(None)

    async def summarize_turns(
        self,
        previous_summary: str,
        turns: list[dict[str, str]],
        model: str,
    ) -> str:
        convo_lines = [
            f"{'User' if m['role'] == 'user' else 'Assistant'}: {m['content']}"
            for m in turns
        ]
        prompt = (
            f"Current background summary:\n{previous_summary or 'None'}\n\n"
            f"New conversation turns to integrate:\n{chr(10).join(convo_lines)}\n\n"
            "Task: Write a concise 2-3 sentence running summary capturing key topics, goals, and facts. Plain text only."
        )
        llm = self._get_llm(model=model, temperature=0.3, max_tokens=160)
        res = await llm.ainvoke([HumanMessage(content=prompt)])
        return res.content.strip() if isinstance(res.content, str) else ""


llm_service = GroqLangChainService()
