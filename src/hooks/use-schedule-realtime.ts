
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/lib/newton-client";

// ======================================================
// NEWTON BC — REALTIME CONFIGURATION
// ======================================================

const REFRESH_DEBOUNCE_MS = 500;
const FALLBACK_INTERVAL_MS = 30000;

const SCHEDULE_QUERY_KEYS = new Set([
  "events",
  "event",
  "schedules",
  "schedule",
  "featured-events",
  "featured-event",
  "public-events",
  "public-schedules",
  "admin-schedule-events",
  "admin-schedule-bookings",
  "admin-overview",
  "admin-bookings",
  "bookings",
  "booking",
  "my-bookings",
  "player-bookings",
  "notifications",
  "refunds",
  "refund-requests",
]);

// ======================================================
// GLOBAL SCHEDULE REALTIME HOOK
// ======================================================

export function useScheduleRealtime() {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    let disposed = false;
    let refreshing = false;
    let refreshAgain = false;

    let timer: ReturnType<typeof setTimeout> | undefined;

    // --------------------------------------------------
    // REFRESH WEBSITE DATA
    // --------------------------------------------------

    const refreshData = async () => {
      if (
        disposed ||
        !navigator.onLine ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      if (refreshing) {
        refreshAgain = true;
        return;
      }

      refreshing = true;

      try {
        await Promise.all([
          queryClient.invalidateQueries({
            predicate: (query) =>
              query.queryKey.some(
                (key) =>
                  typeof key === "string" &&
                  SCHEDULE_QUERY_KEYS.has(key)
              ),
          }),

          router.invalidate(),
        ]);
      } catch (error) {
        console.warn(
          "[Newton Realtime] Gagal memperbarui data:",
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
      if (disposed) {
        return;
      }

      clearTimeout(timer);

      timer = setTimeout(() => {
        void refreshData();
      }, REFRESH_DEBOUNCE_MS);
    };

    // --------------------------------------------------
    // UNIQUE REALTIME CHANNEL
    // --------------------------------------------------

    const channelId =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

    // --------------------------------------------------
    // SUPABASE REALTIME SUBSCRIPTION
    // --------------------------------------------------

    const channel = supabase
      .channel(`newton-schedule-realtime-${channelId}`)

      // Jadwal Mabar
      // Create, Edit, Soft Delete, Restore,
      // Complete, Cancel, Archive, Unarchive.

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
        },
        () => {
          scheduleRefresh();
        }
      )

      // Booking Pemain
      // Pendaftaran, pembayaran, kuota,
      // waiting list dan pembatalan.

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookings",
        },
        () => {
          scheduleRefresh();
        }
      )

      // Notifikasi Pemain

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
        },
        () => {
          scheduleRefresh();
        }
      )

      // Refund Pemain

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "refund_requests",
        },
        () => {
          scheduleRefresh();
        }
      )

      // Subscription Status

      .subscribe((status) => {
        if (disposed) {
          return;
        }

        switch (status) {
          case "SUBSCRIBED":
            console.info(
              "[Newton Realtime] Website terhubung."
            );

            scheduleRefresh();
            break;

          case "CHANNEL_ERROR":
            console.warn(
              "[Newton Realtime] Koneksi mengalami gangguan."
            );
            break;

          case "TIMED_OUT":
            console.warn(
              "[Newton Realtime] Koneksi timeout."
            );
            break;

          case "CLOSED":
            console.info(
              "[Newton Realtime] Koneksi ditutup."
            );
            break;
        }
      });

    // --------------------------------------------------
    // NETWORK RECONNECT
    // --------------------------------------------------

    const handleOnline = () => {
      scheduleRefresh();
    };

    window.addEventListener(
      "online",
      handleOnline
    );

    // --------------------------------------------------
    // BROWSER VISIBILITY
    // --------------------------------------------------

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        scheduleRefresh();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    // --------------------------------------------------
    // FALLBACK POLLING
    // --------------------------------------------------

    const interval = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine
      ) {
        scheduleRefresh();
      }
    }, FALLBACK_INTERVAL_MS);

    // --------------------------------------------------
    // CLEANUP SUBSCRIPTION
    // --------------------------------------------------

    return () => {
      disposed = true;

      clearTimeout(timer);
      clearInterval(interval);

      window.removeEventListener(
        "online",
        handleOnline
      );

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      void supabase.removeChannel(channel);
    };
  }, [queryClient, router]);
}
