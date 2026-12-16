import { defineConfig } from "vitest/config";

// Plain Vitest in Node. Core rules and adapters that only use fetch and Web Crypto
// run here with no Workers runtime. Pages are checked by hand in the browser.
export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: { include: ["src/**/*.spec.ts"] },
});
