import { build } from "vite";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const env = JSON.parse(readFileSync("expo/eas.json", "utf8")).build.preview.env;
const url = env.EXPO_PUBLIC_NEWTON_SUPABASE_URL;
const key = env.EXPO_PUBLIC_NEWTON_SUPABASE_PUBLISHABLE_KEY;
if (url !== "https://omezqvllcreewpcguftp.supabase.co" || !key?.startsWith("sb_publishable_"))
  throw Error("Invalid staging settings");
await build({
  configFile: false,
  envDir: false,
  resolve: {
    alias: {
      "@": resolve("src"),
      "@tanstack/react-router": resolve("scripts/mobile-preview/router.js"),
    },
  },
  define: {
    "import.meta.env.VITE_NEWTON_ENV": JSON.stringify("staging"),
    "import.meta.env.VITE_NEWTON_SUPABASE_URL": JSON.stringify(url),
    "import.meta.env.VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
    "process.env":
      "({SUPABASE_URL:" +
      JSON.stringify(url) +
      ",SUPABASE_PUBLISHABLE_KEY:" +
      JSON.stringify(key) +
      ',NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY:globalThis.Deno?.env.get("SUPABASE_SERVICE_ROLE_KEY")})',
  },
  build: {
    target: "esnext",
    outDir: ".preview-edge",
    ssr: "scripts/mobile-preview/entry.js",
    rollupOptions: { output: { codeSplitting: false, entryFileNames: "index.mjs" } },
  },
});
import { writeFileSync } from "node:fs";
const source = readFileSync(".preview-edge/index.mjs", "utf8")
  .replace('from "zod/v4"', 'from "npm:zod@3.25.76/v4"')
  .replace('from "@supabase/supabase-js"', 'from "npm:@supabase/supabase-js@2.119.2"');
writeFileSync(".preview-edge/index.ts", source);
