from collections import deque
import math

import numpy as np
import webrtcvad

from app.core.config import settings

PRE_ROLL_FRAMES = 15
START_SPEECH_FRAMES = 5
MIN_SPEECH_FRAMES = 6
MAX_UTTERANCE_MS = 20000


class VoiceActivityDetector:
    """WebRTC VAD + RMS energy gate for low-latency frame-level speech detection."""

    def __init__(
        self,
        mode: int = settings.VAD_MODE,
        min_rms: int = settings.MIN_RMS,
    ) -> None:
        self.min_rms = min_rms
        self.vad = webrtcvad.Vad(mode)

    def reset(self) -> None:
        pass

    def is_speech(self, frame: bytes) -> bool:
        if len(frame) != settings.frame_bytes:
            return False
        samples = np.frombuffer(frame, dtype=np.int16).astype(np.float32)
        rms = float(np.sqrt(np.mean(samples * samples)))
        if rms < self.min_rms:
            return False
        return self.vad.is_speech(frame, settings.IN_RATE)


class SpeechEndpointer:
    """Encapsulates pre-roll ring buffering, speech onset, barge-in, and silence endpointing."""

    def __init__(self, silence_ms: int, barge_ms: int) -> None:
        self.detector = VoiceActivityDetector()
        self.silence_ms = silence_ms
        self.barge_ms = barge_ms
        self.pre: deque[bytes] = deque(maxlen=max(PRE_ROLL_FRAMES, self.barge_frames))
        self.flags: deque[bool] = deque(maxlen=max(12, self.barge_frames))
        self.buf: list[bytes] = []
        self.in_speech = False
        self.speech_frames = 0
        self.silence_frames = 0
        self.leftover = b""

    @property
    def barge_frames(self) -> int:
        return max(1, math.ceil(self.barge_ms / settings.FRAME_MS))

    def configure(self, silence_ms: int, barge_ms: int) -> None:
        self.silence_ms = silence_ms
        self.barge_ms = barge_ms
        self.pre = deque(list(self.pre), maxlen=max(PRE_ROLL_FRAMES, self.barge_frames))
        self.flags = deque(list(self.flags), maxlen=max(12, self.barge_frames))

    def reset(self) -> None:
        self.detector.reset()
        self.pre.clear()
        self.flags.clear()
        self.buf.clear()
        self.in_speech = False
        self.speech_frames = 0
        self.silence_frames = 0
        self.leftover = b""

    def push_frame(self, frame: bytes, is_ai_active: bool, client_playing: bool) -> tuple[bool, bytes | None, int]:
        """
        Process one 20ms PCM frame.
        Returns: (barge_in_triggered, completed_utterance_pcm_or_None, endpoint_wait_ms)
        """
        speech = self.detector.is_speech(frame)
        self.flags.append(speech)
        barge_in = False

        if not self.in_speech:
            self.pre.append(frame)
            need = self.barge_frames if is_ai_active else START_SPEECH_FRAMES
            recent = list(self.flags)[-need:]
            threshold = math.ceil((0.9 if client_playing else 0.8) * need)
            if len(recent) == need and sum(recent) >= threshold:
                barge_in = is_ai_active
                self.in_speech = True
                self.buf = list(self.pre)
                self.speech_frames = sum(recent)
                self.silence_frames = 0
            return barge_in, None, 0

        self.buf.append(frame)
        if speech:
            self.speech_frames += 1
            self.silence_frames = 0
        else:
            self.silence_frames += 1

        if (
            self.silence_frames * settings.FRAME_MS >= self.silence_ms
            or len(self.buf) * settings.FRAME_MS >= MAX_UTTERANCE_MS
        ):
            frames = self.buf
            speech_n = self.speech_frames
            wait_ms = self.silence_frames * settings.FRAME_MS
            self.buf = []
            self.in_speech = False
            self.speech_frames = 0
            self.silence_frames = 0
            self.flags.clear()
            self.pre.clear()

            if speech_n < MIN_SPEECH_FRAMES or not frames:
                return False, None, 0

            raw_audio = b"".join(frames)
            if len(raw_audio) < 2:
                return False, None, 0
            samples = np.frombuffer(raw_audio, dtype=np.int16).astype(np.float32)
            avg_rms = float(np.sqrt(np.mean(samples * samples)))
            if avg_rms < settings.MIN_UTTERANCE_RMS:
                return False, None, 0
            return False, raw_audio, wait_ms

        return False, None, 0
