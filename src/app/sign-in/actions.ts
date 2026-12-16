"use server";

import { SignInCodeRefused } from "@/core/auth/model";
import { wire } from "@/wiring";

export type CodeResult = { ok: true; email: string } | { ok: false; error: string };

/**
 * Makes a sign-in code and emails it. Says "sent" only when the email provider
 * accepted the message; any failure comes back as an error for the form to show.
 */
export async function sendSignInCode(email: string): Promise<CodeResult> {
  const app = wire();
  try {
    return { ok: true, email: await app.requestSignInCode.execute({ email: String(email ?? "") }) };
  } catch (err) {
    if (err instanceof SignInCodeRefused) return { ok: false, error: err.message };
    app.log.error("[sign-in] sending a code failed", { error: String(err) });
    return { ok: false, error: "Something went wrong on our side. Try again in a minute." };
  }
}
