"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useTheme } from "@/components/providers/ThemeProvider";

const NAV_ITEMS = [
  { href: "/studio", label: "01 Studio" },
  { href: "/history", label: "02 History" },
  { href: "/settings", label: "03 Settings" },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[var(--paper)] text-[var(--ink)]">
        <div className="border border-[var(--line)] bg-[var(--paper-2)] px-6 py-4">
          <span className="label-mono">Loading workspace...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-[var(--paper)] text-[var(--ink)]">
      {/* 48px Full-Width Architectural Cell Nav */}
      <header className="sticky top-0 z-40 flex h-12 w-full items-stretch overflow-x-auto border-b border-[var(--line)] bg-[var(--paper)]">
        <Link
          href="/studio"
          className="flex shrink-0 items-center border-r border-[var(--line)] px-5 text-[15px] font-extrabold tracking-tight"
          style={{ fontStretch: "125%" }}
        >
          AV
        </Link>

        <nav className="flex shrink-0 items-stretch">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`label-mono flex items-center border-r border-[var(--line)] px-4 whitespace-nowrap transition-colors ${
                  active ? "text-[var(--ink)]" : "hover:text-[var(--ink)]"
                }`}
              >
                <span
                  className={
                    active ? "bg-[var(--ink)] px-1.5 py-0.5 text-[var(--paper)]" : ""
                  }
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="flex-1" />

        <div className="label-mono hidden shrink-0 items-center gap-2 border-l border-[var(--line)] px-4 md:flex">
          <span className="text-[var(--ink)]">{user.organization.name}</span>
          <span>·</span>
          <span>{user.full_name}</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="label-mono shrink-0 border-l border-[var(--line)] px-4 transition-colors hover:text-[var(--ink)]"
          aria-pressed={theme === "dark"}
        >
          {theme === "dark" ? "Light" : "Dark"}
        </button>

        <button
          type="button"
          onClick={async () => {
            await logout();
            router.replace("/login");
          }}
          className="label-mono shrink-0 border-l border-[var(--line)] px-4 transition-colors hover:bg-[var(--heat)] hover:text-[var(--on-heat)]"
        >
          Sign Out
        </button>
      </header>

      <main className="flex-1 w-full">{children}</main>
    </div>
  );
}
