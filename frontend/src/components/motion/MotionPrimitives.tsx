"use client";

import React, { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useTheme } from "@/components/providers/ThemeProvider";

export function AuraBackground({ subtle = false }: { subtle?: boolean }) {
  void subtle;
  return null;
}

export function SpotlightCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`border border-[var(--line)] bg-[var(--paper)] transition-colors duration-150 hover:bg-[var(--paper-2)] ${className}`}
    >
      {children}
    </div>
  );
}

export function MagneticButton({
  children,
  className = "",
  onClick,
  type = "button",
  disabled = false,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.12 }}
      className={className}
    >
      {children}
    </motion.button>
  );
}

export const AsciiTorusCanvas = React.memo(function AsciiTorusCanvas({
  maxWidth = 420,
}: {
  maxWidth?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const colorsRef = useRef({ ink: "#17171A", heat: "#F0540F" });

  useEffect(() => {
    const s = getComputedStyle(document.documentElement);
    colorsRef.current = {
      ink: s.getPropertyValue("--ink").trim() || "#17171A",
      heat: s.getPropertyValue("--heat").trim() || "#F0540F",
    };
  }, [theme]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const COLS = 44;
    const RAMP = " .:-=+xX#";
    const zb = new Float32Array(COLS * COLS);
    const lb = new Int8Array(COLS * COLS);

    let size = 0;
    let mx = 0;
    let my = 0;
    let tx = 0;
    let ty = 0;
    let visible = true;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = cv.clientWidth || maxWidth;
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawAscii = (t: number) => {
      if (!size) return;
      mx += (tx - mx) * 0.06;
      my += (ty - my) * 0.06;
      const A = t * 0.0006 + 1 + my * 1.3;
      const B = t * 0.0004 + mx * 1.3;
      const sA = Math.sin(A);
      const cA = Math.cos(A);
      const sB = Math.sin(B);
      const cB = Math.cos(B);
      zb.fill(0);
      lb.fill(-1);
      const K2 = 5;
      const K1 = (COLS * K2 * 3) / (8 * 3.1);

      for (let th = 0; th < 6.283; th += 0.09) {
        const ct = Math.cos(th);
        const st = Math.sin(th);
        for (let ph = 0; ph < 6.283; ph += 0.03) {
          const cp = Math.cos(ph);
          const sp = Math.sin(ph);
          const cx = 2 + ct;
          const cy = st;
          const x = cx * (cB * cp + sA * sB * sp) - cy * cA * sB;
          const y = cx * (sB * cp - sA * cB * sp) + cy * cA * cB;
          const ooz = 1 / (K2 + cA * cx * sp + cy * sA);
          const xp = (COLS / 2 + K1 * ooz * x) | 0;
          const yp = (COLS / 2 - K1 * ooz * y) | 0;
          if (xp < 0 || xp >= COLS || yp < 0 || yp >= COLS) continue;
          const L = cp * ct * sB - cA * ct * sp - sA * st + cB * (cA * st - ct * sA * sp);
          const o = xp + yp * COLS;
          if (ooz > zb[o]) {
            zb[o] = ooz;
            lb[o] = L > 0 ? Math.min(8, 1 + ((L * 5.4) | 0)) : 1;
          }
        }
      }

      const cell = size / COLS;
      const { ink, heat } = colorsRef.current;
      ctx.clearRect(0, 0, size, size);
      ctx.font = `500 ${cell * 1.05}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < lb.length; i++) {
        const l = lb[i];
        if (l < 0) continue;
        ctx.fillStyle = l >= 7 ? heat : ink;
        ctx.globalAlpha = l >= 7 ? 1 : 0.22 + l * 0.11;
        ctx.fillText(RAMP[l], ((i % COLS) + 0.5) * cell, (((i / COLS) | 0) + 0.5) * cell);
      }
      ctx.globalAlpha = 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / window.innerWidth));
      ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / window.innerHeight));
    };

    const obs = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
    });
    obs.observe(cv);

    const loop = (t: number) => {
      if (visible && !document.hidden) drawAscii(t);
      rafId = requestAnimationFrame(loop);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    if (reduce) {
      drawAscii(0);
    } else {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, [maxWidth]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: "100%", maxWidth, aspectRatio: "1 / 1" }}
      className="mx-auto block select-none"
      aria-label="Rotating 3D ASCII neural ring"
    />
  );
});
