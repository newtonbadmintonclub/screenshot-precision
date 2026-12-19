// Sign-in for the phone against the club's own Supabase project — the same accounts as the website
// (src/lib/newton-db.ts). Sign-in only: every read and write goes through lib/api.gen.ts.
import "react-native-url-polyfill/auto";

import { createClient, type Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

import { sessionStorage } from "./session-storage";

const NEWTON_SUPABASE_URL = "https://urijsqkxagpmxxmfhwcv.supabase.co";
const NEWTON_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_OfIkpPT2lefJq5wZRsVfKg_7jYDGi9M";

// New sb_* keys are opaque, not bearer tokens: send them as apikey only.
const keyFetch: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers);
  if (headers.get("Authorization") === `Bearer ${NEWTON_SUPABASE_PUBLISHABLE_KEY}`) headers.delete("Authorization");
  headers.set("apikey", NEWTON_SUPABASE_PUBLISHABLE_KEY);
  return fetch(input, { ...init, headers });
};

const auth = createClient(NEWTON_SUPABASE_URL, NEWTON_SUPABASE_PUBLISHABLE_KEY, {
  global: { fetch: keyFetch },
  auth: { storage: sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
}).auth;

export async function getAccessToken(): Promise<string | null> {
  const { data } = await auth.getSession();
  return data.session?.access_token ?? null;
}

export function useSession() {
  const [state, setState] = useState<{ session: Session | null; loading: boolean }>({ session: null, loading: true });
  useEffect(() => {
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
  if (text.includes("password")) return "Kata sandi minimal 6 karakter.";
  if (text.includes("network") || text.includes("fetch")) return "Tidak ada koneksi. Coba lagi.";
  return "Belum berhasil. Coba lagi sebentar lagi.";
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  return error ? plain(error.message) : null;
}

/** Returns an error message, or whether the account still waits for its confirmation email. */
export async function signUp(
  email: string,
  password: string,
  fullName: string,
): Promise<{ error: string | null; needsConfirmation: boolean }> {
  const { data, error } = await auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { full_name: fullName.trim() } },
  });
  if (error) return { error: plain(error.message), needsConfirmation: false };
  return { error: null, needsConfirmation: !data.session };
}

export async function signOut() {
  await auth.signOut({ scope: "local" });
}
