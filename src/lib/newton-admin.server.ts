// Service-role client for the club's own Supabase project. Bypasses RLS — server only.
import { createClient } from "@supabase/supabase-js";
import type { NewtonDatabase } from "@/lib/newton-schema";
import { keyFetch, newtonDbConfig } from "./newton-db";

export function newtonAdmin() {
  const { url, environment } = newtonDbConfig();
  // Preview deployments must never obtain the live service client.
  if (environment === "production" && process.env["VERCEL_ENV"] && process.env["VERCEL_ENV"] !== "production") {
    throw new Error("Production service client is disabled outside production deployment");
  }
  const keyName = environment === "production" ? "NEWTON_SUPABASE_SERVICE_ROLE_KEY" : "NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY";
  const key = process.env[keyName];
  if (!key) throw new Error(`${keyName} belum diatur`);
  return createClient<NewtonDatabase>(url, key, {
    global: { fetch: keyFetch(key) },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}
