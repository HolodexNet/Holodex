import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { visualizer } from "rollup-plugin-visualizer"
import { defineConfig, loadEnv } from "vite"
import { VitePWA } from "vite-plugin-pwa"
import wasm from "vite-plugin-wasm"

import { keypurge } from "./scripts/vite-keypurge.ts"
import { messages } from "./scripts/vite-messages.ts"
import { embedUpdateMessage } from "./scripts/vite-update-message.ts"
import { updateMessage } from "./src/update-message.ts"

const ICONS = /[\\/]src[\\/]components[\\/]icons[\\/]/
const LATIN_FONT = "assets/inter-latin-wght-normal-*.woff2"

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // .env is read without a prefix filter: these values only configure the dev
  // proxy and are never exposed to client code.
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env }
  const API_BASE_URL = env.API_BASE_URL ?? "https://staging.holodex.net"
  const REWRITE_API_ROUTES = !!env.REWRITE_API_ROUTES

  const proxyTarget = {
    target: API_BASE_URL,
    changeOrigin: true,
    secure: false,
  }

  return {
    experimental: {
      bundledDev: true,
    },
    define: {
      // Older pages know which message it has.
      __OWN_UPDATE_MESSAGE__: JSON.stringify(updateMessage.en),
    },
    plugins: [
      messages(),
      keypurge(),
      // Only the dev-only icons page loads wasm (@ternlight/mini).
      wasm(),
      react({
        compiler: true,
        // Static SVGs gain nothing from memoization and grow by a third.
        exclude: [/\/node_modules\//, ICONS],
      }),
      tailwindcss(),
      VitePWA({
        // Must stay sw.js: it takes over from the previous UI's worker, and
        // both the deploy's cache purge and mini/ know it by that name.
        filename: "sw.js",
        // Registered by src/lib/service-worker.ts, which never forces a reload.
        injectRegister: false,
        manifest: {
          id: "/",
          name: "Holodex",
          short_name: "Holodex",
          description:
            "Watch VTuber streams, clips and music, several at once in MultiView.",
          start_url: "/",
          scope: "/",
          display: "standalone",
          theme_color: "#090f14",
          background_color: "#090f14",
          icons: [
            {
              src: "/img/icons/android-chrome-192x192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "/img/icons/android-chrome-512x512.png",
              sizes: "512x512",
              type: "image/png",
            },
            {
              src: "/img/icons/maskable-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
          shortcuts: [
            { name: "MultiView", url: "/multiview" },
            { name: "Favorites", url: "/favorites" },
            { name: "Musicdex", url: "/#music" },
          ],
        },
        workbox: {
          globPatterns: ["index.html", "assets/*.{js,css,svg}", LATIN_FONT],
          // English stays, for when a language can't be loaded offline.
          globIgnores: ["assets/locale-!(en-rest-*)"],
          // Hashed names; anything else is refetched when its content changes.
          dontCacheBustURLsMatching: /^assets\//,
          navigateFallback: "/index.html",
          // Addresses the backend or the web server answers, not the app.
          navigateFallbackDenylist: [
            /^\/(api|statics|assets|img|layoutImage)\//,
            /^\/channel\/@/,
            /^\/[^/?]+\.(ics|json|txt|xml|js|webmanifest|html)$/,
          ],
          runtimeCaching: [
            {
              // The languages and alphabets left out of the precache.
              urlPattern: /\/assets\/[^/]+\.(js|woff2)$/,
              handler: "CacheFirst",
              options: {
                cacheName: "holodex-assets",
                expiration: { maxEntries: 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
      }),
      embedUpdateMessage(updateMessage),
      visualizer({
        filename: "stats.html",
        gzipSize: true,
        brotliSize: true,
        template: "treemap",
      }),
    ],
    // The wasm package must not be prebundled; the wasm plugin handles it.
    optimizeDeps: { exclude: ["@ternlight/mini"] },
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "./src"),
      },
    },
    build: {
      // Baseline "widely available" as of December 2026.
      target: ["chrome142", "edge152", "firefox150", "safari26.0", "ios18.7"],
      modulePreload: { polyfill: false },
      sourcemap: true,
      chunkImportMap: true,
      rollupOptions: {
        treeshake: {
          // Otherwise the barrel file puts every icon in the main chunk.
          moduleSideEffects: [{ test: ICONS, sideEffects: false }],
        },
        input: {
          main: resolve(import.meta.dirname, "index.html"),
          seo: resolve(import.meta.dirname, "seo.html"),
        },
        output: {
          codeSplitting: true,
          // Tells languages apart from code, so that only code is precached.
          chunkFileNames: ({ facadeModuleId }) => {
            const [, locale, rest] =
              /\/locales\/([^/]+)\/ui\.yml(\?rest)?$/.exec(
                facadeModuleId ?? ""
              ) ?? []
            const name = locale
              ? `locale-${locale}${rest ? "-rest" : ""}`
              : "[name]"
            return `assets/${name}-[hash].js`
          },
          // Keep the React Refresh preamble ahead of shared app chunks in bundledDev.
          // https://github.com/vitejs/vite-plugin-react/issues/1191
          // Dev only: in builds it adds about 80 kB gzip to the first load.
          strictExecutionOrder: command === "serve",
        },
      },
    },
    server: {
      port: 8080,
      proxy: {
        "/api": {
          ...proxyTarget,
          ws: true,
          rewrite: (url) =>
            REWRITE_API_ROUTES ? url.replace(/^\/api/, "") : url,
        },
        "^/(stats|orgs).json$": proxyTarget,
        "/statics": proxyTarget,
      },
    },
  }
})
