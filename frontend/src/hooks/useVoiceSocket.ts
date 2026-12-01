"use client";

import { useCallback, useEffect, useRef } from "react";
import { api, WS_BASE } from "@/lib/api";
import type { VoicePreferences } from "@/lib/types";
import { useVoiceStore } from "@/stores/voiceStore";

const MAX_PENDING_FRAMES = 150;
const MAX_WS_BUFFERED_BYTES = 64 * 1024;

export interface AudioAnalyserHandles {
  micAnalyser: AnalyserNode | null;
  ttsAnalyser: AnalyserNode | null;
}

export function useVoiceSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const wsReadyRef = useRef(false);
  const runningRef = useRef(false);
  const startingRef = useRef(false);
  const mutedRef = useRef(false);
  const seqRef = useRef(0);
  const seqInitializedRef = useRef(false);
  const retryRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingFramesRef = useRef<ArrayBuffer[]>([]);

  const micCtxRef = useRef<AudioContext | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const ttsAnalyserRef = useRef<AnalyserNode | null>(null);

  const ttsRateRef = useRef(24000);
  const nextTimeRef = useRef(0);
  const sourcesRef = useRef<Array<{ source: AudioBufferSourceNode; turnId: number }>>([]);
  const activeTurnIdRef = useRef<number | null>(null);
  const playbackTurnIdRef = useRef<number | null>(null);
  const playbackActiveRef = useRef(false);
  const activeSessionIdRef = useRef<string | null>(null);

  const store = useVoiceStore;

  const sendControl = useCallback((type: string, extra: Record<string, unknown> = {}) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, ...extra }));
    }
  }, []);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
  }, []);

  const startHeartbeat = useCallback(() => {
    stopHeartbeat();
    heartbeatTimerRef.current = setInterval(() => {
      sendControl("ping", { ts: Date.now() });
    }, 20000);
  }, [sendControl, stopHeartbeat]);

  const reportPlaybackStarted = useCallback(
    (turnId: number) => {
      if (playbackActiveRef.current && playbackTurnIdRef.current === turnId) return;
      playbackActiveRef.current = true;
      playbackTurnIdRef.current = turnId;
      store.getState().setAgentState("speaking");
      sendControl("playback_started", { turn_id: turnId });
    },
    [sendControl, store]
  );

  const reportPlaybackStopped = useCallback(
    (turnId: number) => {
      if (!playbackActiveRef.current || playbackTurnIdRef.current !== turnId) return;
      playbackActiveRef.current = false;
      playbackTurnIdRef.current = null;
      if (runningRef.current) {
        store.getState().setAgentState("listening");
      }
      sendControl("playback_stopped", { turn_id: turnId });
    },
    [sendControl, store]
  );

  const stopPlayback = useCallback(
    (notifyServer = true) => {
      const oldTurnId = playbackTurnIdRef.current;
      for (const item of sourcesRef.current) {
        try {
          item.source.stop();
          item.source.disconnect();
        } catch {
          // ignore already-stopped nodes
        }
      }
      sourcesRef.current = [];
      nextTimeRef.current = 0;

      if (notifyServer && oldTurnId !== null) {
        reportPlaybackStopped(oldTurnId);
      } else {
        playbackActiveRef.current = false;
        playbackTurnIdRef.current = null;
      }
    },
    [reportPlaybackStopped]
  );

  const makeAudioPacket = useCallback((frameBuffer: ArrayBuffer) => {
    const packet = new Uint8Array(4 + frameBuffer.byteLength);
    new DataView(packet.buffer).setUint32(0, seqRef.current >>> 0, false);
    packet.set(new Uint8Array(frameBuffer), 4);
    seqRef.current = (seqRef.current + 1) >>> 0;
    return packet.buffer;
  }, []);

  const flushPendingFrames = useCallback(() => {
    const ws = wsRef.current;
    if (!runningRef.current || !wsReadyRef.current || !ws || ws.readyState !== WebSocket.OPEN) {
      return;
    }
    while (pendingFramesRef.current.length > 0 && ws.bufferedAmount < MAX_WS_BUFFERED_BYTES) {
      const packet = pendingFramesRef.current.shift()!;
      try {
        ws.send(packet);
      } catch {
        pendingFramesRef.current.unshift(packet);
        try {
          ws.close();
        } catch {
          // ignore
        }
        return;
      }
    }
  }, []);

  const sendFrame = useCallback(
    (frameBuffer: ArrayBuffer) => {
      if (!runningRef.current || mutedRef.current || !frameBuffer || frameBuffer.byteLength === 0) {
        return;
      }
      const packet = makeAudioPacket(frameBuffer);
      const ws = wsRef.current;
      if (
        wsReadyRef.current &&
        ws &&
        ws.readyState === WebSocket.OPEN &&
        pendingFramesRef.current.length === 0 &&
        ws.bufferedAmount < MAX_WS_BUFFERED_BYTES
      ) {
        try {
          ws.send(packet);
          return;
        } catch {
          // queue below
        }
      }

      if (pendingFramesRef.current.length >= MAX_PENDING_FRAMES) {
        pendingFramesRef.current.shift();
        store.getState().incrementDroppedFrames();
      }
      pendingFramesRef.current.push(packet);
      flushPendingFrames();
    },
    [flushPendingFrames, makeAudioPacket, store]
  );

  const playPacket = useCallback(
    (packetBuffer: ArrayBuffer) => {
      const playCtx = playCtxRef.current;
      if (!runningRef.current || !playCtx || playCtx.state === "closed") return;
      if (!(packetBuffer instanceof ArrayBuffer) || packetBuffer.byteLength < 6) return;

      const view = new DataView(packetBuffer);
      const turnId = view.getUint32(0, false);
      if (activeTurnIdRef.current === null || turnId !== activeTurnIdRef.current) {
        return;
      }

      const pcmBuffer = packetBuffer.slice(4);
      if (pcmBuffer.byteLength % 2 !== 0) return;

      store.getState().incrementRxChunks();
      if (playCtx.state !== "running") {
        playCtx.resume().catch(() => {});
      }

      const int16 = new Int16Array(pcmBuffer);
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768;
      }

      const audioBuffer = playCtx.createBuffer(1, float32.length, ttsRateRef.current);
      audioBuffer.copyToChannel(float32, 0);

      const source = playCtx.createBufferSource();
      source.buffer = audioBuffer;

      if (ttsAnalyserRef.current) {
        source.connect(ttsAnalyserRef.current);
      } else {
        source.connect(playCtx.destination);
      }

      const startAt = Math.max(playCtx.currentTime + 0.035, nextTimeRef.current);
      source.start(startAt);
      nextTimeRef.current = startAt + audioBuffer.duration;
      sourcesRef.current.push({ source, turnId });
      reportPlaybackStarted(turnId);

      source.onended = () => {
        sourcesRef.current = sourcesRef.current.filter((item) => item.source !== source);
        if (!sourcesRef.current.some((item) => item.turnId === turnId)) {
          reportPlaybackStopped(turnId);
        }
      };
    },
    [reportPlaybackStarted, reportPlaybackStopped, store]
  );

  const handleServerJson = useCallback(
    (message: Record<string, unknown>) => {
      const state = store.getState();
      const type = message.type as string;

      if (type === "ready") {
        ttsRateRef.current = (message.tts_rate as number) || 24000;
        if (typeof message.session_id === "string") {
          activeSessionIdRef.current = message.session_id;
          state.setActiveSession(message.session_id, message.title as string | undefined);
        }
        if (!seqInitializedRef.current) {
          const initialSeq = Number.isInteger(message.expected_seq)
            ? ((message.expected_seq as number) >>> 0)
            : 0;
          const queuedAudio = pendingFramesRef.current.map((p) => p.slice(4));
          pendingFramesRef.current = [];
          seqRef.current = initialSeq;
          seqInitializedRef.current = true;
          for (const buf of queuedAudio) {
            pendingFramesRef.current.push(makeAudioPacket(buf));
          }
        }
        wsReadyRef.current = true;
        state.setConnected(true);
        state.setAgentState("listening");
        state.setStatusMessage("Live · Listening");
        flushPendingFrames();
      } else if (type === "turn_start") {
        const turnId = message.turn_id as number;
        if (activeTurnIdRef.current !== turnId) {
          stopPlayback();
          activeTurnIdRef.current = turnId;
        }
        state.setAgentState("thinking");
        state.setStatusMessage("Thinking with Groq...");
      } else if (type === "user_text") {
        state.appendTranscript({
          id: `u-${message.turn_id}-${Date.now()}`,
          turnId: (message.turn_id as number) || 0,
          role: "user",
          content: message.text as string,
          timestamp: Date.now(),
        });
      } else if (type === "ai_text") {
        state.appendTranscript({
          id: `a-${message.turn_id}-${Date.now()}`,
          turnId: (message.turn_id as number) || 0,
          role: "assistant",
          content: message.text as string,
          timestamp: Date.now(),
        });
      } else if (type === "interrupt") {
        if (message.turn_id === undefined || activeTurnIdRef.current === message.turn_id) {
          stopPlayback();
          activeTurnIdRef.current = null;
        }
        state.setAgentState("interrupted");
        state.setStatusMessage("Interrupted · Listening");
        setTimeout(() => {
          if (runningRef.current && store.getState().agentState === "interrupted") {
            store.getState().setAgentState("listening");
          }
        }, 450);
      } else if (type === "turn_done") {
        if (typeof message.title === "string") {
          state.setActiveSession(activeSessionIdRef.current, message.title);
        }
        if (!playbackActiveRef.current && runningRef.current) {
          state.setAgentState("listening");
          state.setStatusMessage("Live · Listening");
        }
      } else if (type === "metrics") {
        state.setMetrics({
          endpoint_wait_ms: message.endpoint_wait_ms as number | undefined,
          stt_ms: message.stt_ms as number | undefined,
          llm_first_token_ms: message.llm_first_token_ms as number | undefined,
          first_audio_sent_ms: message.first_audio_sent_ms as number | undefined,
          perceived_after_you_stop_ms: message.perceived_after_you_stop_ms as number | undefined,
        });
      } else if (type === "reset_ack") {
        state.setTranscript([]);
        state.setStatusMessage("Conversation memory cleared");
      } else if (type === "error") {
        state.setStatusMessage(`Error: ${message.message}`);
      }
    },
    [flushPendingFrames, makeAudioPacket, stopPlayback, store]
  );

  const connectSocket = useCallback(
    async (sessionId?: string | null) => {
      if (!runningRef.current) return;
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.CONNECTING ||
          wsRef.current.readyState === WebSocket.OPEN)
      ) {
        return;
      }

      try {
        store.getState().setAgentState("connecting");
        store.getState().setStatusMessage("Authenticating WebSocket...");
        const { ws_token } = await api.issueWsToken();
        if (!runningRef.current) return;

        const targetSession = sessionId ?? activeSessionIdRef.current;
        const params = new URLSearchParams({ token: ws_token });
        if (targetSession) params.set("session_id", targetSession);

        const socket = new WebSocket(`${WS_BASE}/api/v1/ws/voice?${params.toString()}`);
        wsRef.current = socket;
        wsReadyRef.current = false;
        socket.binaryType = "arraybuffer";

        socket.onopen = () => {
          if (wsRef.current !== socket || !runningRef.current) return;
          retryRef.current = 0;
          startHeartbeat();
          flushPendingFrames();
        };

        socket.onmessage = (event) => {
          if (wsRef.current !== socket || !runningRef.current) return;
          if (typeof event.data === "string") {
            try {
              handleServerJson(JSON.parse(event.data));
            } catch {
              // ignore invalid JSON
            }
          } else {
            playPacket(event.data);
          }
        };

        socket.onerror = () => {
          if (wsRef.current === socket && runningRef.current) {
            store.getState().setStatusMessage("WebSocket hiccup · Reconnecting...");
          }
        };

        socket.onclose = () => {
          if (wsRef.current !== socket) return;
          stopHeartbeat();
          wsRef.current = null;
          wsReadyRef.current = false;
          store.getState().setConnected(false);
          stopPlayback(false);
          activeTurnIdRef.current = null;
          if (!runningRef.current) return;

          const baseDelay = Math.min(5000, 350 * 2 ** retryRef.current++);
          const wait = Math.round(baseDelay + Math.random() * 250);
          store.getState().setAgentState("connecting");
          store.getState().setStatusMessage(`Reconnecting in ${wait}ms...`);
          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            if (runningRef.current) connectSocket(activeSessionIdRef.current);
          }, wait);
        };
      } catch (err) {
        store.getState().setAgentState("error");
        store
          .getState()
          .setStatusMessage(err instanceof Error ? err.message : "Failed to authenticate socket");
      }
    },
    [flushPendingFrames, handleServerJson, playPacket, startHeartbeat, stopHeartbeat, stopPlayback, store]
  );

  const cleanupAudio = useCallback(async () => {
    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
      } catch {
        // ignore
      }
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
    }
    for (const ctx of [micCtxRef.current, playCtxRef.current]) {
      if (ctx) {
        try {
          await ctx.close();
        } catch {
          // ignore
        }
      }
    }
    micCtxRef.current = null;
    playCtxRef.current = null;
    micSourceRef.current = null;
    workletNodeRef.current = null;
    silentGainRef.current = null;
    streamRef.current = null;
    micAnalyserRef.current = null;
    ttsAnalyserRef.current = null;
  }, []);

  const start = useCallback(
    async (sessionId?: string | null) => {
      if (runningRef.current || startingRef.current) return;
      startingRef.current = true;
      activeSessionIdRef.current = sessionId ?? store.getState().activeSessionId;
      seqInitializedRef.current = false;
      seqRef.current = 0;

      try {
        store.getState().setAgentState("connecting");
        store.getState().setStatusMessage("Initializing audio engine...");

        const playCtx = new AudioContext();
        await playCtx.resume();
        playCtxRef.current = playCtx;

        const ttsAnalyser = playCtx.createAnalyser();
        ttsAnalyser.fftSize = 128;
        ttsAnalyser.smoothingTimeConstant = 0.82;
        ttsAnalyser.connect(playCtx.destination);
        ttsAnalyserRef.current = ttsAnalyser;

        let micCtx: AudioContext;
        try {
          micCtx = new AudioContext({ sampleRate: 16000 });
        } catch {
          micCtx = new AudioContext();
        }
        await micCtx.resume();
        micCtxRef.current = micCtx;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        await micCtx.audioWorklet.addModule("/worklets/pcm-processor.js");
        const micSource = micCtx.createMediaStreamSource(stream);
        micSourceRef.current = micSource;

        const micAnalyser = micCtx.createAnalyser();
        micAnalyser.fftSize = 128;
        micAnalyser.smoothingTimeConstant = 0.8;
        micAnalyserRef.current = micAnalyser;

        const workletNode = new AudioWorkletNode(micCtx, "pcm-processor", {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [1],
        });
        workletNodeRef.current = workletNode;

        const silentGain = micCtx.createGain();
        silentGain.gain.value = 0;
        silentGainRef.current = silentGain;

        micSource.connect(micAnalyser);
        micAnalyser.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(micCtx.destination);

        workletNode.port.onmessage = (event) => sendFrame(event.data);

        runningRef.current = true;
        startingRef.current = false;
        retryRef.current = 0;
        await connectSocket(activeSessionIdRef.current);
      } catch (err) {
        startingRef.current = false;
        runningRef.current = false;
        await cleanupAudio();
        store.getState().setAgentState("error");
        store
          .getState()
          .setStatusMessage(err instanceof Error ? err.message : "Microphone access failed");
      }
    },
    [cleanupAudio, connectSocket, sendFrame, store]
  );

  const stop = useCallback(async () => {
    runningRef.current = false;
    startingRef.current = false;
    stopHeartbeat();
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    pendingFramesRef.current = [];
    stopPlayback(false);
    const socket = wsRef.current;
    wsRef.current = null;
    wsReadyRef.current = false;
    if (socket) {
      socket.onclose = null;
      try {
        socket.close();
      } catch {
        // ignore
      }
    }
    await cleanupAudio();
    store.getState().setConnected(false);
    store.getState().setAgentState("idle");
    store.getState().setStatusMessage("Call ended");
  }, [cleanupAudio, stopHeartbeat, stopPlayback, store]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    store.getState().setMuted(next);
  }, [store]);

  const manualInterrupt = useCallback(() => {
    stopPlayback(true);
    activeTurnIdRef.current = null;
    sendControl("interrupt");
  }, [sendControl, stopPlayback]);

  const resetMemory = useCallback(() => {
    stopPlayback(false);
    activeTurnIdRef.current = null;
    sendControl("reset");
  }, [sendControl, stopPlayback]);

  const sendTextMessage = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      sendControl("text_message", { text: text.trim() });
    },
    [sendControl]
  );

  const pushPreferencesLive = useCallback(
    (preferences: VoicePreferences) => {
      sendControl("update_settings", { preferences });
    },
    [sendControl]
  );

  const playTestBeep = useCallback(async () => {
    const ctx =
      playCtxRef.current && playCtxRef.current.state !== "closed"
        ? playCtxRef.current
        : new AudioContext();
    await ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.frequency.value = 528;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.48);
  }, []);

  useEffect(() => {
    return () => {
      if (runningRef.current || startingRef.current) {
        stop();
      }
    };
  }, [stop]);

  return {
    start,
    stop,
    toggleMute,
    manualInterrupt,
    resetMemory,
    sendTextMessage,
    pushPreferencesLive,
    playTestBeep,
    micAnalyserRef,
    ttsAnalyserRef,
  };
}
