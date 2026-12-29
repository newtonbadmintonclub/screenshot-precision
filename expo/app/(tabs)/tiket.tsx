
import { ProofUpload, TicketQR } from "@/components/TicketActions";
import { archived, paymentExpired } from "@/lib/ticket-state";
import { useTicketClock } from "@/lib/use-ticket-clock";
import { subscribeScheduleUpdates } from "@/lib/schedule-sync";
import { useEffect, useRef, useState } from "react";

import {
  Pressable,
  FlatList,
  RefreshControl,
  View,
} from "react-native";

import * as WebBrowser from "expo-web-browser";
import { useLocalSearchParams, router } from "expo-router";

import {
  LoadError,
  ScreenTitle,
  SkeletonRows,
} from "@/components/Screen";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

import {
  getAppLinks,
  listMyBookings,
  type ListMyBookingsOutput,
} from "@/lib/api.gen";

import {
  formatRp,
  longDate,
  statusLabel,
} from "@/lib/format";

import { readable } from "@/lib/layout";
import { useSession } from "@/lib/newton-auth";
import { useTabInsets } from "@/lib/tab-insets";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

// ======================================================
// NEWTON BC TICKET TYPES
// ======================================================

type Booking =
  ListMyBookingsOutput["bookings"][number];

const SETTLED = new Set(["confirmed"]);
const CLOSED = new Set(["cancelled"]);

// ======================================================
// TICKET CARD
// ======================================================

function TicketRow({
  booking,
  now,
  refresh,
  validating,
}: {
  booking: Booking;
  now: number;
  refresh: () => Promise<void>;
  validating: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const expired = paymentExpired(booking, now);
  const isArchived = archived(booking, now);
  const isCancelled = CLOSED.has(booking.status);

  const canShowQR =
    booking.status === "confirmed" &&
    !isArchived &&
    !validating;

  const canUploadProof =
    !isArchived &&
    !isCancelled &&
    !validating &&
    booking.canUploadProof &&
    !booking.proofUploadedAt;

  const tone = SETTLED.has(booking.status)
    ? "bg-primary/15 text-primary"
    : expired || isCancelled
      ? "bg-muted text-muted-foreground"
      : "bg-[#F27405]/15 text-[#A64B00] dark:text-[#FFB066]";

  return (
    <View className="mx-margin mb-inset overflow-hidden rounded-card border border-border bg-card">

      {/* Ticket Header */}

      <View className="gap-stack bg-[#0F2544] p-inset">

        <Text className="font-heading text-[12px] tracking-[2px] text-[#91EBE7]">
          NEWTON BC • TIKET MABAR
        </Text>

        <Text className="text-[17px] font-semibold leading-[22px] text-white">
          {booking.eventTitle ?? "Mabar"}
        </Text>

        {booking.eventStartsAt ? (
          <Text className="text-[15px] leading-[21px] text-[#D4E3F4]">
            {longDate(booking.eventStartsAt)},{" "}
            {booking.eventTimeSlots}
          </Text>
        ) : null}

        {!!booking.eventVenue && (
          <Text className="text-[14px] text-[#D4E3F4]">
            {booking.eventVenue}
          </Text>
        )}

      </View>

      {/* Ticket Status */}

      <View className="p-inset flex-row flex-wrap items-center justify-between gap-item">

        <Text
          className={cn(
            "overflow-hidden rounded-full px-item py-inline text-[13px] font-semibold",
            tone,
          )}
        >
          {booking.status === "waiting_list" &&
          booking.waitlistPosition
            ? `Waiting list no. ${booking.waitlistPosition}`
            : expired
              ? "Pembayaran kedaluwarsa"
              : statusLabel(booking.status)}
        </Text>

        <Text
          className="text-[14px] font-heading text-foreground"
          selectable
        >
          {booking.code}
        </Text>

      </View>

      {/* Cancelled Booking Information */}

      {isCancelled ? (
        <View className="mx-inset mb-item rounded-control bg-muted p-item">
          <Text className="font-semibold text-[14px]">
            Tiket dibatalkan
          </Text>

          <Text className="mt-stack text-[13px] text-muted-foreground">
            Tiket ini tidak dapat digunakan untuk
            absensi atau pembayaran. Hubungi Admin
            jika membutuhkan informasi pengembalian dana.
          </Text>
        </View>
      ) : null}

      {/* Ticket Validation */}

      {validating && !isArchived ? (
        <View className="mx-inset mb-item rounded-control bg-secondary p-item">
          <Text className="text-[13px] text-muted-foreground">
            Status tiket perlu diverifikasi.
            QR Code dan pembayaran dinonaktifkan sementara.
          </Text>
        </View>
      ) : null}

      {/* Ticket Details */}

      <View className="mx-inset border-t border-dashed border-border">

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((v) => !v)}
          className="min-h-[56px] flex-row flex-wrap items-center justify-between gap-stack active:opacity-70"
        >

          <Text className="font-heading text-[19px]">
            {formatRp(booking.amount)}
          </Text>

          <Text className="text-[14px] font-semibold">
            {expanded
              ? "Tutup detail −"
              : "Lihat detail +"}
          </Text>

        </Pressable>

        {/* Payment Proof */}

        {canUploadProof ? (
          <View className="pb-item">
            <ProofUpload
              id={booking.id}
              refresh={refresh}
            />
          </View>
        ) : null}

        {expanded && (
          <View className="gap-stack pb-inset">

            {/* Active Ticket QR */}

            {canShowQR ? (
              <TicketQR code={booking.code} />
            ) : null}

            {/* Event Details */}

            {booking.eventId &&
            !isArchived &&
            !validating ? (
              <Button
                variant="tinted"
                onPress={() =>
                  router.push({
                    pathname: "/daftar/[id]",
                    params: {
                      id: booking.eventId!,
                    },
                  })
                }
              >
                Detail mabar dan Pemain
              </Button>
            ) : null}

            <Text>
              Pemain • {booking.playerName}
            </Text>

            {!!booking.paymentMethod && (
              <Text>
                Pembayaran • {booking.paymentMethod}
              </Text>
            )}

            {!!booking.proofUploadedAt && (
              <Text>
                Bukti diunggah •{" "}
                {longDate(booking.proofUploadedAt)}
              </Text>
            )}

          </View>
        )}

      </View>
    </View>
  );
}

// ======================================================
// AUTHENTICATED TICKET SCREEN
// ======================================================

export default function TiketScreen() {
  const {
    session,
    loading: sessionLoading,
  } = useSession();

  return (
    <TicketList
      key={session?.user.id ?? "guest"}
      signedIn={!!session}
      sessionLoading={sessionLoading}
    />
  );
}

// ======================================================
// TICKET LIST
// ======================================================

function TicketList({
  signedIn,
  sessionLoading,
}: {
  signedIn: boolean;
  sessionLoading: boolean;
}) {
  const insets = useTabInsets();
  const now = useTicketClock();

  const { filter, eventId } =
    useLocalSearchParams<{
      filter?: string;
      eventId?: string;
    }>();

  const history = filter === "history";

  // --------------------------------------------------
  // LOAD BOOKINGS FROM NEWTON API
  // --------------------------------------------------

  const {
    data,
    error,
    loading,
    refreshing,
    refresh,
    retry,
  } = useApi(
    async () => {
      const [bookings, links] =
        await Promise.all([
          listMyBookings(),
          getAppLinks(),
        ]);

      return {
        bookings: bookings.bookings,
        ticketsUrl: links.ticketsUrl,
      };
    },
    "Tiket kamu",
    signedIn,
  );

  // ====================================================
  // SL-06.8 — REALTIME TICKET REFRESH
  // ====================================================

  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    if (!signedIn || sessionLoading) {
      return;
    }

    return subscribeScheduleUpdates(
      () => refreshRef.current()
    );
  }, [signedIn, sessionLoading]);

  // --------------------------------------------------
  // TICKET VALIDATION
  // --------------------------------------------------

  const validating =
    sessionLoading ||
    loading ||
    refreshing ||
    Boolean(error);

  // --------------------------------------------------
  // ACTIVE & HISTORY FILTER
  // --------------------------------------------------

  const bookings = data?.bookings ?? [];

  const visible = bookings.filter(
    (booking) =>
      archived(booking, now) === history
  );

  if (eventId && !history) {
    visible.sort(
      (a, b) =>
        Number(b.eventId === eventId) -
        Number(a.eventId === eventId)
    );
  }

  // --------------------------------------------------
  // TICKET INTERFACE
  // --------------------------------------------------

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        readable,
        insets,
      ]}
      key={(filter ?? "all") + (eventId ?? "")}
      data={signedIn ? visible : []}
      keyExtractor={(booking) => booking.id}
      extraData={validating}

      refreshControl={
        signedIn ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
          />
        ) : undefined
      }

      renderItem={({ item }) => (
        <TicketRow
          booking={item}
          now={now}
          refresh={refresh}
          validating={validating}
        />
      )}

      ListHeaderComponent={
        <View>

          <ScreenTitle>Tiket saya</ScreenTitle>

          {/* Active & History Tabs */}

          {signedIn && bookings.length > 0 ? (
            <View className="mx-margin mb-inset flex-row gap-stack">

              {["Aktif", "Riwayat"].map(
                (label, i) => {
                  const selected =
                    history === (i === 1);

                  return (
                    <Pressable
                      key={label}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected,
                      }}
                      onPress={() =>
                        router.setParams({
                          filter:
                            i === 1
                              ? "history"
                              : "active",
                          eventId: "",
                        })
                      }
                      className={
                        selected
                          ? "min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#0F2544]"
                          : "min-h-[44px] flex-1 items-center justify-center rounded-full bg-secondary"
                      }
                    >

                      <Text
                        className={
                          selected
                            ? "font-semibold text-white"
                            : "font-semibold text-foreground"
                        }
                      >
                        {label} (
                        {selected
                          ? visible.length
                          : bookings.length -
                            visible.length}
                        )
                      </Text>

                    </Pressable>
                  );
                }
              )}

            </View>
          ) : null}

          {/* Realtime Refresh Status */}

          {signedIn &&
          refreshing &&
          bookings.length > 0 ? (
            <View className="mx-margin mb-item rounded-control bg-secondary p-item">
              <Text className="text-[13px] text-muted-foreground">
                Memperbarui status tiket...
              </Text>
            </View>
          ) : null}

          {/* Cached Data Error */}

          {signedIn &&
          error &&
          bookings.length > 0 ? (
            <View className="mx-margin mb-item">
              <LoadError
                message={error}
                onRetry={refresh}
              />
              <Text className="mt-stack text-[13px] text-muted-foreground">
                Data terakhir masih ditampilkan.
                Perbarui tiket sebelum menggunakannya.
              </Text>
            </View>
          ) : null}

          {/* Empty Active / History */}

          {signedIn &&
          bookings.length > 0 &&
          !visible.length ? (
            <Text className="px-margin text-muted-foreground">
              {history
                ? "Belum ada riwayat tiket."
                : "Belum ada tiket aktif."}
            </Text>
          ) : null}

          {/* Loading */}

          {sessionLoading ||
          (signedIn && loading) ? (
            <SkeletonRows count={3} />
          ) : null}

          {/* Guest */}

          {!sessionLoading && !signedIn ? (
            <View className="items-start gap-item px-margin">

              <Text className="text-[15px] leading-[21px] text-muted-foreground">
                Masuk dengan akun Newton BC untuk
                melihat tiket mabar dan status
                pembayarannya.
              </Text>

              <Button
                onPress={() =>
                  router.push("/masuk")
                }
              >
                Masuk
              </Button>

            </View>
          ) : null}

          {/* API Error */}

          {signedIn &&
          error &&
          bookings.length === 0 ? (
            <LoadError
              message={error}
              onRetry={retry}
            />
          ) : null}

          {/* No Tickets */}

          {signedIn &&
          !loading &&
          !error &&
          bookings.length === 0 ? (
            <View className="items-start gap-item px-margin">

              <Text className="text-[15px] leading-[21px] text-muted-foreground">
                Belum ada tiket. Tiket muncul di sini
                setelah kamu daftar mabar.
              </Text>

              <Button
                onPress={() =>
                  router.navigate("/")
                }
              >
                Lihat jadwal
              </Button>

            </View>
          ) : null}

        </View>
      }

      ListFooterComponent={
        signedIn &&
        data &&
        visible.length > 0 &&
        !history &&
        !validating ? (
          <View className="gap-stack px-margin pt-item">

            <Text className="text-[14px] text-muted-foreground">
              Pembayaran QRIS, pembatalan, dan oper
              slot tersedia di website klub.
            </Text>

            <Button
              variant="tinted"
              onPress={() =>
                void WebBrowser.openBrowserAsync(
                  data.ticketsUrl
                )
              }
            >
              Kelola tiket di website ↗
            </Button>

          </View>
        ) : undefined
      }
    />
  );
}
