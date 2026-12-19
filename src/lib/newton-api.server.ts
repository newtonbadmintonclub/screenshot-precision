// Helpers for the phone app's operations: they read and write the club's own database,
// not the Cloud client the route helper passes in (that one points at the old instance).
import { createClient } from "@supabase/supabase-js";
import type { NewtonDatabase } from "@/lib/newton-schema";
import { BRAND } from "./brand";
import { keyFetch, newtonDbConfig } from "./newton-db";

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token && token.split(".").length === 3 ? token : null;
}

/** Club database client; with a token it acts as that player, so row-level security applies. */
export function clubClient(token?: string | null) {
  const { url, publishableKey } = newtonDbConfig();
  return createClient<NewtonDatabase>(url, publishableKey, {
    global: {
      fetch: keyFetch(publishableKey),
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

/** Signed-in club client for an operation that requires a player. */
export function clubClientFor(request: Request) {
  return clubClient(bearerToken(request));
}

export function siteUrl(request: Request, path: string) {
  const base = (process.env["LOVABLE_SITE_URL"] ?? new URL(request.url).origin).replace(/\/+$/, "");
  return `${base}${path}`;
}

export function adminWhatsappUrl(text: string) {
  return `https://wa.me/${BRAND.waNumber}?text=${encodeURIComponent(text)}`;
}
