"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight, Building2, Loader2, Lock, Mail, User } from "lucide-react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { PasswordStrengthBar } from "@/components/auth/PasswordStrengthBar";
import { useAuth } from "@/components/providers/AuthProvider";
import { ApiError } from "@/lib/api";
import { registerSchema, type RegisterInput } from "@/lib/validators";

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerAccount } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: "",
      organization_name: "",
      email: "",
      password: "",
    },
  });

  const passwordVal = watch("password", "");

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    try {
      await registerAccount({
        full_name: values.full_name,
        email: values.email,
        password: values.password,
        organization_name: values.organization_name || undefined,
      });
      router.replace("/studio");
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Unable to create account. Please try again."
      );
    }
  };

  return (
    <AuthSplitLayout
      title="Create workspace."
      subtitle="Set up your organization account and launch your real-time voice studio."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div className="border border-[var(--heat)] bg-[var(--paper-2)] px-4 py-3 text-xs font-medium text-[var(--heat-deep)]">
            {serverError}
          </div>
        )}

        <div>
          <label className="label-mono mb-1.5 block">Full name</label>
          <div className="relative">
            <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              placeholder="Jignesh Prajapati"
              {...register("full_name")}
              className="w-full border border-[var(--line)] bg-[var(--paper-2)] py-2.5 pr-4 pl-10 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--heat-deep)] focus:outline-none"
            />
          </div>
          {errors.full_name && (
            <p className="mt-1 text-xs text-[var(--heat-deep)]">{errors.full_name.message}</p>
          )}
        </div>

        <div>
          <label className="label-mono mb-1.5 block">
            Organization <span className="opacity-60">(optional)</span>
          </label>
          <div className="relative">
            <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              placeholder="Acme Voice Labs"
              {...register("organization_name")}
              className="w-full border border-[var(--line)] bg-[var(--paper-2)] py-2.5 pr-4 pl-10 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--heat-deep)] focus:outline-none"
            />
          </div>
          {errors.organization_name && (
            <p className="mt-1 text-xs text-[var(--heat-deep)]">
              {errors.organization_name.message}
            </p>
          )}
        </div>

        <div>
          <label className="label-mono mb-1.5 block">Work email</label>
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
          <PasswordStrengthBar password={passwordVal} />
          {errors.password && (
            <p className="mt-1 text-xs text-[var(--heat-deep)]">{errors.password.message}</p>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className="btn-pill mt-2 w-full justify-between">
          <span>{isSubmitting ? "Creating Workspace..." : "Create Account & Enter Studio"}</span>
          <span className="dot" aria-hidden="true">
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUpRight className="h-4 w-4" />
            )}
          </span>
        </button>

        <p className="pt-2 text-center text-xs text-[var(--muted)]">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-[var(--heat-deep)] underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthSplitLayout>
  );
}
