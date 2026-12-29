
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";

import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/lib/newton-client";
import { AuthProvider } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { MobileTabBar } from "@/components/site/MobileTabBar";
import { useCartSync } from "@/hooks/useCartSync";
import { registerOfflineSupport } from "@/lib/pwa-register";
import { Toaster } from "@/components/ui/sonner";

// ======================================================
// NOT FOUND COMPONENT
// ======================================================

function NotFoundComponent() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <p className="display-title text-7xl text-navy">
          404
        </p>

        <h2 className="mt-4 text-xl font-bold text-navy">
          Out! Halaman tidak ditemukan
        </h2>

        <p className="mt-2 text-sm text-muted-foreground">
          Kok-nya keluar lapangan. Halaman ini tidak ada
          atau sudah dipindah.
        </p>

        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}

// ======================================================
// ERROR COMPONENT
// ======================================================

function ErrorComponent({
  error,
  reset,
}: ErrorComponentProps) {
  const router = useRouter();

  useEffect(() => {
    console.error(error);

    reportLovableError(error, {
      boundary: "tanstack_root_error_component",
    });
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-bold text-navy">
          Halaman gagal dimuat
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Ada kendala di sistem kami. Coba muat ulang
          atau kembali ke beranda.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              void router.invalidate();
              reset();
            }}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            Coba lagi
          </button>

          <a
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-input bg-card px-4 text-sm font-semibold text-foreground"
          >
            Beranda
          </a>
        </div>
      </div>
    </div>
  );
}

// ======================================================
// ROOT ROUTE & SEO CONFIGURATION
// ======================================================

export const Route =
  createRootRouteWithContext<{
    queryClient: QueryClient;
  }>()({
    head: () => ({
      meta: [
        {
          charSet: "utf-8",
        },
        {
          name: "viewport",
          content:
            "width=device-width, initial-scale=1, viewport-fit=cover",
        },
        {
          name: "google-site-verification",
          content:
            "teGiqafS2T_CiCIZMK1fLF6-pIE4IV_Ptm0_z-2fV4o",
        },
        {
          name: "theme-color",
          content: "#0F2544",
        },
        {
          name: "apple-mobile-web-app-title",
          content: "Newton BC",
        },
        {
          name: "mobile-web-app-capable",
          content: "yes",
        },
        {
          title: "Newton Badminton Club Malang",
        },
        {
          name: "description",
          content:
            "Komunitas mabar bulutangkis di Kota Malang. Mabar No Pressure, Malang Semua Teman For Sure!",
        },
        {
          name: "author",
          content: "Newton Badminton Club Malang",
        },
        {
          property: "og:site_name",
          content: "Newton Badminton Club Malang",
        },
        {
          property: "og:type",
          content: "website",
        },
        {
          name: "twitter:card",
          content: "summary_large_image",
        },
        {
          name: "twitter:site",
          content: "@newtonbadminton",
        },
      ],

      links: [
        {
          rel: "preconnect",
          href: "https://fonts.googleapis.com",
        },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossOrigin: "anonymous",
        },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap",
        },
        {
          rel: "stylesheet",
          href: appCss,
        },
        {
          rel: "icon",
          href: "/favicon.png",
          type: "image/png",
        },
        {
          rel: "manifest",
          href: "/manifest.webmanifest",
        },
        {
          rel: "apple-touch-icon",
          href: "/apple-touch-icon.png",
        },
      ],
    }),

    shellComponent: RootShell,
    component: RootComponent,
    notFoundComponent: NotFoundComponent,
    errorComponent: ErrorComponent,
  });

// ======================================================
// ROOT HTML SHELL
// ======================================================

function RootShell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="id">
      <head>
        <HeadContent />

        <script>{`
          window.dataLayer = window.dataLayer || [];
          function gtag(){
            window.dataLayer.push(arguments);
          }
          gtag('js', new Date());
        `}</script>

        <script
          async
          src="https://www.googletagmanager.com/gtm.js?id=GTM-MCVVH27D"
        />
      </head>

      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// ======================================================
// AUTHENTICATION SYNC
// ======================================================

function AuthSync() {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const { data } = supabase.auth.onAuthStateChange(
      (event) => {
        if (
          event !== "SIGNED_IN" &&
          event !== "SIGNED_OUT" &&
          event !== "USER_UPDATED"
        ) {
          return;
        }

        // Jalankan di luar callback Supabase Auth.
        clearTimeout(timer);

        timer = setTimeout(() => {
          void router.invalidate();

          if (event !== "SIGNED_OUT") {
            void queryClient.invalidateQueries();
          }
        }, 0);
      }
    );

    return () => {
      clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, [router, queryClient]);

  return null;
}

// ======================================================
// NEWTON BC WEBSITE REALTIME SYNC
// SL-05 — WEBSITE REALTIME INTEGRATION
// ======================================================

function ScheduleRealtimeSync() {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    let disposed = false;
    let refreshing = false;
    let refreshAgain = false;

    let timer: ReturnType<typeof setTimeout> | undefined;

    const scheduleQueryKeys = new Set([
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

    const refreshData = async () => {
      if (disposed || !navigator.onLine) {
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
                  scheduleQueryKeys.has(key)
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

    const scheduleRefresh = () => {
      if (disposed) {
        return;
      }

      clearTimeout(timer);

      // Debounce agar perubahan beruntun tidak
      // menyebabkan request API berlebihan.
      timer = setTimeout(() => {
        void refreshData();
      }, 500);
    };

    const channelId =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

    // --------------------------------------------------
    // SUPABASE REALTIME CHANNEL
    // --------------------------------------------------

    const channel = supabase
      .channel(`newton-website-realtime-${channelId}`)

      // Jadwal Mabar:
      // Create, Update, Soft Delete, Restore,
      // Cancel, Complete, Archive, Unarchive.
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

      // Booking:
      // Pendaftaran, pembayaran, pembatalan,
      // perubahan kuota dan waiting list.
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

      // Notifikasi Pemain.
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

      .subscribe((status) => {
        if (disposed) {
          return;
        }

        if (status === "SUBSCRIBED") {
          console.info(
            "[Newton Realtime] Website terhubung."
          );

          scheduleRefresh();
        }

        if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT"
        ) {
          console.warn(
            "[Newton Realtime] Koneksi terganggu:",
            status
          );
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
    // BROWSER TAB VISIBILITY
    // --------------------------------------------------

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        scheduleRefresh();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    // --------------------------------------------------
    // FALLBACK POLLING
    // --------------------------------------------------
    // Menangani perubahan yang tidak diterima
    // melalui Realtime karena RLS atau koneksi.

    const interval = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine
      ) {
        scheduleRefresh();
      }
    }, 30000);

    // --------------------------------------------------
    // CLEANUP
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
        handleVisibility
      );

      void supabase.removeChannel(channel);
    };
  }, [router, queryClient]);

  return null;
}

// ======================================================
// ROOT WEBSITE COMPONENT
// ======================================================

function RootComponent() {
  useCartSync();

  useEffect(() => {
    void registerOfflineSupport();
  }, []);

  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>

        {/* Authentication Synchronization */}
        <AuthSync />

        {/* Newton BC Global Realtime Synchronization */}
        <ScheduleRealtimeSync />

        {/* Website Layout */}
        <div className="flex min-h-screen flex-col pb-safe lg:pb-0">
          <SiteHeader />

          <main className="flex-1">
            <Outlet />
          </main>

          <SiteFooter />
        </div>

        {/* Mobile Website Navigation */}
        <MobileTabBar />

        {/* Global Toast Notifications */}
        <Toaster
          position="top-center"
          richColors
        />

      </AuthProvider>
    </QueryClientProvider>
  );
}
