"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "@/components/providers/ThemeProvider";
import type { AgentState } from "@/lib/types";

interface VoiceOrbCanvasProps {
  agentState: AgentState;
  micAnalyserRef?: React.RefObject<AnalyserNode | null>;
  ttsAnalyserRef?: React.RefObject<AnalyserNode | null>;
  size?: number;
  demoMode?: boolean;
}

export const VoiceOrbCanvas = React.memo(function VoiceOrbCanvas({
  agentState,
  micAnalyserRef,
  ttsAnalyserRef,
  size = 220,
  demoMode = false,
}: VoiceOrbCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<AgentState>(agentState);
  stateRef.current = agentState;

  const { theme } = useTheme();
  const colorsRef = useRef({
    ink: "23, 23, 26",
    heat: "240, 84, 15",
    muted: "102, 102, 107",
  });

  useEffect(() => {
    const isDark = theme === "dark";
    colorsRef.current = {
      ink: isDark ? "247, 245, 241" : "23, 23, 26",
      heat: "240, 84, 15",
      muted: isDark ? "163, 163, 168" : "102, 102, 107",
    };
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const freqBuffer = new Uint8Array(64);
    let rafId = 0;
    let phase = 0;
    let smoothEnergy = 0;
    let paused = document.hidden;

    const onVisibilityChange = () => {
      paused = document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const readAudioEnergy = (currentState: AgentState): number => {
      if (demoMode) {
        return 0.24 + 0.16 * Math.sin(phase * 1.8) + 0.1 * Math.cos(phase * 3.0);
      }
      const analyser =
        currentState === "speaking" ? ttsAnalyserRef?.current : micAnalyserRef?.current;
      if (!analyser) return 0.04;
      analyser.getByteFrequencyData(freqBuffer);
      let sum = 0;
      const bins = Math.min(28, freqBuffer.length);
      for (let i = 0; i < bins; i++) sum += freqBuffer[i];
      return Math.min(1, sum / (bins * 165));
    };

    const draw = () => {
      rafId = requestAnimationFrame(draw);
      if (paused) return;

      const currentState = stateRef.current;
      const { ink, heat, muted } = colorsRef.current;
      const rawEnergy = readAudioEnergy(currentState);
      smoothEnergy += (rawEnergy - smoothEnergy) * 0.18;

      const speed =
        currentState === "thinking"
          ? 0.055
          : currentState === "speaking"
          ? 0.045
          : currentState === "listening"
          ? 0.03
          : 0.014;
      phase += speed;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const baseRadius = size * 0.24;
      const dynamicRadius = baseRadius + smoothEnergy * (size * 0.09);

      const primaryRgb =
        currentState === "speaking" || currentState === "thinking" || currentState === "interrupted"
          ? heat
          : currentState === "listening"
          ? ink
          : muted;

      // Concentric harmonic wireframe rings
      for (let r = 0; r < 3; r++) {
        const ringRadius = dynamicRadius + 12 + r * 13 + Math.sin(phase * 1.3 + r) * 2.5;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${r === 0 ? primaryRgb : ink}, ${
          0.32 - r * 0.08 + smoothEnergy * 0.28
        })`;
        ctx.lineWidth = r === 0 ? 1.5 : 1;
        for (let a = 0; a <= 64; a++) {
          const theta = (a / 64) * Math.PI * 2;
          const wave =
            Math.sin(theta * (3 + r) + phase * (r % 2 === 0 ? 1.5 : -1.2)) *
            (2 + smoothEnergy * 10);
          const x = cx + Math.cos(theta) * (ringRadius + wave);
          const y = cy + Math.sin(theta) * (ringRadius + wave);
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }

      // Minimalist morphing core
      ctx.beginPath();
      const points = 72;
      for (let i = 0; i <= points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const n1 = Math.sin(angle * 3 + phase * 1.8) * (2.5 + smoothEnergy * 11);
        const n2 = Math.cos(angle * 5 - phase * 1.3) * (1.8 + smoothEnergy * 6);
        const radius = dynamicRadius + n1 + n2;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      ctx.fillStyle =
        currentState === "speaking" || currentState === "thinking"
          ? `rgba(${heat}, 0.92)`
          : currentState === "listening"
          ? `rgba(${ink}, 0.92)`
          : `rgba(${muted}, 0.35)`;
      ctx.fill();

      // Inner crosshair dot
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle =
        currentState === "speaking" || currentState === "thinking"
          ? "#17171A"
          : `rgba(${heat}, 1)`;
      ctx.fill();
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [size, demoMode, micAnalyserRef, ttsAnalyserRef]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="select-none"
      aria-label={`Voice assistant state: ${agentState}`}
    />
  );
});
