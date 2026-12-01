"use client";

import React, { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import type { TranscriptEntry } from "@/lib/types";

const TranscriptBubble = React.memo(function TranscriptBubble({
  entry,
}: {
  entry: TranscriptEntry;
}) {
  const isUser = entry.role === "user";
  return (
    <div
      className={`border-l-2 px-4 py-2.5 text-sm leading-relaxed ${
        isUser
          ? "border-[var(--heat)] bg-[var(--paper-2)]"
          : "border-[var(--ink)] bg-[var(--paper)]"
      }`}
    >
      <div className="label-mono mb-1 flex items-center justify-between">
        <span>{isUser ? "You" : "AetherVoice"}</span>
        {entry.interrupted && <b>interrupted</b>}
      </div>
      <p className="text-[var(--ink)]">{entry.content}</p>
    </div>
  );
});

export function TranscriptFeed({
  entries,
  isConnected,
  onSendText,
}: {
  entries: TranscriptEntry[];
  isConnected: boolean;
  onSendText: (text: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [entries.length, entries[entries.length - 1]?.content]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !isConnected) return;
    onSendText(draft);
    setDraft("");
  };

  return (
    <div className="flex flex-1 flex-col border-t border-[var(--line)] bg-[var(--paper)]">
      <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-2.5">
        <span className="label-mono">Live Transcript</span>
        <span className="font-mono text-[11px] text-[var(--muted)]">{entries.length} turns</span>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto p-4 min-h-[220px]">
        {entries.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <span className="num-badge o mb-2">READY</span>
            <p className="max-w-xs text-xs text-[var(--muted)]">
              Press <strong className="text-[var(--ink)]">Start Voice Call</strong> and speak
              naturally. Turns are saved to MongoDB.
            </p>
          </div>
        ) : (
          entries.map((entry) => <TranscriptBubble key={entry.id} entry={entry} />)
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center border-t border-[var(--line)] bg-[var(--paper-2)]"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={!isConnected}
          placeholder={
            isConnected
              ? "Or type a message while on the call..."
              : "Connect call to send voice or text..."
          }
          className="flex-1 bg-transparent px-4 py-3 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!isConnected || !draft.trim()}
          className="mr-2 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--heat)] text-[var(--on-heat)] transition-opacity hover:opacity-90 disabled:opacity-35"
          aria-label="Send text turn"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
