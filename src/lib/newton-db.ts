// Connection settings for the club's own Supabase project (publishable values — safe to commit).
// Production stays pinned. Explicit Newton-specific staging values avoid the legacy
// Lovable Cloud environment and keep browser/server on the same isolated database.
export const NEWTON_SUPABASE_URL = "https://urijsqkxagpmxxmfhwcv.supabase.co";
export const NEWTON_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_OfIkpPT2lefJq5wZRsVfKg_7jYDGi9M";

type DbInput = { environment: string; url?: string | undefined; publishableKey?: string | undefined };

export function resolveNewtonDbConfig(input: DbInput) {
  if (input.environment === "production") {
    return { environment: "production" as const, url: NEWTON_SUPABASE_URL, publishableKey: NEWTON_SUPABASE_PUBLISHABLE_KEY };
  }
  if (input.environment !== "staging" && input.environment !== "development") {
    throw new Error("VITE_NEWTON_ENV tidak valid");
  }
  const key = input.publishableKey?.trim();
  let url: URL;
  try {
    url = new URL(input.url ?? "");
  } catch {
    throw new Error("URL Supabase staging belum valid");
  }
  const liveHost = new URL(NEWTON_SUPABASE_URL).hostname;
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.hostname === liveHost || url.hostname.endsWith(".") || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash ||
      (url.protocol !== "https:" && !(input.environment === "development" && localHost && url.protocol === "http:")) ||
      !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error("Konfigurasi database development/staging Newton BC tidak aman atau belum lengkap");
  }
  return { environment: input.environment, url: url.origin, publishableKey: key };
}

export function newtonDbConfig() {
  return resolveNewtonDbConfig({
    // Unset means the live club database: the Lovable preview and the published site get no
    // VITE_NEWTON_* values. Staging and local development must opt in with VITE_NEWTON_ENV.
    environment: import.meta.env["VITE_NEWTON_ENV"] || "production",
    url: import.meta.env["VITE_NEWTON_SUPABASE_URL"],
    publishableKey: import.meta.env["VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY"],
  });
}

/** Fetch wrapper: new sb_* keys are opaque, not bearer JWTs. */
export function keyFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}
