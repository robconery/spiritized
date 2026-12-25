import { env } from "cloudflare:workers";

/** The secrets and bindings from cloudflare.config.ts. Blank strings count as missing. */
type AppEnv = {
  DB: D1Database;
  FILES: R2Bucket;
  APP_NAME?: string;
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ANTHROPIC_API_KEY?: string;
  AI_KEY_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PUBLISHABLE_KEY?: string;
  ADMIN_EMAILS?: string;
  STRIPE_PRICE_FOUNDING_1?: string;
  STRIPE_PRICE_FOUNDING_2?: string;
  STRIPE_PRICE_FOUNDING_3?: string;
  STRIPE_PRICE_FOUNDING_4?: string;
  STRIPE_PRICE_FULL_1?: string;
  STRIPE_PRICE_FULL_2?: string;
  STRIPE_PRICE_FULL_3?: string;
  STRIPE_PRICE_FULL_4?: string;
  // ---- Square and QuickBooks connections ----
  SQUARE_ENV?: string;
  SQUARE_APP_ID?: string;
  SQUARE_APP_SECRET?: string;
  SQUARE_WEBHOOK_SIGNATURE_KEY?: string;
  QBO_ENV?: string;
  QBO_CLIENT_ID?: string;
  QBO_CLIENT_SECRET?: string;
  // ---- end of Square and QuickBooks connections ----
};

export const appEnv = env as unknown as AppEnv;

/** The value of a secret, or undefined when it is missing or blank. */
export function secret(name: Exclude<keyof AppEnv, "DB" | "FILES">): string | undefined {
  const v = appEnv[name]?.trim();
  return v ? v : undefined;
}

export const appName = () => secret("APP_NAME") ?? "Proofline";

/** True only under `bun run dev`. A production build can never turn on dev-only behaviour. */
export const isDev = () => import.meta.env.DEV === true;
