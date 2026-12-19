import { defineConfig } from "vite"

/** Preact via the automatic JSX runtime; no plugin needed. */
export default defineConfig({
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  server: {
    // `npm run dev:site` serves the real worker + local R2 on 8787.
    proxy: { "/api": "http://localhost:8787" },
  },
  build: { target: "es2022", assetsInlineLimit: 0 },
})
