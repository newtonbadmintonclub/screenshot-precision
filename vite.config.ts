// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

import { VitePWA } from "vite-plugin-pwa";

import { apiContractPlugin } from "./scripts/api-contract";

// Offline support: registered only by src/lib/pwa-register.ts (never in dev or Lovable previews).
const offline = VitePWA({
  outDir: "dist/client",
  filename: "sw.js",
  registerType: "autoUpdate",
  injectRegister: null,
  manifest: false,
  devOptions: { enabled: false },
  workbox: {
    navigateFallback: null,
    globPatterns: ["assets/**/*.{js,css}"],
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    runtimeCaching: [
      {
        urlPattern: ({ request, url }) =>
          request.mode === "navigate" && !url.pathname.startsWith("/~oauth") && !url.pathname.startsWith("/api/"),
        handler: "NetworkFirst",
        options: { networkTimeoutSeconds: 5 },
      },
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/assets/"),
        handler: "CacheFirst",
        options: { cacheName: "newton-assets", expiration: { maxEntries: 200 } },
      },
    ],
  },
});

export default defineConfig({
  vite: { plugins: [apiContractPlugin(), offline] },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
