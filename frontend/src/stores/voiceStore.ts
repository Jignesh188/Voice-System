import { create } from "zustand";
import type { AgentState, SessionOut, TranscriptEntry, TurnMetrics } from "@/lib/types";

interface VoiceStoreState {
  agentState: AgentState;
  isConnected: boolean;
  isMuted: boolean;
  activeSessionId: string | null;
  activeSessionTitle: string;
  sessions: SessionOut[];
  transcript: TranscriptEntry[];
  metrics: TurnMetrics | null;
  rxChunks: number;
  droppedFrames: number;
  statusMessage: string;

  setAgentState: (state: AgentState) => void;
  setConnected: (connected: boolean) => void;
  setMuted: (muted: boolean) => void;
  setStatusMessage: (msg: string) => void;
  setActiveSession: (id: string | null, title?: string) => void;
  setSessions: (sessions: SessionOut[]) => void;
  setTranscript: (entries: TranscriptEntry[]) => void;
  appendTranscript: (entry: TranscriptEntry) => void;
  setMetrics: (metrics: TurnMetrics | null) => void;
  incrementRxChunks: () => void;
  incrementDroppedFrames: () => void;
  clearRuntimeStats: () => void;
}

export const useVoiceStore = create<VoiceStoreState>((set) => ({
  agentState: "idle",
  isConnected: false,
  isMuted: false,
  activeSessionId: null,
  activeSessionTitle: "New Voice Session",
  sessions: [],
  transcript: [],
  metrics: null,
  rxChunks: 0,
  droppedFrames: 0,
  statusMessage: "Ready to connect",

  setAgentState: (agentState) => set({ agentState }),
  setConnected: (isConnected) => set({ isConnected }),
  setMuted: (isMuted) => set({ isMuted }),
  setStatusMessage: (statusMessage) => set({ statusMessage }),
  setActiveSession: (activeSessionId, title) =>
    set((s) => ({
      activeSessionId,
      activeSessionTitle: title ?? s.activeSessionTitle,
    })),
  setSessions: (sessions) => set({ sessions }),
  setTranscript: (transcript) => set({ transcript }),
  appendTranscript: (entry) =>
    set((s) => {
      // Coalesce consecutive assistant sentence chunks from the same turn for clean bubble reading
      const last = s.transcript[s.transcript.length - 1];
      if (
        entry.role === "assistant" &&
        last &&
        last.role === "assistant" &&
        last.turnId === entry.turnId
      ) {
        const updated = [...s.transcript];
        updated[updated.length - 1] = {
          ...last,
          content: `${last.content} ${entry.content}`.trim(),
        };
        return { transcript: updated };
      }
      return { transcript: [...s.transcript, entry] };
    }),
  setMetrics: (metrics) => set({ metrics }),
  incrementRxChunks: () => set((s) => ({ rxChunks: s.rxChunks + 1 })),
  incrementDroppedFrames: () => set((s) => ({ droppedFrames: s.droppedFrames + 1 })),
  clearRuntimeStats: () => set({ rxChunks: 0, droppedFrames: 0, metrics: null }),
}));
