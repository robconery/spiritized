import type { Mailer } from "../../core/shared/ports";
import { appName, isDev, secret } from "../env";
import { ConsoleMailer, ResendMailer } from "./resend-mailer";

/** Resend when RESEND_API_KEY is set, otherwise the console (dev only). */
export function mailer(): Mailer {
  const key = secret("RESEND_API_KEY");
  if (!key) return new ConsoleMailer(isDev());
  return new ResendMailer(key, secret("MAIL_FROM") ?? `${appName()} <onboarding@resend.dev>`);
}
