"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { ControlDock } from "@/components/studio/ControlDock";
import { SpectrumVisualizer } from "@/components/studio/SpectrumVisualizer";
import { TranscriptFeed } from "@/components/studio/TranscriptFeed";
import { useVoiceSocket } from "@/hooks/useVoiceSocket";
import { api } from "@/lib/api";
import type { VoiceCatalogOut, VoicePreferences } from "@/lib/types";
import { useVoiceStore } from "@/stores/voiceStore";

const VoiceOrbCanvas = dynamic(
  () => import("@/components/studio/VoiceOrbCanvas").then((m) => m.VoiceOrbCanvas),
  { ssr: false }
);

const LatencyHud = dynamic(
  () => import("@/components/studio/LatencyHud").then((m) => m.LatencyHud),
  { ssr: false }
);

export default function StudioPage() {
  const { user, setUser } = useAuth();
  const [catalog, setCatalog] = useState<VoiceCatalogOut | null>(null);
  const [prefs, setPrefs] = useState<VoicePreferences | null>(
    user?.voice_preferences ?? null
  );

  const agentState = useVoiceStore((s) => s.agentState);
  const isConnected = useVoiceStore((s) => s.isConnected);
  const isMuted = useVoiceStore((s) => s.isMuted);
  const statusMessage = useVoiceStore((s) => s.statusMessage);
  const activeSessionId = useVoiceStore((s) => s.activeSessionId);
  const activeSessionTitle = useVoiceStore((s) => s.activeSessionTitle);
  const sessions = useVoiceStore((s) => s.sessions);
  const transcript = useVoiceStore((s) => s.transcript);
  const metrics = useVoiceStore((s) => s.metrics);
  const rxChunks = useVoiceStore((s) => s.rxChunks);
  const droppedFrames = useVoiceStore((s) => s.droppedFrames);

  const {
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
  } = useVoiceSocket();

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [sessionList, cat] = await Promise.all([
        api.listSessions(),
        api.getVoiceCatalog(),
      ]);
      useVoiceStore.getState().setSessions(sessionList);
      setCatalog(cat);
      setPrefs(cat.preferences);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (activeSessionId) {
      api
        .listSessions()
        .then((list) => useVoiceStore.getState().setSessions(list))
        .catch(() => {});
    }
  }, [activeSessionId, activeSessionTitle]);

  const handleSelectSession = async (sessionId: string) => {
    if (isConnected) await stop();
    try {
      const detail = await api.getSession(sessionId);
      const st = useVoiceStore.getState();
      st.setActiveSession(detail.id, detail.title);
      st.setTranscript(
        detail.messages.map((m) => ({
          id: m.id,
          turnId: m.turn_id,
          role: m.role,
          content: m.content,
          timestamp: new Date(m.created_at).getTime(),
          interrupted: m.was_interrupted,
        }))
      );
      st.clearRuntimeStats();
    } catch {
      // ignore
    }
  };

  const handleNewSession = async () => {
    if (isConnected) await stop();
    try {
      const created = await api.createSession("New Voice Session");
      const st = useVoiceStore.getState();
      st.setActiveSession(created.id, created.title);
      st.setTranscript([]);
      st.clearRuntimeStats();
      const updated = await api.listSessions();
      st.setSessions(updated);
    } catch {
      // ignore
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    if (activeSessionId === sessionId && isConnected) {
      await stop();
    }
    await api.deleteSession(sessionId);
    const remaining = await api.listSessions();
    const st = useVoiceStore.getState();
    st.setSessions(remaining);
    if (activeSessionId === sessionId) {
      st.setActiveSession(null, "New Voice Session");
      st.setTranscript([]);
    }
  };

  const handlePreferencePatch = async (patch: Partial<VoicePreferences>) => {
    if (!prefs) return;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    if (isConnected) pushPreferencesLive(next);
    try {
      const saved = await api.updatePreferences(next);
      setPrefs(saved);
      setUser((prev) => (prev ? { ...prev, voice_preferences: saved } : prev));
    } catch {
      // ignore
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-48px)] w-full grid-cols-1 lg:grid-cols-12">
      {/* Left Rail: Persistent MongoDB Sessions */}
      <aside className="flex flex-col border-b border-[var(--line)] bg-[var(--paper-2)] lg:col-span-3 lg:h-[calc(100vh-48px)] lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <span className="label-mono">
            [ <b>SESSIONS</b> ]
          </span>
          <button
            type="button"
            onClick={handleNewSession}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--ink)] px-3 py-1 text-[11px] font-medium text-[var(--paper)] transition-opacity hover:opacity-85"
          >
            <Plus className="h-3 w-3" />
            New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {sessions.length === 0 ? (
            <div className="p-5 text-xs text-[var(--muted)]">
              No saved calls yet. Start a voice call to create your first session.
            </div>
          ) : (
            sessions.map((sess) => {
              const active = sess.id === activeSessionId;
              return (
                <div
                  key={sess.id}
                  onClick={() => handleSelectSession(sess.id)}
                  className={`group flex cursor-pointer items-center justify-between border-b border-[var(--line)] px-4 py-3 transition-colors ${
                    active
                      ? "bg-[var(--paper)] border-l-2 border-l-[var(--heat)]"
                      : "hover:bg-[var(--paper)]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[var(--ink)]">
                      {sess.title}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[var(--muted)]">
                      {sess.total_turns} turns · {sess.model_snapshot.llm_model.split("/").pop()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSession(e, sess.id)}
                    className="ml-2 p-1 text-[var(--muted)] opacity-0 transition-opacity hover:text-[var(--heat-deep)] group-hover:opacity-100"
                    aria-label="Delete session"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Center Stage: Reactive Orb + Controls + Live Transcript */}
      <section className="flex flex-col border-b border-[var(--line)] bg-[var(--paper)] lg:col-span-6 lg:h-[calc(100vh-48px)] lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3">
          <div className="min-w-0">
            <h1 className="wide truncate text-base">{activeSessionTitle}</h1>
            <p className="font-mono text-[11px] text-[var(--muted)]">{statusMessage}</p>
          </div>
          <span
            className={`num-badge shrink-0 ${
              isConnected ? "o" : ""
            }`}
          >
            {agentState.toUpperCase()}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center px-4 py-4">
          <VoiceOrbCanvas
            agentState={agentState}
            micAnalyserRef={micAnalyserRef}
            ttsAnalyserRef={ttsAnalyserRef}
            size={196}
          />
          <div className="my-2 w-full">
            <SpectrumVisualizer
              agentState={agentState}
              micAnalyserRef={micAnalyserRef}
              ttsAnalyserRef={ttsAnalyserRef}
            />
          </div>
          <div className="mt-2">
            <ControlDock
              isConnected={isConnected}
              isMuted={isMuted}
              agentState={agentState}
              onStart={() => start(activeSessionId)}
              onStop={stop}
              onToggleMute={toggleMute}
              onInterrupt={manualInterrupt}
              onReset={resetMemory}
              onTestBeep={playTestBeep}
            />
          </div>
        </div>

        <TranscriptFeed
          entries={transcript}
          isConnected={isConnected}
          onSendText={sendTextMessage}
        />
      </section>

      {/* Right Panel: Telemetry & Live Pipeline Config */}
      <aside className="flex flex-col bg-[var(--paper)] lg:col-span-3 lg:h-[calc(100vh-48px)] lg:overflow-y-auto">
        <LatencyHud metrics={metrics} rxChunks={rxChunks} droppedFrames={droppedFrames} />

        <div className="space-y-4 p-4">
          <div className="label-mono border-b border-[var(--line)] pb-2">
            [ <b>LIVE CONFIG</b> ] · Whisper base.en + Kokoro
          </div>

          {catalog && prefs ? (
            <>
              <div>
                <label className="label-mono mb-1.5 block">Groq Answer Model</label>
                <select
                  value={prefs.llm_model}
                  onChange={(e) => handlePreferencePatch({ llm_model: e.target.value })}
                  className="w-full border border-[var(--line)] bg-[var(--paper-2)] px-3 py-2 text-xs text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
                >
                  {catalog.llm_models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label-mono mb-1.5 block">Kokoro TTS Voice</label>
                <select
                  value={prefs.tts_voice}
                  onChange={(e) => handlePreferencePatch({ tts_voice: e.target.value })}
                  className="w-full border border-[var(--line)] bg-[var(--paper-2)] px-3 py-2 text-xs text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
                >
                  {catalog.tts_voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label-mono mb-1.5 block">Persona Preset</label>
                <select
                  value={prefs.system_prompt_preset}
                  onChange={(e) =>
                    handlePreferencePatch({
                      system_prompt_preset:
                        e.target.value as VoicePreferences["system_prompt_preset"],
                    })
                  }
                  className="w-full border border-[var(--line)] bg-[var(--paper-2)] px-3 py-2 text-xs text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
                >
                  {catalog.prompt_presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="label-mono mb-1.5 flex justify-between">
                  <span>Silence Endpoint</span>
                  <b>{prefs.silence_ms} ms</b>
                </div>
                <input
                  type="range"
                  min={250}
                  max={1400}
                  step={30}
                  value={prefs.silence_ms}
                  onChange={(e) =>
                    handlePreferencePatch({ silence_ms: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--heat)]"
                />
              </div>
            </>
          ) : (
            <div className="label-mono">Loading pipeline catalog...</div>
          )}
        </div>
      </aside>
    </div>
  );
}
