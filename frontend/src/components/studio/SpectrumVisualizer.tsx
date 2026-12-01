"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "@/components/providers/ThemeProvider";
import type { AgentState } from "@/lib/types";

interface SpectrumVisualizerProps {
  agentState: AgentState;
  micAnalyserRef: React.RefObject<AnalyserNode | null>;
  ttsAnalyserRef: React.RefObject<AnalyserNode | null>;
}

export const SpectrumVisualizer = React.memo(function SpectrumVisualizer({
  agentState,
  micAnalyserRef,
  ttsAnalyserRef,
}: SpectrumVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(agentState);
  stateRef.current = agentState;

  const { theme } = useTheme();
  const inkRef = useRef("#17171A");
  const mutedRef = useRef("#E2DFD8");

  useEffect(() => {
    const s = getComputedStyle(document.documentElement);
    inkRef.current = s.getPropertyValue("--ink").trim() || "#17171A";
    mutedRef.current = s.getPropertyValue("--line").trim() || "#E2DFD8";
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = 340;
    const height = 42;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bars = 32;
    const freqData = new Uint8Array(64);
    const smoothed = new Float32Array(bars);
    let rafId = 0;
    let tick = 0;
    let paused = document.hidden;

    const onVisibility = () => {
      paused = document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);

    const render = () => {
      rafId = requestAnimationFrame(render);
      if (paused) return;
      tick += 0.08;

      const cur = stateRef.current;
      const analyser = cur === "speaking" ? ttsAnalyserRef.current : micAnalyserRef.current;
      if (analyser) analyser.getByteFrequencyData(freqData);

      ctx.clearRect(0, 0, width, height);
      const barWidth = 5;
      const gap = (width - bars * barWidth) / (bars - 1);

      for (let i = 0; i < bars; i++) {
        let target = 0.08;
        if (analyser && (cur === "listening" || cur === "speaking")) {
          const bin = Math.floor((i / bars) * 32);
          target = Math.max(0.08, freqData[bin] / 255);
        } else if (cur === "thinking") {
          target = 0.18 + 0.25 * Math.abs(Math.sin(tick * 1.6 + i * 0.32));
        } else {
          target = 0.08 + 0.04 * Math.sin(tick + i * 0.4);
        }

        smoothed[i] += (target - smoothed[i]) * 0.24;
        const barHeight = Math.max(3, smoothed[i] * (height - 6));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        ctx.fillStyle =
          cur === "speaking" || cur === "thinking"
            ? "#F0540F"
            : cur === "listening"
            ? inkRef.current
            : mutedRef.current;
        ctx.fillRect(x, y, barWidth, barHeight);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [micAnalyserRef, ttsAnalyserRef]);

  return <canvas ref={canvasRef} style={{ width: 340, height: 42 }} className="mx-auto block" />;
});
