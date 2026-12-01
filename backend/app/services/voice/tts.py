from abc import ABC, abstractmethod
import asyncio
from concurrent.futures import ThreadPoolExecutor
import threading
from typing import Any, AsyncIterator

import numpy as np
import torch

from app.core.config import settings
from app.core.logging import logger


class BaseTTSService(ABC):
    """Abstract interface for streaming neural text-to-speech engines."""

    @abstractmethod
    def warmup(self) -> None:
        raise NotImplementedError

    @abstractmethod
    def stream_pcm(
        self,
        text: str,
        voice: str = settings.TTS_VOICE,
        speed: float = settings.TTS_SPEED,
    ) -> AsyncIterator[bytes]:
        raise NotImplementedError


class KokoroTTSService(BaseTTSService):
    """Kokoro-82M streaming synthesizer delivering 24 kHz mono Int16 PCM chunks."""

    def __init__(self) -> None:
        self._pipe = None
        self._init_lock = threading.Lock()
        self._synth_lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="kokoro-tts")

    def warmup(self) -> None:
        with self._init_lock:
            if self._pipe is not None:
                return
            torch.set_num_threads(settings.TORCH_NUM_THREADS)
            from kokoro import KPipeline

            self._pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
            with torch.inference_mode():
                for _ in self._pipe("Warm up.", voice=settings.TTS_VOICE):
                    pass
            logger.info(
                "Kokoro TTS ready (voice=%s, torch_threads=%d)",
                settings.TTS_VOICE,
                settings.TORCH_NUM_THREADS,
            )

    async def stream_pcm(
        self,
        text: str,
        voice: str = settings.TTS_VOICE,
        speed: float = settings.TTS_SPEED,
    ) -> AsyncIterator[bytes]:
        if self._pipe is None:
            await asyncio.to_thread(self.warmup)

        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[Any] = asyncio.Queue()
        stop_event = threading.Event()

        def put_item(item: Any) -> None:
            try:
                loop.call_soon_threadsafe(queue.put_nowait, item)
            except RuntimeError:
                pass

        def work() -> None:
            try:
                with self._synth_lock:
                    if stop_event.is_set():
                        return
                    with torch.inference_mode():
                        for _, _, audio in self._pipe(text, voice=voice, speed=speed):
                            if stop_event.is_set():
                                break
                            if hasattr(audio, "detach"):
                                arr = audio.detach().cpu().numpy()
                            elif hasattr(audio, "numpy"):
                                arr = audio.numpy()
                            else:
                                arr = np.asarray(audio)
                            pcm = (
                                (np.clip(np.asarray(arr), -1.0, 1.0) * 32767)
                                .astype(np.int16)
                                .tobytes()
                            )
                            if pcm:
                                put_item(pcm)
            except Exception as exc:
                put_item(exc)
            finally:
                put_item(None)

        future = loop.run_in_executor(self._executor, work)
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                if isinstance(item, Exception):
                    raise item
                yield item
        finally:
            stop_event.set()
            if future.done():
                try:
                    future.result()
                except Exception:
                    pass


tts_service = KokoroTTSService()
