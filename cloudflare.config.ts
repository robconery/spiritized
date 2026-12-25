import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

// Everything the Worker can reach. Change `name` before your first deploy;
// it becomes the Worker name, and the D1 database and R2 bucket names start with it.
export default defineConfig({
  worker: defineWorker({
    name: "proofline",
    // vinext's own handler plus the timer that catches up with Square and QuickBooks.
    entrypoint: "./src/app/worker.ts",
    triggers: [triggers.scheduled({ schedule: "*/5 * * * *" })],
    compatibilityDate: "2026-12-07",
    compatibilityFlags: ["nodejs_compat"],
    domains: ["proofline.tools"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ name: "proofline" }),
      // File storage: uploads and anything you serve from /files. See docs/guides/storage.md.
      FILES: bindings.r2({ name: "proofline-files" }),
      APP_NAME: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
      MAIL_FROM: bindings.secret(),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      // Ask: the app-wide Claude key, used when a company has not connected its own. Blank: practice mode. See docs/guides/ask.md.
      ANTHROPIC_API_KEY: bindings.secret(),
      // Seals each company's own Claude or ChatGPT key. Falls back to BETTER_AUTH_SECRET.
      AI_KEY_SECRET: bindings.secret(),
      STRIPE_SECRET_KEY: bindings.secret(),
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      // For the embedded checkout in the browser (D-038). Not secret, but set per environment.
      STRIPE_PUBLISHABLE_KEY: bindings.secret(),
      // Comma-separated: companies these people set up never pay (D-038).
      ADMIN_EMAILS: bindings.secret(),
      STRIPE_PRICE_FOUNDING_1: bindings.secret(),
      STRIPE_PRICE_FOUNDING_2: bindings.secret(),
      STRIPE_PRICE_FOUNDING_3: bindings.secret(),
      STRIPE_PRICE_FOUNDING_4: bindings.secret(),
      // The same four sizes at the full price, for everyone after the ten founding places (D-041).
      STRIPE_PRICE_FULL_1: bindings.secret(),
      STRIPE_PRICE_FULL_2: bindings.secret(),
      STRIPE_PRICE_FULL_3: bindings.secret(),
      STRIPE_PRICE_FULL_4: bindings.secret(),
      // ---- Square and QuickBooks connections. All seven must exist before a deploy; blank keeps that connection off. ----
      // See docs/guides/square.md and docs/guides/quickbooks.md. *_ENV is sandbox or production.
      SQUARE_ENV: bindings.secret(),
      SQUARE_APP_ID: bindings.secret(),
      SQUARE_APP_SECRET: bindings.secret(),
      SQUARE_WEBHOOK_SIGNATURE_KEY: bindings.secret(),
      QBO_ENV: bindings.secret(),
      QBO_CLIENT_ID: bindings.secret(),
      QBO_CLIENT_SECRET: bindings.secret(),
      // ---- end of Square and QuickBooks connections ----
    },
  }),
});
