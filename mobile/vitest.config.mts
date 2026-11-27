import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Pure logic only (no React Native imports). Run from the repo root: npx vitest run --config mobile/vitest.config.mts
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/**/*.test.ts"] },
});
