// Generate local-only configuration for the Newton BC mobile development branch.
// No service-role keys, production secrets or external integration credentials are written.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const branch = execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim();
if (branch !== "feat/mobile-app-development") {
  console.error("STOP: switch to feat/mobile-app-development first.");
  process.exit(1);
}
const url = "https://omezqvllcreewpcguftp.supabase.co";
const key = "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW";
const ref = "omezqvllcreewpcguftp";
const env = {
  ".env.local": [
    "VITE_NEWTON_ENV=staging",
    "VITE_NEWTON_SUPABASE_URL="+url,
    "VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY="+key,
    "SUPABASE_URL="+url,
    "SUPABASE_PUBLISHABLE_KEY="+key,
    "VITE_SUPABASE_URL="+url,
    "VITE_SUPABASE_PUBLISHABLE_KEY="+key,
    "SUPABASE_PROJECT_ID="+ref,
    "VITE_SUPABASE_PROJECT_ID="+ref,
  ],
  "expo/.env.local": [
    "EXPO_PUBLIC_NEWTON_ENV=development",
    "EXPO_PUBLIC_NEWTON_API_URL=http://127.0.0.1:5173",
    "EXPO_PUBLIC_NEWTON_SUPABASE_URL="+url,
    "EXPO_PUBLIC_NEWTON_SUPABASE_PUBLISHABLE_KEY="+key,
  ],
};
const entries = Object.entries(env).map(([relative, lines])=>({relative,path:join(root,relative),content:lines.join("\n")+"\n"}));
for(const {relative,path,content} of entries){
  if(existsSync(path)&&readFileSync(path,"utf8")!==content){
    console.error("STOP: "+relative+" exists with different configuration. Review it manually; no files changed.");
    process.exit(1);
  }
}
for(const {relative,path,content} of entries){
  if(!existsSync(path)) writeFileSync(path,content,{mode:0o600,flag:"wx"});
  console.log("READY:",relative);
}
console.log("Local API: http://127.0.0.1:5173; database: mobile staging only.");
console.log("Run root API with env variables exported, then Expo Web in a second terminal.");
