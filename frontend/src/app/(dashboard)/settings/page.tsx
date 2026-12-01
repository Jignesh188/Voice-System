"use client";

import React, { useEffect, useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { api } from "@/lib/api";
import type { VoiceCatalogOut, VoicePreferences } from "@/lib/types";

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [orgName, setOrgName] = useState(user?.organization.name ?? "");
  const [catalog, setCatalog] = useState<VoiceCatalogOut | null>(null);
  const [prefs, setPrefs] = useState<VoicePreferences | null>(
    user?.voice_preferences ?? null
  );
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    api
      .getVoiceCatalog()
      .then((cat) => {
        setCatalog(cat);
        setPrefs(cat.preferences);
      })
      .catch(() => {});
  }, []);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefs) return;
    await Promise.all([
      api.updatePreferences(prefs),
      orgName.trim() && orgName !== user?.organization.name
        ? api.updateOrganization(orgName)
        : Promise.resolve(),
    ]);
    await refreshUser();
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  if (!prefs || !catalog) {
    return (
      <div className="flex min-h-[calc(100vh-48px)] items-center justify-center">
        <span className="label-mono">Loading settings...</span>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSaveAll}
      className="grid min-h-[calc(100vh-48px)] w-full grid-cols-1 bg-[var(--paper)] lg:grid-cols-12"
    >
      {/* Left 5 Cols: Organization Workspace */}
      <section className="border-b border-[var(--line)] bg-[var(--paper-2)] p-8 sm:p-12 lg:col-span-5 lg:border-r lg:border-b-0">
        <span className="num-badge o">01</span>
        <h1 className="wide mt-4 text-3xl">Organization Workspace</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          All voice sessions, transcripts, and turn metrics are isolated to this organization.
        </p>

        <div className="mt-8 space-y-5">
          <div>
            <label className="label-mono mb-1.5 block">Organization Name</label>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full border border-[var(--line)] bg-[var(--paper)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
            />
          </div>

          <div>
            <label className="label-mono mb-1.5 block">Workspace Slug</label>
            <input
              type="text"
              disabled
              value={user?.organization.slug ?? ""}
              className="w-full border border-[var(--line)] bg-[var(--paper)] px-3.5 py-2.5 font-mono text-xs text-[var(--muted)] opacity-75"
            />
          </div>

          <div className="border border-[var(--line)] bg-[var(--paper)] p-4">
            <div className="label-mono">Fixed Audio Engines</div>
            <p className="mt-1.5 text-xs text-[var(--muted)]">
              STT: <strong className="text-[var(--ink)]">Faster-Whisper base.en</strong> · TTS:{" "}
              <strong className="text-[var(--ink)]">Kokoro-82M</strong> · VAD:{" "}
              <strong className="text-[var(--ink)]">WebRTC + RMS</strong>
            </p>
          </div>
        </div>
      </section>

      {/* Right 7 Cols: Voice Pipeline Defaults */}
      <section className="flex flex-col justify-between p-8 sm:p-12 lg:col-span-7">
        <div className="space-y-6">
          <div>
            <span className="num-badge">02</span>
            <h2 className="wide mt-4 text-3xl">Groq LLM & Kokoro Voice Defaults</h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="label-mono mb-1.5 block">Groq LLM Model</label>
              <select
                value={prefs.llm_model}
                onChange={(e) => setPrefs({ ...prefs, llm_model: e.target.value })}
                className="w-full border border-[var(--line)] bg-[var(--paper-2)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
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
                onChange={(e) => setPrefs({ ...prefs, tts_voice: e.target.value })}
                className="w-full border border-[var(--line)] bg-[var(--paper-2)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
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
                  setPrefs({
                    ...prefs,
                    system_prompt_preset:
                      e.target.value as VoicePreferences["system_prompt_preset"],
                  })
                }
                className="w-full border border-[var(--line)] bg-[var(--paper-2)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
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
                onChange={(e) => setPrefs({ ...prefs, silence_ms: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--heat)]"
              />
            </div>

            <div>
              <div className="label-mono mb-1.5 flex justify-between">
                <span>Speech Speed</span>
                <b>{prefs.tts_speed.toFixed(2)}x</b>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={prefs.tts_speed}
                onChange={(e) => setPrefs({ ...prefs, tts_speed: Number(e.target.value) })}
                className="w-full accent-[var(--heat)]"
              />
            </div>

            <div>
              <div className="label-mono mb-1.5 flex justify-between">
                <span>Barge-In Sensitivity</span>
                <b>{prefs.barge_ms} ms</b>
              </div>
              <input
                type="range"
                min={180}
                max={900}
                step={20}
                value={prefs.barge_ms}
                onChange={(e) => setPrefs({ ...prefs, barge_ms: Number(e.target.value) })}
                className="w-full accent-[var(--heat)]"
              />
            </div>
          </div>

          {prefs.system_prompt_preset === "custom" && (
            <div>
              <label className="label-mono mb-1.5 block">Custom System Prompt</label>
              <textarea
                rows={4}
                value={prefs.custom_system_prompt ?? ""}
                onChange={(e) =>
                  setPrefs({ ...prefs, custom_system_prompt: e.target.value })
                }
                className="w-full border border-[var(--line)] bg-[var(--paper-2)] p-3 text-xs text-[var(--ink)] focus:border-[var(--heat-deep)] focus:outline-none"
                placeholder="Write custom instructions for spoken responses..."
              />
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-[var(--line)] pt-6">
          {savedBanner ? (
            <span className="label-mono inline-flex items-center gap-1.5 !text-[var(--heat-deep)]">
              <Check className="h-4 w-4" />
              Preferences saved to MongoDB
            </span>
          ) : (
            <span className="label-mono">Changes apply on save</span>
          )}

          <button type="submit" className="btn-pill">
            <span>Save Settings</span>
            <span className="dot" aria-hidden="true">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      </section>
    </form>
  );
}
