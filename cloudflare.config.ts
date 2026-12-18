import { bindings, defineConfig, defineWorker } from "cf/config";

// Everything the Worker can reach. Change `name` before your first deploy;
// it becomes the Worker name, and the D1 database and R2 bucket names start with it.
export default defineConfig({
  worker: defineWorker({
    name: "proofline",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-07",
    compatibilityFlags: ["nodejs_compat"],
    // domains: ["app.example.com"],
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
      // Ask (chat with your distillery). Blank: practice mode. See docs/guides/ask.md.
      ANTHROPIC_API_KEY: bindings.secret(),
      STRIPE_SECRET_KEY: bindings.secret(),
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      STRIPE_PRICE_FOUNDING_1: bindings.secret(),
      STRIPE_PRICE_FOUNDING_2: bindings.secret(),
      STRIPE_PRICE_FOUNDING_3: bindings.secret(),
      STRIPE_PRICE_FOUNDING_4: bindings.secret(),
    },
  }),
});
