from abc import ABC, abstractmethod
import asyncio
import re
import threading

import numpy as np

from app.core.config import settings
from app.core.logging import logger


def prepare_audio_for_stt(pcm: bytes) -> np.ndarray:
    """Convert raw 16 kHz PCM16 bytes to bounded-gain float32 array."""
    if not pcm or len(pcm) < 2:
        return np.zeros(0, dtype=np.float32)
    if len(pcm) % 2 != 0:
        pcm = pcm[:-1]
    audio_data = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
    if len(audio_data) == 0:
        return audio_data
    max_val = float(np.max(np.abs(audio_data)))
    if max_val >= 0.05:
        gain = min(0.85 / max_val, 3.5)
        audio_data = audio_data * gain
    return audio_data


def is_hallucinated_repetition(text: str) -> bool:
    if not text:
        return False
    if re.search(r"(.{3,40}?)(?:[.,!?\s]+\1){2,}", text, flags=re.IGNORECASE):
        return True
    words = text.lower().split()
    if len(words) >= 6 and len(set(words)) <= 2:
        return True
    return False


class BaseSTTService(ABC):
    """Abstract interface for speech-to-text providers."""

    @abstractmethod
    def warmup_local(self) -> None:
        raise NotImplementedError

    @abstractmethod
    async def transcribe(self, pcm: bytes, language: str = "en") -> str:
        raise NotImplementedError


class FasterWhisperSTTService(BaseSTTService):
    """Single-model local Faster-Whisper (base.en) Speech-to-Text service tuned for CPU speed."""

    def __init__(self, model_name: str = settings.STT_MODEL_LOCAL) -> None:
        self._model_name = model_name
        self._local_model = None
        self._lock = threading.Lock()

    def warmup_local(self) -> None:
        with self._lock:
            if self._local_model is not None:
                return
            from faster_whisper import WhisperModel

            try:
                self._local_model = WhisperModel(
                    self._model_name,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=settings.WHISPER_CPU_THREADS,
                    local_files_only=True,
                )
            except Exception:
                self._local_model = WhisperModel(
                    self._model_name,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=settings.WHISPER_CPU_THREADS,
                )
            _ = list(
                self._local_model.transcribe(
                    np.zeros(16000, dtype=np.float32),
                    language=settings.STT_LANGUAGE,
                    beam_size=1,
                    without_timestamps=True,
                )[0]
            )
            logger.info(
                "Faster-Whisper STT ready (%s, cpu_threads=%d)",
                self._model_name,
                settings.WHISPER_CPU_THREADS,
            )

    async def transcribe(self, pcm: bytes, language: str = "en") -> str:
        audio_data = prepare_audio_for_stt(pcm)
        if len(audio_data) == 0:
            return ""
        if self._local_model is None:
            await asyncio.to_thread(self.warmup_local)

        def _run() -> str:
            segments, _ = self._local_model.transcribe(
                audio_data,
                language=language or settings.STT_LANGUAGE,
                beam_size=1,
                best_of=1,
                temperature=0.0,
                without_timestamps=True,
                word_timestamps=False,
                vad_filter=False,
                initial_prompt="A clear direct conversational English voice chat.",
                condition_on_previous_text=False,
                no_speech_threshold=settings.NO_SPEECH_THRESHOLD,
                compression_ratio_threshold=2.4,
            )
            valid = []
            for seg in segments:
                if seg.no_speech_prob > settings.NO_SPEECH_THRESHOLD:
                    continue
                if seg.compression_ratio > 2.4:
                    continue
                valid.append(seg.text)
            full_text = "".join(valid).strip()
            if is_hallucinated_repetition(full_text):
                return ""
            return full_text

        return await asyncio.to_thread(_run)


stt_service = FasterWhisperSTTService()
