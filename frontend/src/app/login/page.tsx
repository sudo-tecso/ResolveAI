"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Network,
  ShieldCheck,
} from "lucide-react";
import { DemoBadge } from "@/components/ui/Badges";
import { useDemo } from "@/features/demo/DemoContext";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const { signInDemo } = useDemo();

  const [email, setEmail] = useState("a.chen@meridianbank.internal");
  const [password, setPassword] = useState("MeridianOps!2026");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotNotice, setShowForgotNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage(
        "Enter a valid corporate email address (e.g., a.chen@meridianbank.internal)."
      );
      return;
    }
    if (!trimmedPassword) {
      setErrorMessage("Enter your password to sign in.");
      return;
    }

    const sb = getSupabaseClient();
    if (isSupabaseConfigured && sb) {
      const { error } = await sb.auth.signInWithPassword({
        email: trimmedEmail,
        password: trimmedPassword,
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      setSuccessMessage("Authenticated via Supabase Auth. Redirecting to Dashboard...");
      router.push("/dashboard");
      return;
    }

    signInDemo(trimmedEmail);
    setSuccessMessage("Demo session authenticated. Redirecting to Operations Dashboard...");
    setTimeout(() => {
      router.push("/dashboard");
    }, 350);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-6 bg-gradient-to-b from-surface via-surface-container-low/50 to-surface-container/60">
      {/* Top Demo Context Bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center shadow-sm">
            <Network className="w-[18px] h-[18px]" />
          </div>
          <span className="font-headline text-title-md text-on-surface tracking-tight">
            ResolveAI
          </span>
        </div>
        <DemoBadge label="Phase 1 UI Prototype" />
      </header>

      {/* Centered Auth Card */}
      <main className="w-full max-w-[420px] mx-auto my-6">
        <section className="bg-surface-container-lowest/95 backdrop-blur-md border border-outline-variant/80 rounded-lg p-8 shadow-[0_2px_6px_rgba(11,28,48,0.04),0_20px_40px_-12px_rgba(11,28,48,0.08)] flex flex-col gap-6">
          <div className="flex flex-col gap-1 text-center">
            <div className="w-12 h-12 rounded-md bg-primary text-on-primary flex items-center justify-center mx-auto mb-2 shadow-sm">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Sign in to ResolveAI
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              IT Incident Intelligence &amp; Resolution Platform
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded bg-error-container text-on-error-container border border-error/20"
            >
              <AlertCircle className="w-[18px] h-[18px] mt-0.5 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-md">Unable to sign in</span>
                <p className="font-body text-body-sm">{errorMessage}</p>
              </div>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3 rounded bg-success-container text-on-success-container border border-success/20"
            >
              <CheckCircle2 className="w-[18px] h-[18px] mt-0.5 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-md">Demo session authenticated</span>
                <p className="font-body text-body-sm">{successMessage}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 w-full">
              <span className="font-label text-label-md text-on-surface">Corporate email</span>
              <div className="relative flex items-center">
                <Mail className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@meridianbank.internal"
                  autoComplete="email"
                  required
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-10 pr-3 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none transition-colors"
                />
              </div>
            </label>

            <div className="flex flex-col gap-1 w-full">
              <div className="flex items-center justify-between">
                <label htmlFor="password-input" className="font-label text-label-md text-on-surface">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotNotice((prev) => !prev)}
                  className="text-label-md font-label text-secondary hover:text-primary-container focus-visible:outline-none focus-visible:underline transition-colors"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <Lock className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 pointer-events-none" />
                <input
                  id="password-input"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-10 pr-10 py-2 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-2.5 text-on-surface-variant hover:text-on-surface p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>

            {showForgotNotice && (
              <div className="p-3 rounded bg-surface-container-low border border-outline-variant/80 text-body-sm text-on-surface-variant">
                Phase 1 Demo: Password recovery is simulated. Use any valid email and non-empty
                password (or the pre-filled demo account) to sign in.
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-10 rounded bg-secondary text-on-secondary shadow-sm hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 active:scale-[0.99] transition-colors"
            >
              <span className="font-label text-label-lg">Sign in to ResolveAI</span>
              <ArrowRight className="w-[18px] h-[18px]" />
            </button>
          </form>

          <div className="pt-3 border-t border-outline-variant/60 flex items-center justify-between gap-2 text-body-sm text-on-surface-variant">
            <span>Simulated SSO • No live backend</span>
            <button
              type="button"
              onClick={() => {
                setSuccessMessage(null);
                setErrorMessage(
                  "Invalid corporate credentials. Verify your Meridian Bank SSO email and try again."
                );
              }}
              className="font-label text-label-md text-on-surface-variant hover:text-on-surface underline"
            >
              Preview error state
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-body-sm text-on-surface-variant">
        <span>Meridian Bank Enterprise IT Operations • Phase 1 Demonstration</span>
        <span className="font-mono text-mono-md">v1.0-demo</span>
      </footer>
    </div>
  );
}
