// Project-owned, dependency-free configuration policy. Also tested with Node.
export type MobileEnvironment = "development" | "staging" | "production";
export type MobileConfigInput = {
  environment?: string | undefined;
  apiUrl?: string | undefined;
  supabaseUrl?: string | undefined;
  publishableKey?: string | undefined;
};
export type MobileConfig =
  | { ok: true; environment: MobileEnvironment; apiUrl: string; supabaseUrl: string; publishableKey: string }
  | { ok: false; error: string };

const PRODUCTION_API_HOST = "newtonbadmintonclub.my.id";
const PRODUCTION_DB_HOST = "urijsqkxagpmxxmfhwcv.supabase.co";

function origin(raw: string | undefined, local: boolean): URL | null {
  try {
    if (!raw?.trim()) return null;
    const url = new URL(raw.trim());
    const localHost = ["localhost", "127.0.0.1", "10.0.2.2", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && localHost && url.protocol === "http:")) return null;
    if (url.hostname.endsWith(".") || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

export function resolveMobileConfig(input: MobileConfigInput): MobileConfig {
  const environment = input.environment;
  if (environment !== "development" && environment !== "staging" && environment !== "production") {
    return { ok: false, error: "Atur EXPO_PUBLIC_NEWTON_ENV: development, staging, atau production." };
  }
  // Only the isolated staging project may use a path-based API endpoint.
  const previewDb = "https://omezqvllcreewpcguftp.supabase.co";
  const previewApi = previewDb + "/functions/v1/mobile-api";
  const isPreviewEdge = environment === "staging" && input.apiUrl === previewApi;
  const api = origin(isPreviewEdge ? previewDb : input.apiUrl, environment === "development");
  const db = origin(input.supabaseUrl, environment === "development");
  const key = input.publishableKey?.trim();
  if (!api || !db || (isPreviewEdge && db.origin !== previewDb) || !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    return { ok: false, error: "Atur URL API, URL Supabase, dan publishable key yang valid. Jangan pakai secret key." };
  }
  if (environment === "production") {
    if (api.origin !== `https://${PRODUCTION_API_HOST}` || db.origin !== `https://${PRODUCTION_DB_HOST}`) {
      return { ok: false, error: "Build production harus menggunakan domain dan Supabase resmi Newton BC." };
    }
  } else {
    const host = api.hostname;
    const liveApi = host === PRODUCTION_API_HOST || host.endsWith("." + PRODUCTION_API_HOST)
      || host === "newtonbadmintonclub.vercel.app"
      || (host.startsWith("newtonbadmintonclub-") && host.endsWith(".vercel.app"));
    if (liveApi || db.hostname === PRODUCTION_DB_HOST) {
      return { ok: false, error: "Development/staging tidak boleh terhubung ke production Newton BC." };
    }
  }
  return { ok: true, environment, apiUrl: isPreviewEdge ? previewApi : api.origin, supabaseUrl: db.origin, publishableKey: key };
}
