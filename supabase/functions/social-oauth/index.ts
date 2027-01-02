import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { hasServiceBearer } from "../_shared/social-worker-auth.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL = Deno.env.get("SOCIAL_OAUTH_APP_URL") ?? "https://newtonbadmintonclub.my.id";
const REDIRECT_URI = SUPABASE_URL + "/functions/v1/social-oauth";
const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

type Platform = "instagram" | "tiktok";
const ALLOWED_ORIGINS = new Set([
  "https://newtonbadmintonclub.my.id",
  "https://www.newtonbadmintonclub.my.id",
  "http://localhost:3000",
  "http://localhost:5173",
]);
function corsHeaders(origin: string | null) {
  const headers = new Headers({
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
    "access-control-max-age": "86400",
    "vary": "Origin",
  });
  if (origin && ALLOWED_ORIGINS.has(origin)) headers.set("access-control-allow-origin", origin);
  return headers;
}
const json = (data: unknown, status = 200, origin: string | null = null) => {
  const headers = corsHeaders(origin);
  headers.set("content-type", "application/json");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
};
const redirect = (path: string) => Response.redirect(APP_URL + path, 302);
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
async function digest(value: string) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))); }
async function encryptionKey() {
  const raw = Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY");
  if (!raw) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY belum dikonfigurasi.");
  const bytes = unb64(raw);
  if (bytes.length !== 32) throw new Error("SOCIAL_TOKEN_ENCRYPTION_KEY harus berupa base64 dari 32 byte.");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(), new TextEncoder().encode(value));
  return "v1." + b64(iv) + "." + b64(new Uint8Array(cipher));
}
async function decrypt(value: string) {
  const [version, iv, cipher] = value.split(".");
  if (version !== "v1" || !iv || !cipher) throw new Error("Format token terenkripsi tidak dikenali.");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await encryptionKey(), unb64(cipher));
  return new TextDecoder().decode(plain);
}
function required(name: string) { const value = Deno.env.get(name); if (!value) throw new Error("Secret " + name + " belum dikonfigurasi."); return value; }
function tiktokCredential(kind: "CLIENT_KEY" | "CLIENT_SECRET") {
  const environment = Deno.env.get("TIKTOK_ENVIRONMENT") ?? "production";
  if (environment !== "sandbox" && environment !== "production") throw new Error("Environment TikTok tidak valid.");
  return required(environment === "sandbox" ? "TIKTOK_SANDBOX_" + kind : "TIKTOK_" + kind);
}
async function authenticatedAdmin(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Sesi admin tidak ditemukan.");
  const { data: { user }, error } = await admin.auth.getUser(token);
  if (error || !user) throw new Error("Sesi admin tidak valid.");
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", user.id);
  if (!roles?.some(row => row.role === "admin")) throw new Error("Akses hanya untuk Admin Newton BC.");
  return user;
}
async function start(platform: Platform, userId: string) {
  const state = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  await admin.from("social_oauth_states").delete().lt("expires_at", new Date().toISOString());
  const { error } = await admin.from("social_oauth_states").insert({
    platform, user_id: userId, state_hash: await digest(state), redirect_uri: REDIRECT_URI,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (error) throw error;
  let authUrl: URL;
  if (platform === "instagram") {
    const clientId = required("META_APP_ID");
    const configId = Deno.env.get("META_LOGIN_CONFIG_ID") ?? "1686731106334763";
    authUrl = new URL("https://www.facebook.com/dialog/oauth");
    authUrl.search = new URLSearchParams({
      client_id: clientId,
      config_id: configId,
      display: "popup",
      override_default_response_type: "true",
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      state,
      prompt: "login",
    }).toString();
  } else {
    authUrl = new URL("https://www.tiktok.com/v2/auth/authorize/");
    authUrl.search = new URLSearchParams({
      client_key: tiktokCredential("CLIENT_KEY"), redirect_uri: REDIRECT_URI,
      response_type: "code", scope: "user.info.basic,video.upload", state,
    }).toString();
  }
  return authUrl.toString();
}
async function exchangeInstagram(code: string) {
  const graphVersion = Deno.env.get("META_GRAPH_API_VERSION") ?? "v26.0";
  const tokenUrl = new URL("https://graph.facebook.com/" + graphVersion + "/oauth/access_token");
  tokenUrl.search = new URLSearchParams({
    client_id: required("META_APP_ID"),
    client_secret: required("META_APP_SECRET"),
    redirect_uri: REDIRECT_URI,
    code,
  }).toString();
  const tokenRes = await fetch(tokenUrl);
  const token = await tokenRes.json();
  if (!tokenRes.ok || token.error || !token.access_token) {
    throw new Error(token.error?.message ?? "Pertukaran authorization code Unified Login gagal.");
  }

  // Unified Login uses the Instagram asset granted in the saved Meta configuration.
  const accountsUrl = new URL("https://graph.facebook.com/" + graphVersion + "/me/assigned_instagram_accounts");
  accountsUrl.search = new URLSearchParams({
    fields: "id,username,profile_picture_url,account_type",
    access_token: token.access_token,
  }).toString();
  const accountsRes = await fetch(accountsUrl);
  const accounts = await accountsRes.json();
  if (!accountsRes.ok || accounts.error) {
    throw new Error(accounts.error?.message ?? "Daftar akun Instagram yang ditetapkan tidak dapat dibaca. Periksa aset Instagram pada konfigurasi Unified Login.");
  }
  const account = Array.isArray(accounts.data) ? accounts.data[0] : null;
  if (!account?.id) {
    throw new Error("Tidak ada akun Instagram yang diberikan pada konfigurasi Unified Login. Pastikan akun Instagram Newton BC dipilih sebagai aset konfigurasi.");
  }
  return {
    platform: "instagram" as const,
    externalId: String(account.id),
    username: account.username ?? "",
    displayName: account.username ?? "Instagram Newton BC",
    access: token.access_token,
    refresh: null as string | null,
    expires: token.expires_in ? Number(token.expires_in) : null,
    refreshExpires: null as number | null,
    scopes: ["instagram_basic","instagram_content_publish"],
    tokenType: token.token_type ?? "bearer",
    metadata: {
      account_type: account.account_type ?? "BUSINESS",
      avatar_url: account.profile_picture_url ?? null,
      auth_flow: "facebook_login_for_business_unified",
      token_lifetime: token.expires_in ? "expiring" : "non_expiring",
    },
  };
}
async function exchangeTikTok(code: string) {
  const body = new URLSearchParams({
    client_key: tiktokCredential("CLIENT_KEY"), client_secret: tiktokCredential("CLIENT_SECRET"),
    code, grant_type: "authorization_code", redirect_uri: REDIRECT_URI,
  });
  const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
  const token = await res.json();
  if (!res.ok || token.error || !token.access_token) throw new Error(token.error_description ?? token.message ?? "Pertukaran token TikTok gagal.");
  const profileRes = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url", { headers: { authorization: "Bearer " + token.access_token } });
  const profile = await profileRes.json();
  if (!profileRes.ok || profile.error?.code !== "ok" || !profile.data?.user?.open_id) throw new Error(profile.error?.message ?? "Profil TikTok tidak dapat dibaca.");
  const p = profile.data.user;
  return { platform: "tiktok" as const, externalId: p.open_id, username: p.display_name ?? "", displayName: p.display_name ?? "TikTok Newton BC", access: token.access_token, refresh: token.refresh_token, expires: token.expires_in, refreshExpires: token.refresh_expires_in, scopes: String(token.scope ?? "").split(",").filter(Boolean), tokenType: token.token_type ?? "bearer", metadata: { avatar_url: p.avatar_url ?? null, account_type: null } };
}
async function saveTokens(data: Awaited<ReturnType<typeof exchangeTikTok>> | Awaited<ReturnType<typeof exchangeInstagram>>) {
  const accountFields = {
    platform: data.platform, external_account_id: data.externalId, username: data.username,
    display_name: data.displayName, profile_image_url: data.metadata.avatar_url ?? null,
    account_type: data.metadata.account_type ?? null, connection_status: "connected",
    last_synced_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  };
  let { data: account } = await admin.from("social_accounts").select("id")
    .eq("platform", data.platform).eq("external_account_id", data.externalId).maybeSingle();
  if (!account) {
    const placeholder = data.platform === "instagram" ? "newton-bc-instagram-pending" : "newton-bc-tiktok-pending";
    const { data: pending } = await admin.from("social_accounts").update(accountFields)
      .eq("platform", data.platform).eq("external_account_id", placeholder).select("id").maybeSingle();
    account = pending;
  }
  if (!account) {
    const { data: created, error: createError } = await admin.from("social_accounts")
      .insert(accountFields).select("id").single();
    if (createError || !created) throw createError ?? new Error("Akun platform gagal disimpan.");
    account = created;
  } else {
    const { error: accountUpdateError } = await admin.from("social_accounts").update(accountFields).eq("id", account.id);
    if (accountUpdateError) throw accountUpdateError;
  }
  const { error } = await admin.from("social_platform_connections").upsert({
    account_id: account.id, access_token_ciphertext: await encrypt(data.access),
    refresh_token_ciphertext: data.refresh ? await encrypt(data.refresh) : null,
    encryption_version: "AES-256-GCM:v1", token_expires_at: data.expires ? new Date(Date.now() + Number(data.expires) * 1000).toISOString() : null,
    refresh_token_expires_at: data.refreshExpires ? new Date(Date.now() + Number(data.refreshExpires) * 1000).toISOString() : null,
    token_type: data.tokenType, scopes: data.scopes, connection_metadata: data.metadata,
    last_error: null, updated_at: new Date().toISOString(),
  }, { onConflict: "account_id" });
  if (error) throw error;
  await admin.from("social_activity_logs").insert({ action: "oauth_connected", entity_type: "social_account", entity_id: account.id, details: { platform: data.platform, scopes: data.scopes } });
}
async function handleCallback(url: URL) {
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  if (!state || !code) return redirect("/admin/social-media?oauth=failed");
  const { data: row, error } = await admin.from("social_oauth_states").select("*").eq("state_hash", await digest(state)).is("consumed_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error || !row) return redirect("/admin/social-media?oauth=invalid_state");
  await admin.from("social_oauth_states").update({ consumed_at: new Date().toISOString() }).eq("id", row.id).is("consumed_at", null);
  try {
    const tokens = row.platform === "instagram" ? await exchangeInstagram(code) : await exchangeTikTok(code);
    await saveTokens(tokens);
    return redirect("/admin/social-media?oauth=connected");
  } catch (error) {
    const message = error instanceof Error ? error.message : "OAuth gagal.";
    await admin.from("social_activity_logs").insert({ actor_id: row.user_id, action: "oauth_failed", entity_type: "social_platform", details: { platform: row.platform, error: message.slice(0, 500) } });
    return redirect("/admin/social-media?oauth=failed");
  }
}
async function refreshOne(accountId: string) {
  const { data: account } = await admin.from("social_accounts").select("id,platform").eq("id", accountId).maybeSingle();
  const { data: connection, error } = await admin.from("social_platform_connections").select("*").eq("account_id", accountId).maybeSingle();
  if (error || !account || !connection?.access_token_ciphertext) throw new Error("Kredensial refresh tidak tersedia.");
  let token: any;
  if (account.platform === "tiktok") {
    if (!connection.refresh_token_ciphertext) throw new Error("Refresh token TikTok tidak tersedia; akun perlu dihubungkan ulang.");
    const refreshToken = await decrypt(connection.refresh_token_ciphertext);
    const body = new URLSearchParams({ client_key: tiktokCredential("CLIENT_KEY"), client_secret: tiktokCredential("CLIENT_SECRET"), grant_type: "refresh_token", refresh_token: refreshToken });
    const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
    token = await res.json();
    if (!res.ok || token.error || !token.access_token) throw new Error(token.error_description ?? "Refresh TikTok gagal.");
  } else {
    if (connection.connection_metadata?.auth_flow === "facebook_login_for_business_unified") {
      throw new Error("Token System User dari Unified Login tidak menggunakan mekanisme refresh Instagram lama.");
    }
    const refreshUrl = new URL("https://graph.instagram.com/refresh_access_token");
    refreshUrl.search = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: await decrypt(connection.access_token_ciphertext) }).toString();
    const res = await fetch(refreshUrl); token = await res.json();
    if (!res.ok || !token.access_token) throw new Error(token.error?.message ?? "Refresh Instagram gagal.");
  }
  const { error: updateError } = await admin.from("social_platform_connections").update({
    access_token_ciphertext: await encrypt(token.access_token),
    refresh_token_ciphertext: token.refresh_token ? await encrypt(token.refresh_token) : connection.refresh_token_ciphertext,
    token_expires_at: new Date(Date.now() + Number(token.expires_in) * 1000).toISOString(),
    refresh_token_expires_at: token.refresh_expires_in ? new Date(Date.now() + Number(token.refresh_expires_in) * 1000).toISOString() : connection.refresh_token_expires_at,
    last_refresh_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString(),
  }).eq("account_id", accountId);
  if (updateError) throw updateError;
}
async function refreshDue() {
  const cutoff = new Date(Date.now() + 20 * 60 * 1000).toISOString();
  const { data: rows, error } = await admin.from("social_platform_connections")
    .select("account_id").lt("token_expires_at", cutoff);
  if (error) throw error;
  const results: Array<{ account_id: string; ok: boolean; error?: string }> = [];
  for (const row of rows ?? []) {
    try { await refreshOne(row.account_id); results.push({ account_id: row.account_id, ok: true }); }
    catch (e) {
      const message = e instanceof Error ? e.message : "Refresh token gagal.";
      await admin.from("social_platform_connections").update({ last_error: message.slice(0, 500), updated_at: new Date().toISOString() }).eq("account_id", row.account_id);
      if (/invalid_grant|invalid token|revoked|expired/i.test(message)) {
        await admin.from("social_accounts").update({ connection_status: "expired", updated_at: new Date().toISOString() }).eq("id", row.account_id);
      }
      await admin.from("social_activity_logs").insert({ action: "oauth_refresh_failed", entity_type: "social_account", entity_id: row.account_id, details: { error: message.slice(0, 500) } });
      results.push({ account_id: row.account_id, ok: false, error: message });
    }
  }
  return results;
}
Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (!origin || !ALLOWED_ORIGINS.has(origin)) {
      return new Response(null, { status: 403, headers: corsHeaders(origin) });
    }
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  const respond = (data: unknown, status = 200) => json(data, status, origin);
  const url = new URL(req.url);
  if (req.method === "GET" && (url.searchParams.has("code") || url.searchParams.has("error") || url.searchParams.has("state"))) {
    if (url.searchParams.has("error")) return redirect("/admin/social-media?oauth=cancelled");
    return handleCallback(url);
  }
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "start") {
      const user = await authenticatedAdmin(req);
      if (body.platform !== "instagram" && body.platform !== "tiktok") return respond({ error: "Platform tidak valid." }, 400);
      return respond({ authorization_url: await start(body.platform, user.id) });
    }
    if (body.action === "refresh-due") {
      if (!hasServiceBearer(req.headers.get("authorization"), SERVICE_KEY)) return respond({ error: "Unauthorized" }, 401);
      const results = await refreshDue();
      return respond({ success: true, checked: results.length, results });
    }
    if (body.action === "refresh") {
      const user = await authenticatedAdmin(req);
      await refreshOne(String(body.account_id ?? ""));
      return respond({ success: true, requested_by: user.id });
    }
    return respond({ error: "Action tidak dikenal." }, 400);
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : "OAuth error" }, 400);
  }
});
