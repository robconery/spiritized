import type { Mail } from "../shared/ports";

/** How long someone waits before asking for another code. */
export const RESEND_WAIT_MS = 30_000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A sign-in code was not sent. The message is written for the person at the form. */
export class SignInCodeRefused extends Error {}

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

/** Seconds someone still has to wait before a new code, or 0 when they can ask now. */
export function secondsToWait(lastIssuedAt: Date | null, now: Date): number {
  if (!lastIssuedAt) return 0;
  return Math.max(0, Math.ceil((RESEND_WAIT_MS - (now.getTime() - lastIssuedAt.getTime())) / 1000));
}

export function signInCodeMail(appName: string, to: string, code: string): Mail {
  return {
    to,
    subject: `Your ${appName} sign-in code: ${code}`,
    text: `Your sign-in code is ${code}\n\nIt works for 5 minutes. If you did not ask for it, you can ignore this email.`,
    html: `<p>Your sign-in code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace">${code}</p><p>It works for 5 minutes. If you did not ask for it, you can ignore this email.</p>`,
  };
}
