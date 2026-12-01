"use client";

import React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowUpRight } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useTheme } from "@/components/providers/ThemeProvider";

const AsciiTorusCanvas = dynamic(
  () => import("@/components/motion/MotionPrimitives").then((m) => m.AsciiTorusCanvas),
  { ssr: false }
);

const PIPELINE_CELLS = [
  {
    num: "01",
    hot: true,
    title: "WebRTC VAD + Pre-Roll",
    tag: "20ms PCM16",
    desc: "AudioWorklet streams 16 kHz mono frames over binary WebSocket packets with sequence gap recovery and instant barge-in.",
  },
  {
    num: "02",
    hot: false,
    title: "Faster-Whisper base.en",
    tag: "Local CPU INT8",
    desc: "Single-model offline speech recognition tuned with multi-threaded CPU inference and hallucination filtering.",
  },
  {
    num: "03",
    hot: true,
    title: "LangChain + Groq LPU",
    tag: "~280ms TTFT",
    desc: "Streams ChatGroq tokens directly into a first-clause splitter so speech synthesis starts before the full reply finishes.",
  },
  {
    num: "04",
    hot: false,
    title: "Kokoro-82M Neural TTS",
    tag: "24kHz PCM",
    desc: "Inference-mode PyTorch synthesis delivers natural 24 kHz audio chunks directly into the browser WebAudio scheduler.",
  },
  {
    num: "05",
    hot: false,
    title: "MongoDB Call Memory",
    tag: "Beanie ODM",
    desc: "Persists organizations, sessions, turn transcripts, rolling summaries, and per-stage latency telemetry.",
  },
  {
    num: "06",
    hot: true,
    title: "Org-Scoped Auth",
    tag: "Argon2 + JWT",
    desc: "HttpOnly refresh token rotation with reuse detection, short-lived WebSocket tickets, and workspace isolation.",
  },
];

const MARQUEE_ITEMS = [
  "FASTER-WHISPER BASE.EN",
  "LANGCHAIN GROQ",
  "KOKORO-82M TTS",
  "WEBSOCKET DUPLEX",
  "WEBRTC VAD",
  "MONGODB BEANIE",
  "ARGON2ID + JWT",
  "NEXT.JS 15",
];

export default function LandingPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen w-full bg-[var(--paper)] text-[var(--ink)]">
      {/* Top 48px Architectural Nav */}
      <header className="sticky top-0 z-30 flex h-12 w-full items-stretch border-b border-[var(--line)] bg-[var(--paper)]">
        <Link
          href="/"
          className="flex items-center border-r border-[var(--line)] px-5 text-[15px] font-extrabold tracking-tight"
          style={{ fontStretch: "125%" }}
        >
          AV
        </Link>

        <nav className="hidden items-stretch sm:flex">
          <a
            href="#pipeline"
            className="label-mono flex items-center border-r border-[var(--line)] px-4 transition-colors hover:text-[var(--ink)]"
          >
            01 Pipeline
          </a>
          <a
            href="#architecture"
            className="label-mono flex items-center border-r border-[var(--line)] px-4 transition-colors hover:text-[var(--ink)]"
          >
            02 Architecture
          </a>
        </nav>

        <div className="flex-1" />

        <button
          type="button"
          onClick={toggleTheme}
          className="label-mono flex items-center border-l border-[var(--line)] px-4 transition-colors hover:text-[var(--ink)]"
          aria-pressed={theme === "dark"}
        >
          {theme === "dark" ? "Light" : "Dark"}
        </button>

        {user ? (
          <Link
            href="/studio"
            className="label-mono flex items-center border-l border-[var(--line)] bg-[var(--ink)] px-5 !text-[var(--paper)] transition-opacity hover:opacity-90"
          >
            Open Studio
          </Link>
        ) : (
          <>
            <Link
              href="/login"
              className="label-mono flex items-center border-l border-[var(--line)] px-4 transition-colors hover:text-[var(--ink)]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="label-mono flex items-center border-l border-[var(--line)] bg-[var(--ink)] px-5 !text-[var(--paper)] transition-opacity hover:opacity-90"
            >
              Get Started
            </Link>
          </>
        )}
      </header>

      {/* Full-Screen Hero */}
      <section className="relative grid min-h-[calc(100vh-48px)] w-full grid-cols-1 items-center gap-8 px-6 py-14 sm:px-12 lg:grid-cols-12 lg:px-16">
        <span className="label-mono pointer-events-none absolute top-4 left-6 opacity-70">
          [ WHISPER BASE.EN ]
        </span>
        <span className="label-mono pointer-events-none absolute top-4 right-6 opacity-70">
          [ LANGCHAIN GROQ ]
        </span>
        <span className="label-mono pointer-events-none absolute bottom-4 left-6 opacity-70">
          [ KOKORO-82M ]
        </span>
        <span className="label-mono pointer-events-none absolute bottom-4 right-6 opacity-70">
          [ FULL-DUPLEX WS ]
        </span>

        <div className="lg:col-span-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--paper)] px-3.5 py-1.5 text-xs font-medium">
            Real-time neural voice studio, v2
            <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--ink)] text-[var(--paper)]">
              <ArrowUpRight className="h-2.5 w-2.5" />
            </span>
          </span>

          <h1 className="wide mt-6 text-[clamp(40px,6.2vw,76px)]">
            Speak naturally, <span className="hot">streamed</span> in real time.
          </h1>

          <p className="lead-copy mt-5 max-w-2xl text-[clamp(17px,2vw,21px)]">
            <strong>Whisper base.en, LangChain Groq, and Kokoro-82M, unified.</strong> Stream 20ms
            audio frames over WebSockets with instant barge-in and MongoDB organization memory.
          </p>

          <div className="mt-6 mb-8 flex flex-wrap gap-2.5">
            <span
              className="sticker sticker-anim"
              style={{ ["--r" as string]: "-3deg" } as React.CSSProperties}
            >
              20ms AudioWorklet
            </span>
            <span
              className="sticker o sticker-anim"
              style={
                { ["--r" as string]: "2deg", animationDelay: "90ms" } as React.CSSProperties
              }
            >
              24kHz Kokoro PCM
            </span>
            <span
              className="sticker sticker-anim"
              style={
                { ["--r" as string]: "-1.5deg", animationDelay: "180ms" } as React.CSSProperties
              }
            >
              Org-scoped MongoDB
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href={user ? "/studio" : "/register"} className="btn-pill">
              {user ? "Launch Voice Studio" : "Create Organization"}
              <span className="dot" aria-hidden="true">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
            <Link href={user ? "/history" : "/login"} className="btn-ghost-pill">
              {user ? "View Call History" : "Sign In"}
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          <AsciiTorusCanvas maxWidth={440} />
        </div>
      </section>

      <div className="rule" />

      {/* Marquee Strip */}
      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={`${item}-${idx}`} className="marquee-item">
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* 01 Pipeline Grid */}
      <section id="pipeline" className="w-full">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-3.5 sm:px-12 lg:px-16">
          <span className="label-mono">
            [ <b>01</b> / 02 ] · Voice pipeline architecture
          </span>
          <span className="label-mono hidden sm:inline">Single Whisper + Kokoro + Groq</span>
        </div>

        <div className="px-6 py-10 sm:px-12 lg:px-16">
          <h2 className="wide text-[clamp(28px,4vw,48px)]">
            Every stage runs <span className="hot">concurrently</span>.
          </h2>
          <p className="lead-copy mt-3 max-w-2xl text-base sm:text-lg">
            <strong>Square structure, zero bloat.</strong> No redundant backup models—only one
            tuned Faster-Whisper base.en model, LangChain Groq streaming, and Kokoro-82M synthesis.
          </p>
        </div>

        <div className="grid grid-cols-1 border-t border-[var(--line)] md:grid-cols-2 lg:grid-cols-3">
          {PIPELINE_CELLS.map((cell) => (
            <article
              key={cell.num}
              className="border-r border-b border-[var(--line)] p-7 transition-colors hover:bg-[var(--paper-2)] sm:p-9"
            >
              <div className="flex items-center justify-between">
                <span className={`num-badge ${cell.hot ? "o" : ""}`}>{cell.num}</span>
                <span className="chip-square">{cell.tag}</span>
              </div>
              <h3 className="wide mt-5 text-xl">{cell.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">{cell.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 02 Architecture */}
      <section id="architecture" className="w-full">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-3.5 sm:px-12 lg:px-16">
          <span className="label-mono">
            [ <b>02</b> / 02 ] · Persistence & security
          </span>
          <span className="label-mono hidden sm:inline">FastAPI · Motor · Beanie</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2">
          <div className="border-b border-[var(--line)] p-8 sm:p-12 lg:border-r lg:p-16">
            <span className="num-badge o">DB</span>
            <h3 className="wide mt-4 text-3xl">Six schema-first MongoDB collections.</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              Organizations, Users, RefreshTokens (TTL-indexed), VoiceSessions, Messages, and
              TurnMetrics store every workspace call, rolling summary, and latency telemetry point.
            </p>
          </div>
          <div className="border-b border-[var(--line)] p-8 sm:p-12 lg:p-16">
            <span className="num-badge">WS</span>
            <h3 className="wide mt-4 text-3xl">Heartbeat-guarded duplex WebSockets.</h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              20s client pings, 65s server idle watchdog, 4-byte sequence recovery, turn-ID audio
              tagging, and instant client playback interruption on barge-in.
            </p>
          </div>
        </div>
      </section>

      {/* Heat Footer */}
      <footer className="w-full overflow-hidden bg-[var(--heat)] px-6 pt-10 text-[var(--on-heat)] sm:px-12 lg:px-16">
        <div
          className="flex items-center justify-between border-b pb-3.5"
          style={{ borderColor: "rgb(23 23 26 / 0.25)" }}
        >
          <span className="label-mono !text-[var(--on-heat)]">
            AetherVoice AI · Full-Stack Voice Studio
          </span>
          <span className="label-mono hidden !text-[var(--on-heat)] sm:inline">
            FastAPI · MongoDB · Next.js
          </span>
        </div>
        <p className="wide mt-6 max-w-lg text-[clamp(22px,3.2vw,34px)]">
          Ready to talk in real time.
        </p>
        <p
          className="cond mt-6 select-none"
          style={{ fontSize: "clamp(58px, 16vw, 210px)", lineHeight: 0.74, transform: "translateY(0.06em)" }}
          aria-hidden="true"
        >
          AetherVoice
        </p>
      </footer>
    </div>
  );
}
