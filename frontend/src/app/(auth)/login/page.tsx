"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight, Loader2, Lock, Mail } from "lucide-react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { useAuth } from "@/components/providers/AuthProvider";
import { ApiError } from "@/lib/api";
import { loginSchema, type LoginInput } from "@/lib/validators";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      const nextParam =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const destination =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? nextParam
          : "/studio";
      router.replace(destination);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Failed to sign in.");
    }
  };

  return (
    <AuthSplitLayout
      title="Welcome back."
      subtitle="Sign in to resume your organization voice sessions and telemetry."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div className="border border-[var(--heat)] bg-[var(--paper-2)] px-4 py-3 text-xs font-medium text-[var(--heat-deep)]">
            {serverError}
          </div>
        )}

        <div>
          <label className="label-mono mb-1.5 block">Email</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="email"
              placeholder="you@company.com"
              {...register("email")}
              className="w-full border border-[var(--line)] bg-[var(--paper-2)] py-2.5 pr-4 pl-10 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--heat-deep)] focus:outline-none"
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-[var(--heat-deep)]">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label className="label-mono mb-1.5 block">Password</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="password"
              placeholder="••••••••"
              {...register("password")}
              className="w-full border border-[var(--line)] bg-[var(--paper-2)] py-2.5 pr-4 pl-10 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--heat-deep)] focus:outline-none"
            />
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-[var(--heat-deep)]">{errors.password.message}</p>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className="btn-pill mt-2 w-full justify-between">
          <span>{isSubmitting ? "Signing In..." : "Sign In to Studio"}</span>
          <span className="dot" aria-hidden="true">
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUpRight className="h-4 w-4" />
            )}
          </span>
        </button>

        <p className="pt-2 text-center text-xs text-[var(--muted)]">
          New to AetherVoice?{" "}
          <Link href="/register" className="font-medium text-[var(--heat-deep)] underline">
            Create an organization account
          </Link>
        </p>
      </form>
    </AuthSplitLayout>
  );
}
