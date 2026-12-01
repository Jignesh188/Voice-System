"use client";

import React from "react";
import type { TurnMetrics } from "@/lib/types";

export const LatencyHud = React.memo(function LatencyHud({
  metrics,
  rxChunks,
  droppedFrames,
}: {
  metrics: TurnMetrics | null;
  rxChunks: number;
  droppedFrames: number;
}) {
  const rows = [
    { label: "VAD Wait", value: metrics?.endpoint_wait_ms },
    { label: "Whisper STT", value: metrics?.stt_ms },
    { label: "Groq TTFT", value: metrics?.llm_first_token_ms },
    { label: "First Audio", value: metrics?.first_audio_sent_ms },
  ];

  return (
    <div className="border-b border-[var(--line)] bg-[var(--paper)]">
      <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
        <span className="label-mono">Turn Telemetry</span>
        <span className="font-mono text-[11px] font-semibold text-[var(--heat-deep)]">
          {metrics?.perceived_after_you_stop_ms !== undefined
            ? `${metrics.perceived_after_you_stop_ms} ms total`
            : "awaiting turn"}
        </span>
      </div>

      <div className="grid grid-cols-2">
        {rows.map((row, idx) => (
          <div
            key={row.label}
            className={`p-3.5 ${idx % 2 === 0 ? "border-r border-[var(--line)]" : ""} ${
              idx < 2 ? "border-b border-[var(--line)]" : ""
            }`}
          >
            <div className="label-mono">{row.label}</div>
            <div className="mt-1 font-mono text-base font-semibold text-[var(--ink)]">
              {row.value !== undefined ? `${row.value} ms` : "—"}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 font-mono text-[11px] text-[var(--muted)]">
        <span>TTS pkts: {rxChunks}</span>
        <span>Dropped: {droppedFrames}</span>
      </div>
    </div>
  );
});
