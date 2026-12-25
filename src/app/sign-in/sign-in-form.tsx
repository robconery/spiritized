"use client";

import { useEffect, useState, useTransition } from "react";
import { authClient } from "../lib/auth-client";
import { forgetPages } from "../lib/device/pages";
import { sendSignInCode } from "./actions";

type Step = { name: "email" } | { name: "code"; email: string };

export function SignInForm({ providers, next = "/app" }: { providers: { google: boolean }; next?: string }) {
  const [step, setStep] = useState<Step>({ name: "email" });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Nobody is signed in here, so no one's floor page stays on this phone.
  useEffect(() => void forgetPages().catch(() => {}), []);

  const requestCode = (address: string) =>
    start(async () => {
      setError(null);
      setNotice(null);
      const result = await sendSignInCode(address);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setStep({ name: "code", email: result.email });
      setCode("");
      setNotice(`Code sent to ${result.email}.`);
    });

  const verify = (email: string, otp = code) =>
    start(async () => {
      setError(null);
      const { error } = await authClient.signIn.emailOtp({ email, otp: otp.trim() });
      if (error) {
        setError(error.message ?? "That code didn't work. Check it, or ask for a new one.");
        return;
      }
      window.location.assign(next);
    });

  const social = (provider: "google") =>
    start(async () => {
      setError(null);
      const { error } = await authClient.signIn.social({ provider, callbackURL: next, errorCallbackURL: `/sign-in?next=${encodeURIComponent(next)}` });
      if (error) setError(error.message ?? "That sign-in didn't work.");
    });

  const anySocial = providers.google;

  return (
    <div className="mt-6 space-y-5">
      {step.name === "email" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            requestCode(email);
          }}
          className="space-y-3"
        >
          <label className="block text-sm font-medium" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="field"
          />
          <button type="submit" disabled={pending} className="btn-primary w-full">
            {pending ? "Sending…" : "Email me a code"}
          </button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            verify(step.email);
          }}
          className="space-y-3"
        >
          <label className="block text-sm font-medium" htmlFor="code">
            6-digit code
          </label>
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(digits);
              // Six digits typed or pasted: sign in without a second tap.
              if (digits.length === 6 && !pending) verify(step.email, digits);
            }}
            placeholder="123456"
            className="field num min-h-14 text-center text-2xl font-semibold tracking-[0.45em]"
          />
          <button type="submit" disabled={pending || code.length !== 6} className="btn-primary w-full">
            {pending ? "Checking…" : "Sign in"}
          </button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-ink-2 hover:text-ink" onClick={() => setStep({ name: "email" })}>
              Use another email
            </button>
            <button type="button" disabled={pending} className="text-accent hover:text-accent-2" onClick={() => requestCode(step.email)}>
              Send a new code
            </button>
          </div>
        </form>
      )}

      <div aria-live="polite">
        {notice && !error && <p className="rounded-lg bg-good/5 px-3 py-2 text-sm text-good">{notice}</p>}
        {error && (
          <p role="alert" className="rounded-lg bg-bad/5 px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
      </div>

      {anySocial && step.name === "email" && (
        <>
          <div className="flex items-center gap-3 text-xs text-ink-3">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
          <div className="space-y-2">
            {providers.google && (
              <button type="button" disabled={pending} onClick={() => social("google")} className="btn-secondary w-full">
                Continue with Google
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
