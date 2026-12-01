"use client";

import React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useTheme } from "@/components/providers/ThemeProvider";

const AsciiTorusCanvas = dynamic(
  () => import("@/components/motion/MotionPrimitives").then((m) => m.AsciiTorusCanvas),
  { ssr: false }
);

export function AuthSplitLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--paper)] text-[var(--ink)]">
      {/* Top 48px Architectural Nav */}
      <header className="flex h-12 w-full items-stretch border-b border-[var(--line)] bg-[var(--paper)]">
        <Link
          href="/"
          className="flex items-center border-r border-[var(--line)] px-5 text-[15px] font-extrabold tracking-tight"
          style={{ fontStretch: "125%" }}
        >
          AV
        </Link>
        <div className="label-mono flex items-center border-r border-[var(--line)] px-4">
          Workspace Auth
        </div>
        <div className="flex-1" />
        <button
          type="button"
          onClick={toggleTheme}
          className="label-mono flex items-center border-l border-[var(--line)] px-4 transition-colors hover:text-[var(--ink)]"
        >
          {theme === "dark" ? "Light" : "Dark"}
        </button>
        <Link
          href="/"
          className="label-mono flex items-center border-l border-[var(--line)] px-5 transition-colors hover:text-[var(--ink)]"
        >
          Home
        </Link>
      </header>

      {/* Full-Screen 50/50 Split */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-2">
        {/* Left Visual & System Spec Panel */}
        <aside className="hidden flex-col justify-between border-r border-[var(--line)] bg-[var(--paper-2)] p-12 lg:flex xl:p-16">
          <div className="flex items-center justify-between">
            <span className="num-badge o">01</span>
            <span className="label-mono">Whisper base.en · Groq · Kokoro-82M</span>
          </div>

          <div className="my-auto py-8">
            <AsciiTorusCanvas maxWidth={340} />
            <h2 className="wide mt-6 text-3xl">
              Real-time voice, <span className="hot">persisted</span> per organization.
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
              Argon2id authentication, HttpOnly refresh token rotation, short-lived WebSocket
              tickets, and MongoDB call history.
            </p>
          </div>

          <div className="grid grid-cols-3 border border-[var(--line)] bg-[var(--paper)]">
            {[
              { label: "STT", value: "base.en" },
              { label: "LLM", value: "LangChain" },
              { label: "TTS", value: "24kHz PCM" },
            ].map((item, idx) => (
              <div
                key={item.label}
                className={`p-3.5 ${idx < 2 ? "border-r border-[var(--line)]" : ""}`}
              >
                <div className="label-mono">{item.label}</div>
                <div className="mt-1 font-mono text-xs font-semibold">{item.value}</div>
              </div>
            ))}
          </div>
        </aside>

        {/* Right Full-Height Form Area */}
        <main className="flex flex-col justify-center px-6 py-12 sm:px-14 lg:px-20">
          <div className="w-full max-w-lg">
            <span className="label-mono">
              [ <b>AUTH</b> ] · Account access
            </span>
            <h1 className="wide mt-3 text-4xl sm:text-5xl">{title}</h1>
            <p className="mt-2.5 text-sm text-[var(--muted)]">{subtitle}</p>

            <div className="mt-8 border border-[var(--line)] bg-[var(--paper)] p-6 sm:p-8">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
