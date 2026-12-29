
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import type { SupabaseClient } from "@supabase/supabase-js";

// ======================================================
// NEWTON BC MOBILE REALTIME CONFIGURATION
// ======================================================

const REFRESH_DEBOUNCE_MS = 500;
const FALLBACK_INTERVAL_MS = 30000;

type RefreshCallback = () => void | Promise<unknown>;

// ======================================================
// MOBILE SCHEDULE REALTIME HOOK
// ======================================================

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

    // --------------------------------------------------
    // REFRESH MOBILE DATA
    // --------------------------------------------------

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
          "[Newton Mobile Realtime] Refresh gagal:",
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

    // --------------------------------------------------
    // DEBOUNCE REFRESH
    // --------------------------------------------------

    const scheduleRefresh = () => {
      if (disposed) return;

      clearTimeout(timer);

      timer = setTimeout(() => {
        void refreshData();
      }, REFRESH_DEBOUNCE_MS);
    };

    // --------------------------------------------------
    // UNIQUE CHANNEL
    // --------------------------------------------------

    const channelId =
      `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}`;

    // --------------------------------------------------
    // SUPABASE REALTIME SUBSCRIPTION
    // --------------------------------------------------

    const channel = supabase
      .channel(`newton-mobile-realtime-${channelId}`)

      // Jadwal Mabar:
      // Create, Edit, Cancel, Archive,
      // Soft Delete dan Restore.

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
        },
        scheduleRefresh
      )

      // Booking Pemain.

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookings",
        },
        scheduleRefresh
      )

      // Notifikasi Pemain.

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
        },
        scheduleRefresh
      )

      // Status Refund.

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "refund_requests",
        },
        scheduleRefresh
      )

      .subscribe((status) => {
        if (disposed) return;

        switch (status) {
          case "SUBSCRIBED":
            console.info(
              "[Newton Mobile Realtime] Terhubung."
            );

            scheduleRefresh();
            break;

          case "CHANNEL_ERROR":
            console.warn(
              "[Newton Mobile Realtime] Koneksi terganggu."
            );
            break;

          case "TIMED_OUT":
            console.warn(
              "[Newton Mobile Realtime] Koneksi timeout."
            );
            break;

          case "CLOSED":
            console.info(
              "[Newton Mobile Realtime] Koneksi ditutup."
            );
            break;
        }
      });

    // --------------------------------------------------
    // APP FOREGROUND SYNCHRONIZATION
    // --------------------------------------------------

    const appStateSubscription =
      AppState.addEventListener(
        "change",
        (state) => {
          if (state === "active") {
            scheduleRefresh();
          }
        }
      );

    // --------------------------------------------------
    // FALLBACK POLLING
    // --------------------------------------------------

    const interval = setInterval(() => {
      if (AppState.currentState === "active") {
        scheduleRefresh();
      }
    }, FALLBACK_INTERVAL_MS);

    // Initial synchronization.

    scheduleRefresh();

    // --------------------------------------------------
    // CLEANUP
    // --------------------------------------------------

    return () => {
      disposed = true;

      clearTimeout(timer);
      clearInterval(interval);

      appStateSubscription.remove();

      void supabase.removeChannel(channel);
    };
  }, [supabase, enabled]);
}
