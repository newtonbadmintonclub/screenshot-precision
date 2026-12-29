
// ======================================================
// NEWTON BADMINTON CLUB
// MOBILE AUTHENTICATION & REALTIME CLIENT
// ======================================================

import "react-native-url-polyfill/auto";

import {
  createClient,
  type Session,
} from "@supabase/supabase-js";

import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

import { useEffect, useState } from "react";

import { sessionStorage } from "./session-storage";
import { mobileConfig } from "./newton-config.runtime";

// ======================================================
// SUPABASE API KEY HANDLER
// ======================================================

const keyFetch =
  (key: string): typeof fetch =>
  (input, init) => {
    const headers = new Headers(init?.headers);

    if (
      headers.get("Authorization") === `Bearer ${key}`
    ) {
      headers.delete("Authorization");
    }

    headers.set("apikey", key);

    return fetch(input, {
      ...init,
      headers,
    });
  };

// ======================================================
// CREATE NEWTON SUPABASE CLIENT
// ======================================================

function createAuth() {
  if (!mobileConfig.ok) {
    return null;
  }

  const {
    supabaseUrl,
    publishableKey,
  } = mobileConfig;

  return createClient(
    supabaseUrl,
    publishableKey,
    {
      global: {
        fetch: keyFetch(publishableKey),
      },

      auth: {
        storage: sessionStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: "pkce",
      },
    }
  );
}

// ======================================================
// SINGLE SUPABASE CLIENT
// ======================================================

const client = createAuth();

// Digunakan oleh ScheduleRealtimeSync.
// Tidak membuat Supabase Client kedua.

export const newtonSupabase = client;

const auth = client?.auth;

let channelId = 0;

// ======================================================
// PLAYER NOTIFICATION REALTIME
// ======================================================

export function watchPlayerUpdates(
  userId: string,
  refresh: () => void
) {
  if (!client || !userId) {
    return;
  }

  const channel = client
    .channel(
      "player-updates-" + ++channelId
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "user_id=eq." + userId,
      },
      refresh
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        refresh();
      }
    });

  return () => {
    void client.removeChannel(channel);
  };
}

// ======================================================
// GET ACCESS TOKEN
// ======================================================

export async function getAccessToken():
  Promise<string | null> {
  if (!auth) {
    return null;
  }

  const { data } = await auth.getSession();

  return data.session?.access_token ?? null;
}

// ======================================================
// AUTH SESSION HOOK
// ======================================================

export function useSession() {
  const [state, setState] = useState<{
    session: Session | null;
    loading: boolean;
  }>({
    session: null,
    loading: true,
  });

  useEffect(() => {
    if (!auth) {
      setState({
        session: null,
        loading: false,
      });

      return;
    }

    let mounted = true;
    let authChanged = false;

    const { data } = auth.onAuthStateChange(
      (_event, session) => {
        authChanged = true;

        if (mounted) {
          setState({
            session,
            loading: false,
          });
        }
      }
    );

    auth
      .getSession()
      .then(({ data: current }) => {
        if (mounted && !authChanged) {
          setState({
            session: current.session,
            loading: false,
          });
        }
      })
      .catch(() => {
        if (mounted && !authChanged) {
          setState({
            session: null,
            loading: false,
          });
        }
      });

    return () => {
      mounted = false;

      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}

// ======================================================
// INDONESIAN AUTH ERROR MESSAGES
// ======================================================

function plain(
  message: string | undefined
) {
  const text = (message ?? "").toLowerCase();

  if (text.includes("invalid login")) {
    return "Email atau kata sandi salah.";
  }

  if (text.includes("already registered")) {
    return "Email ini sudah terdaftar. Coba masuk.";
  }

  if (text.includes("not confirmed")) {
    return "Email belum dikonfirmasi. Cek kotak masuk kamu.";
  }

  if (text.includes("password")) {
    return "Kata sandi minimal 6 karakter.";
  }

  if (
    text.includes("network") ||
    text.includes("fetch")
  ) {
    return "Tidak ada koneksi. Coba lagi.";
  }

  return "Belum berhasil. Coba lagi sebentar lagi.";
}

// ======================================================
// EMAIL LOGIN
// ======================================================

export async function signIn(
  email: string,
  password: string
): Promise<string | null> {
  if (!auth) {
    return "Konfigurasi autentikasi Newton BC belum siap.";
  }

  const { error } =
    await auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

  return error
    ? plain(error.message)
    : null;
}

// ======================================================
// EMAIL SIGNUP
// ======================================================

export async function signUp(
  email: string,
  password: string,
  fullName: string
): Promise<{
  error: string | null;
  needsConfirmation: boolean;
}> {
  if (!auth) {
    return {
      error:
        "Konfigurasi autentikasi Newton BC belum siap.",
      needsConfirmation: false,
    };
  }

  const { data, error } =
    await auth.signUp({
      email: email.trim().toLowerCase(),
      password,

      options: {
        data: {
          full_name: fullName.trim(),
        },
      },
    });

  if (error) {
    return {
      error: plain(error.message),
      needsConfirmation: false,
    };
  }

  return {
    error: null,
    needsConfirmation: !data.session,
  };
}

// ======================================================
// LOGOUT
// ======================================================

export async function signOut() {
  await auth?.signOut({
    scope: "local",
  });
}

// ======================================================
// GOOGLE OAUTH PKCE
// ======================================================

const exchanges = new Map<
  string,
  Promise<string | null>
>();

function first(
  value: string | string[] | undefined | null
) {
  return Array.isArray(value)
    ? value[0]
    : (value ?? undefined);
}

// ======================================================
// GOOGLE OAUTH CALLBACK
// ======================================================

export function finishGoogleSignIn(
  url: string
): Promise<string | null> {
  if (!auth) {
    return Promise.resolve(
      "Konfigurasi autentikasi Newton BC belum siap."
    );
  }

  const params =
    Linking.parse(url).queryParams ?? {};

  const code = first(params["code"]);

  if (!code) {
    const denied =
      first(params["error"]) === "access_denied";

    return Promise.resolve(
      denied
        ? null
        : "Masuk dengan Google belum berhasil. Coba lagi."
    );
  }

  const running = exchanges.get(code);

  if (running) {
    return running;
  }

  const exchange = auth
    .exchangeCodeForSession(code)
    .then(({ error }) =>
      error
        ? "Masuk dengan Google belum berhasil. Coba lagi."
        : null
    )
    .catch(
      () => "Tidak ada koneksi. Coba lagi."
    );

  exchanges.set(code, exchange);

  return exchange;
}

// ======================================================
// SIGN IN WITH GOOGLE
// ======================================================

export async function signInWithGoogle():
  Promise<string | null> {
  if (!auth) {
    return "Konfigurasi autentikasi Newton BC belum siap.";
  }

  try {
    const redirectTo =
      Linking.createURL("oauth-callback");

    const { data, error } =
      await auth.signInWithOAuth({
        provider: "google",

        options: {
          redirectTo,
          skipBrowserRedirect: true,

          queryParams: {
            prompt: "select_account",
          },
        },
      });

    if (error || !data.url) {
      return "Masuk dengan Google belum berhasil. Coba lagi.";
    }

    const result =
      await WebBrowser.openAuthSessionAsync(
        data.url,
        redirectTo
      );

    if (result.type !== "success") {
      return null;
    }

    return await finishGoogleSignIn(
      result.url
    );
  } catch {
    return "Tidak ada koneksi. Coba lagi.";
  }
}
