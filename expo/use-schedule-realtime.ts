
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import type { SupabaseClient } from "@supabase/supabase-js";

const REFRESH_DEBOUNCE_MS = 500;
const FALLBACK_INTERVAL_MS = 30000;

type RefreshCallback = () => void | Promise<unknown>;

export function useScheduleRealtime(
  supabase: SupabaseClient,
  refresh: RefreshCallback,
  enabled = true
) {
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;

    let disposed = false;
    let refreshing = false;
    let refreshAgain = false;

    let timer: ReturnType<typeof setTimeout> | undefined;

    const refreshData = async () => {
      if (
        disposed ||
        AppState.currentState !== "active"
      ) {
        return;
      }

      if (refreshing) {
        refreshAgain = true;
        return;
      }

      refreshing = true;

      try {
        await refreshRef.current();
      } catch (error) {
        console.warn(
          "[Newton Realtime] Refresh gagal:",
          error
        );
      } finally {
        refreshing = false;

        if (refreshAgain && !disposed) {
          refreshAgain = false;
          scheduleRefresh();
        }
      }
    };

    const scheduleRefresh = () => {
      if (disposed) return;

      clearTimeout(timer);

      timer = setTimeout(() => {
        void refreshData();
      }, REFRESH_DEBOUNCE_MS);
    };

    const channelId =
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const channel = supabase
      .channel(`newton-schedule-${channelId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
        },
        scheduleRefresh
      )
      .subscribe((status) => {
        if (disposed) return;

        switch (status) {
          case "SUBSCRIBED":
            console.info(
              "[Newton Realtime] Terhubung"
            );
            scheduleRefresh();
            break;

          case "CHANNEL_ERROR":
            console.warn(
              "[Newton Realtime] Koneksi terganggu"
            );
            break;

          case "TIMED_OUT":
            console.warn(
              "[Newton Realtime] Koneksi timeout"
            );
            break;

          case "CLOSED":
            console.info(
              "[Newton Realtime] Koneksi ditutup"
            );
            break;
        }
      });

    const appStateSubscription =
      AppState.addEventListener(
        "change",
        (state) => {
          if (state === "active") {
            scheduleRefresh();
          }
        }
      );

    const interval = setInterval(() => {
      if (AppState.currentState === "active") {
        scheduleRefresh();
      }
    }, FALLBACK_INTERVAL_MS);

    scheduleRefresh();

    return () => {
      disposed = true;

      clearTimeout(timer);
      clearInterval(interval);

      appStateSubscription.remove();

      void supabase.removeChannel(channel);
    };
  }, [supabase, enabled]);
}
