// Sign-in for the phone against the club's own Supabase project — the same accounts as the website
// (src/lib/newton-db.ts). Sign-in only: every read and write goes through lib/api.gen.ts.
import "react-native-url-polyfill/auto";

import { createClient, type Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";

import { sessionStorage } from "./session-storage";

import { mobileConfig } from "./newton-config.runtime";

// New sb_* keys are opaque, not bearer tokens: send them as apikey only.
const keyFetch =
  (key: string): typeof fetch =>
  (input, init) => {
    const headers = new Headers(init?.headers);
    if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };

function createAuth() {
  if (!mobileConfig.ok) return null;
  const { supabaseUrl, publishableKey } = mobileConfig;
  return createClient(supabaseUrl, publishableKey, {
    global: { fetch: keyFetch(publishableKey) },
    // PKCE: Google returns a one-time code to the app, never the session itself.
    auth: {
      storage: sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
}

const client = createAuth();
const auth = client?.auth;
let channelId = 0;
// Only invalidation signals use Realtime. Read all data via authenticated API operations.
export function watchPlayerUpdates(userId: string, refresh: () => void) {
  if (!client) return;
  const channel = client
    .channel("player-updates-" + ++channelId)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "notifications", filter: "user_id=eq." + userId },
      refresh,
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") refresh();
    });
  return () => {
    void client.removeChannel(channel);
  };
}

export function watchScheduleUpdates(refresh: () => void) {
  if (!client) return;
  const channel = client.channel("schedule-updates-" + ++channelId)
    .on("postgres_changes", {event:"UPDATE",schema:"public",table:"newton_schedule_signal"}, refresh)
    .subscribe(status => { if(status==="SUBSCRIBED") refresh(); });
  return () => { void client.removeChannel(channel); };
}

export async function getAccessToken(): Promise<string | null> {
  if (!auth) return null;
  const { data } = await auth.getSession();
  return data.session?.access_token ?? null;
}

export function useSession() {
  const [state, setState] = useState<{ session: Session | null; loading: boolean }>({
    session: null,
    loading: true,
  });
  useEffect(() => {
    if (!auth) {
      setState({ session: null, loading: false });
      return;
    }
    let mounted = true;
    const { data } = auth.onAuthStateChange((_event, session) => {
      if (mounted) setState({ session, loading: false });
    });
    auth
      .getSession()
      .then(({ data: current }) => {
        if (mounted) setState({ session: current.session, loading: false });
      })
      .catch(() => {
        if (mounted) setState({ session: null, loading: false });
      });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}

function plain(message: string | undefined) {
  const text = (message ?? "").toLowerCase();
  if (text.includes("invalid login")) return "Email atau kata sandi salah.";
  if (text.includes("already registered")) return "Email ini sudah terdaftar. Coba masuk.";
  if (text.includes("not confirmed")) return "Email belum dikonfirmasi. Cek kotak masuk kamu.";
  if (text.includes("password")) return "Kata sandi tidak memenuhi ketentuan keamanan.";
  if (text.includes("network") || text.includes("fetch")) return "Tidak ada koneksi. Coba lagi.";
  return "Belum berhasil. Coba lagi sebentar lagi.";
}

export async function signIn(email: string, password: string): Promise<string | null> {
  if (!auth) return "Konfigurasi autentikasi Newton BC belum siap.";
  const { error } = await auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  return error ? plain(error.message) : null;
}

/** Returns an error message, or whether the account still waits for its confirmation email. */
export async function signUp(
  email: string,
  password: string,
  fullName: string,
): Promise<{ error: string | null; needsConfirmation: boolean }> {
  if (password.length < 12) return { error: "Kata sandi minimal 12 karakter.", needsConfirmation: false };
  if (!auth)
    return { error: "Konfigurasi autentikasi Newton BC belum siap.", needsConfirmation: false };
  const { data, error } = await auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { full_name: fullName.trim() } },
  });
  if (error) return { error: plain(error.message), needsConfirmation: false };
  return { error: null, needsConfirmation: !data.session };
}

export async function signOut() {
  await auth?.signOut({ scope: "local" });
}

// Google sign-in runs on the club's own Supabase project (the website uses the same provider there),
// not on the Lovable-managed broker, which belongs to a different database.
const exchanges = new Map<string, Promise<string | null>>();

function first(value: string | string[] | undefined | null) {
  return Array.isArray(value) ? value[0] : (value ?? undefined);
}

/**
 * Turns the link Google sent back into a session. Returns an error message or null.
 * Safe to call twice for one link: Android delivers it to both the sign-in screen and the callback route.
 */
export function finishGoogleSignIn(url: string): Promise<string | null> {
  if (!auth) return Promise.resolve("Konfigurasi autentikasi Newton BC belum siap.");
  const params = Linking.parse(url).queryParams ?? {};
  const code = first(params["code"]);
  if (!code) {
    const denied = first(params["error"]) === "access_denied";
    return Promise.resolve(denied ? null : "Masuk dengan Google belum berhasil. Coba lagi.");
  }
  const running = exchanges.get(code);
  if (running) return running;
  const exchange = auth
    .exchangeCodeForSession(code)
    .then(({ error }) => (error ? "Masuk dengan Google belum berhasil. Coba lagi." : null))
    .catch(() => "Tidak ada koneksi. Coba lagi.");
  exchanges.set(code, exchange);
  return exchange;
}

/** Opens Google in the system browser. Returns an error message, or null when signed in or cancelled. */
export async function signInWithGoogle(): Promise<string | null> {
  if (!auth) return "Konfigurasi autentikasi Newton BC belum siap.";
  try {
    const redirectTo = Linking.createURL("oauth-callback");
    const { data, error } = await auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
    });
    if (error || !data.url) return "Masuk dengan Google belum berhasil. Coba lagi.";
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    // Closed by the user, or Android handed the link to the callback route instead.
    if (result.type !== "success") return null;
    return await finishGoogleSignIn(result.url);
  } catch {
    return "Tidak ada koneksi. Coba lagi.";
  }
}
