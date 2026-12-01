"use client";

import React from "react";
import { Hand, Mic, MicOff, Phone, PhoneOff, RotateCcw, Volume2 } from "lucide-react";
import type { AgentState } from "@/lib/types";

interface ControlDockProps {
  isConnected: boolean;
  isMuted: boolean;
  agentState: AgentState;
  onStart: () => void;
  onStop: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onReset: () => void;
  onTestBeep: () => void;
}

export function ControlDock({
  isConnected,
  isMuted,
  agentState,
  onStart,
  onStop,
  onToggleMute,
  onInterrupt,
  onReset,
  onTestBeep,
}: ControlDockProps) {
  const isBusy = agentState === "thinking" || agentState === "speaking";

  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      {!isConnected && agentState !== "connecting" ? (
        <button type="button" onClick={onStart} className="btn-pill">
          <span>Start Voice Call</span>
          <span className="dot" aria-hidden="true">
            <Phone className="h-4 w-4" />
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={onStop}
          className="inline-flex h-11 items-center gap-2.5 rounded-full bg-[var(--heat)] px-5 text-sm font-medium text-[var(--on-heat)] transition-opacity hover:opacity-90"
        >
          <PhoneOff className="h-4 w-4" />
          End Call
        </button>
      )}

      <button
        type="button"
        onClick={onToggleMute}
        disabled={!isConnected}
        className={`btn-ghost-pill !h-10 !px-4 !text-xs ${
          isMuted ? "!border-[var(--heat)] !bg-[var(--heat)] !text-[var(--on-heat)]" : ""
        }`}
      >
        {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        {isMuted ? "Unmute" : "Mute"}
      </button>

      <button
        type="button"
        onClick={onInterrupt}
        disabled={!isConnected || !isBusy}
        className="btn-ghost-pill !h-10 !px-4 !text-xs"
      >
        <Hand className="h-3.5 w-3.5" />
        Interrupt
      </button>

      <button
        type="button"
        onClick={onReset}
        disabled={!isConnected}
        title="Reset session memory"
        className="btn-ghost-pill !h-10 !px-4 !text-xs"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Reset
      </button>

      <button
        type="button"
        onClick={onTestBeep}
        title="Test speaker output"
        className="btn-ghost-pill !h-10 !px-4 !text-xs"
      >
        <Volume2 className="h-3.5 w-3.5" />
        Test Audio
      </button>
    </div>
  );
}
