"use client";

import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import type { AnalyticsOut, SessionDetailOut, SessionOut } from "@/lib/types";

export default function HistoryPage() {
  const [sessions, setSessions] = useState<SessionOut[]>([]);
  const [selected, setSelected] = useState<SessionDetailOut | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsOut | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    Promise.all([api.listSessions(), api.getAnalytics()])
      .then(([list, stats]) => {
        setSessions(list);
        setAnalytics(stats);
        if (list[0]) {
          api.getSession(list[0].id).then(setSelected).catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  const filtered = sessions.filter((s) =>
    s.title.toLowerCase().includes(query.toLowerCase())
  );

  const statsRow = [
    { label: "Total Voice Turns", val: analytics?.total_turns ?? 0 },
    { label: "Avg Whisper STT", val: `${analytics?.avg_stt_ms ?? 0} ms` },
    { label: "Avg Groq TTFT", val: `${analytics?.avg_llm_first_token_ms ?? 0} ms` },
    { label: "Avg First Audio", val: `${analytics?.avg_first_audio_sent_ms ?? 0} ms` },
  ];

  return (
    <div className="flex min-h-[calc(100vh-48px)] w-full flex-col bg-[var(--paper)]">
      {/* Top 4-Cell Telemetry Bar */}
      <div className="grid grid-cols-2 border-b border-[var(--line)] sm:grid-cols-4">
        {statsRow.map((stat, idx) => (
          <div
            key={stat.label}
            className={`p-5 sm:p-6 ${
              idx < 3 ? "border-r border-[var(--line)]" : ""
            } border-b border-[var(--line)] sm:border-b-0`}
          >
            <div className="label-mono">{stat.label}</div>
            <div className="wide mt-2 text-2xl sm:text-3xl">{stat.val}</div>
          </div>
        ))}
      </div>

      {/* Full-Screen Split Browser */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
        <aside className="flex flex-col border-b border-[var(--line)] bg-[var(--paper-2)] lg:col-span-4 lg:border-r lg:border-b-0">
          <div className="relative border-b border-[var(--line)] bg-[var(--paper)]">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search call transcripts..."
              className="w-full bg-transparent py-3.5 pr-4 pl-10 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
            />
          </div>

          <div className="flex-1 overflow-y-auto">
            {filtered.map((s) => {
              const active = selected?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => api.getSession(s.id).then(setSelected).catch(() => {})}
                  className={`w-full border-b border-[var(--line)] px-5 py-4 text-left transition-colors ${
                    active
                      ? "bg-[var(--paper)] border-l-2 border-l-[var(--heat)]"
                      : "hover:bg-[var(--paper)]"
                  }`}
                >
                  <div className="truncate text-sm font-semibold text-[var(--ink)]">{s.title}</div>
                  <div className="mt-1 font-mono text-[11px] text-[var(--muted)]">
                    {new Date(s.last_active_at).toLocaleString()} · {s.total_turns} turns
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="p-6 text-xs text-[var(--muted)]">No matching call sessions.</div>
            )}
          </div>
        </aside>

        <section className="flex flex-col bg-[var(--paper)] lg:col-span-8">
          {selected ? (
            <>
              <div className="border-b border-[var(--line)] px-6 py-5 sm:px-8">
                <span className="label-mono">
                  [ <b>TRANSCRIPT</b> ] · {selected.total_turns} turns
                </span>
                <h1 className="wide mt-2 text-2xl">{selected.title}</h1>
                {selected.rolling_summary && (
                  <p className="mt-3 border border-[var(--line)] bg-[var(--paper-2)] p-3.5 text-xs leading-relaxed text-[var(--muted)]">
                    <strong className="text-[var(--heat-deep)]">Rolling Summary: </strong>
                    {selected.rolling_summary}
                  </p>
                )}
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto p-6 sm:p-8">
                {selected.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`border-l-2 px-4 py-3 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "border-[var(--heat)] bg-[var(--paper-2)]"
                        : "border-[var(--ink)] bg-[var(--paper)]"
                    }`}
                  >
                    <div className="label-mono mb-1">
                      {m.role} · Turn #{m.turn_id}
                    </div>
                    <p>{m.content}</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--muted)]">
              Select a session to inspect its MongoDB transcript and rolling summary.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
