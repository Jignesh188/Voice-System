"use client";

import React from "react";

export function PasswordStrengthBar({ password }: { password: string }) {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const labels = ["Weak", "Fair", "Good", "Strong", "Excellent"];

  if (!password) return null;

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-1 flex-1 transition-colors duration-200"
            style={{
              backgroundColor:
                idx < score
                  ? score >= 3
                    ? "var(--heat)"
                    : "var(--ink)"
                  : "var(--line)",
            }}
          />
        ))}
      </div>
      <p className="label-mono">
        Password strength: <b>{labels[score]}</b>
      </p>
    </div>
  );
}
