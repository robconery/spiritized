import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: ["node_modules", "dist", ".next", ".vinext", ".cloudflare", ".wrangler", "migrations/meta", "next-env.d.ts", ".claude"],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ["src/**/*.tsx"],
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Hexagonal-lite, as your editor sees it. `bun run arch` (scripts/arch.mjs) is the full
    // check: layers, command-query separation, port shapes and the D1 read/write split.
    // Core is pure: no I/O, framework, SDK or UI imports.
    files: ["src/core/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["drizzle-orm", "drizzle-orm/*"], message: "core is pure: Drizzle lives in src/adapters/d1." },
            { group: ["cloudflare:*", "cf", "cf/*", "@cloudflare/*"], message: "core is pure: Cloudflare lives in adapters and wiring." },
            { group: ["react", "react/*", "react-dom", "react-dom/*"], message: "core is pure: UI lives in src/app." },
            { group: ["vinext", "vinext/*", "next", "next/*"], message: "core is pure: the framework lives in src/app." },
            { group: ["node:*", "fs", "path", "child_process", "http", "https", "os", "crypto"], message: "core is pure: ask for a port instead." },
            { group: ["better-auth", "better-auth/*", "stripe", "stripe/*", "resend", "resend/*"], message: "core is pure: SDKs live in their adapter, behind a port." },
            { group: ["**/adapters/**", "**/app/**", "**/db/**", "**/wiring"], message: "core depends on nothing outside core." },
          ],
        },
      ],
    },
  },
  {
    // The driving side reaches adapters only through wire().
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/adapters/**", "**/db/**"], message: "call wire() from src/wiring.ts and use what it returns." },
            { group: ["drizzle-orm", "drizzle-orm/*", "stripe", "resend", "cloudflare:*"], message: "that belongs in an adapter, reached through wire()." },
          ],
        },
      ],
    },
  },
);
