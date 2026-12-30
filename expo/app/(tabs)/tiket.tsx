import { isGoPaySimulation } from "@/lib/newton-config.runtime";
import { GoPayPayment } from "@/components/GoPayPayment";
import { listMobileBookings, type MobileBooking, type QrisMode } from "@/lib/mobile-bookings";
import { ProofUpload } from "@/components/TicketActions";
import { archived, paymentExpired } from "@/lib/ticket-state";
import { useTicketClock } from "@/lib/use-ticket-clock";
import { useCallback, useRef, useState } from "react";
import { Pressable } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { FlatList, RefreshControl, View } from "react-native";

import { LoadError, ScreenTitle, SkeletonRows } from "@/components/Screen";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getAppLinks } from "@/lib/api.gen";
import { formatRp, longDate, statusLabel } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/newton-auth";
import { useTabInsets } from "@/lib/tab-insets";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

type Booking = MobileBooking;

const SETTLED = new Set(["confirmed"]);
const CLOSED = new Set(["cancelled"]);

function TicketRow({
  booking,
  now,
  refresh,
  mode,
  fresh,
}: {
  booking: Booking;
  now: number;
  refresh: () => Promise<void>;
  mode: QrisMode | undefined;
  fresh: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const expired = paymentExpired(booking, now);
  const tone = SETTLED.has(booking.status)
    ? "bg-primary/15 text-primary"
    : expired || CLOSED.has(booking.status)
      ? "bg-muted text-muted-foreground"
      : "bg-[#F27405]/15 text-[#A64B00] dark:text-[#FFB066]";
  return (
    <View className="mx-margin mb-inset overflow-hidden rounded-card border border-border bg-card">
      <View className="gap-stack bg-[#0F2544] p-inset">
        <Text className="font-heading text-[12px] tracking-[2px] text-[#91EBE7]">
          NEWTON BC • MABAR SAYA
        </Text>
        <Text className="text-[17px] font-semibold leading-[22px] text-white">
          {booking.eventTitle ?? "Mabar"}
        </Text>
        {booking.eventStartsAt ? (
          <Text className="text-[15px] leading-[21px] text-[#D4E3F4]">
            {longDate(booking.eventStartsAt)}, {booking.eventTimeSlots}
          </Text>
        ) : null}
        {!!booking.eventVenue && (
          <Text className="text-[14px] text-[#D4E3F4]">{booking.eventVenue}</Text>
        )}
      </View>
      <View className="p-inset flex-row flex-wrap items-center justify-between gap-item">
        <Text
          className={cn(
            "overflow-hidden rounded-full px-item py-inline text-[13px] font-semibold",
            tone,
          )}
        >
          {booking.status === "waiting_list" && booking.waitlistPosition
            ? `Waiting list no. ${booking.waitlistPosition}`
            : expired
              ? "Pembayaran kedaluwarsa"
              : statusLabel(booking.status)}
        </Text>
        <Text className="text-[14px] font-heading text-foreground" selectable>
          {booking.code}
        </Text>
      </View>
      <View className="mx-inset border-t border-dashed border-border">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((v) => !v)}
          className="min-h-[56px] flex-row flex-wrap items-center justify-between gap-stack active:opacity-70"
        >
          <Text className="font-heading text-[19px]">{formatRp(booking.amount)}</Text>
          <Text className="text-[14px] font-semibold">
            {expanded ? "Tutup detail −" : "Lihat detail +"}
          </Text>
        </Pressable>
        {booking.status === "awaiting_payment" && booking.paymentMethod === "qris" && !archived(booking, now) && <GoPayPayment booking={booking} mode={mode} now={now} fresh={fresh} refresh={refresh} />}
        {!archived(booking, now) && booking.canUploadProof && !booking.proofUploadedAt ? (
          <View className="pb-item">
            <ProofUpload id={booking.id} refresh={refresh} />
          </View>
        ) : null}
        {booking.status === "pending_verification" && booking.paymentMethod === "qris" ? (
          <View className="gap-stack p-item">
            <Text>Bukti QRIS terkirim. Admin mencocokkan transaksi sebelum mengonfirmasi keikutsertaan.</Text>
            <Button variant="tinted" onPress={() => void refresh()}>Perbarui status pembayaran</Button>
          </View>
        ) : null}
        {booking.paymentMethod === "qris" && (expired || booking.status === "cancelled") ? (
          <View className="gap-stack p-item">
            <Text>Jika pembayaran sudah terlanjur dilakukan, jangan bayar lagi. Hubungi Admin dengan kode {booking.code} dan bukti pembayaran yang sudah menutupi data pribadi. Admin akan mencocokkan transaksi sebelum refund.</Text>
          </View>
        ) : null}
        {expanded && (
          <View className="gap-stack pb-inset">
            {booking.status === "confirmed" && !archived(booking, now) ? (
              <Text className="font-heading text-primary">Berhasil Join Mabar. Nama kamu masuk daftar Pemain; cukup sebutkan nama saat hadir.</Text>
            ) : null}
            {booking.eventId && !archived(booking, now) ? (
              <Button
                variant="tinted"
                onPress={() =>
                  router.push({ pathname: "/daftar/[id]", params: { id: booking.eventId! } })
                }
              >
                Detail mabar dan Pemain
              </Button>
            ) : null}
            <Text>Pemain • {booking.playerName}</Text>
            {!!booking.paymentMethod && <Text>Pembayaran • {booking.paymentMethod}</Text>}
            {!!booking.proofUploadedAt && (
              <Text>Bukti diunggah • {longDate(booking.proofUploadedAt)}</Text>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

export default function TiketScreen() {
  const { session, loading: sessionLoading } = useSession();
  return (
    <TicketList
      key={session?.user.id ?? "guest"}
      signedIn={!!session}
      sessionLoading={sessionLoading}
    />
  );
}
function TicketList({ signedIn, sessionLoading }: { signedIn: boolean; sessionLoading: boolean }) {
  const insets = useTabInsets();
  const now = useTicketClock();
  const { filter, eventId } = useLocalSearchParams<{ filter?: string; eventId?: string }>();
  const history = filter === "history";
  const { data, error, loading, refreshing, refresh, retry } = useApi(
    async () => {
      const [bookings, links] = await Promise.all([listMobileBookings(), getAppLinks()]);
      return { bookings: bookings.bookings, qrisMode: bookings.qrisMode, ticketsUrl: links.ticketsUrl };
    },
    "Mabar kamu",
    signedIn,
  );
  const bookings = data?.bookings ?? [];
  const pending = bookings.some(b => !archived(b, now) && ["awaiting_payment", "pending_verification"].includes(b.status));
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useFocusEffect(useCallback(() => {
    if (!signedIn || !pending) return;
    const timer = setInterval(() => void refreshRef.current(), 15000);
    return () => clearInterval(timer);
  }, [signedIn, pending]));
  const visible = bookings.filter((b) => archived(b, now) === history);
  if (eventId && !history)
    visible.sort((a, b) => Number(b.eventId === eventId) - Number(a.eventId === eventId));

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, insets]}
      key={(filter ?? "all") + (eventId ?? "")}
      data={signedIn ? visible : []}
      keyExtractor={(booking) => booking.id}
      refreshControl={
        signedIn ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined
      }
      renderItem={({ item }) => <TicketRow booking={item} now={now} refresh={retry} mode={data?.qrisMode} fresh={!error && !loading && !refreshing} />}
      ListHeaderComponent={
        <View>
          <ScreenTitle>Mabar Saya</ScreenTitle>
          {signedIn && bookings.length > 0 ? (
            <View className="mx-margin mb-inset flex-row gap-stack">
              {["Aktif", "Riwayat"].map((label, i) => {
                const selected = history === (i === 1);
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() =>
                      router.setParams({ filter: i === 1 ? "history" : "active", eventId: "" })
                    }
                    className={
                      selected
                        ? "min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#0F2544]"
                        : "min-h-[44px] flex-1 items-center justify-center rounded-full bg-secondary"
                    }
                  >
                    <Text
                      className={
                        selected ? "font-semibold text-white" : "font-semibold text-foreground"
                      }
                    >
                      {label} ({selected ? visible.length : bookings.length - visible.length})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {signedIn && bookings.length > 0 && !visible.length ? (
            <Text className="px-margin text-muted-foreground">
              {history ? "Belum ada riwayat Mabar." : "Belum ada pendaftaran aktif."}
            </Text>
          ) : null}
          {sessionLoading || (signedIn && loading) ? <SkeletonRows count={3} /> : null}
          {!sessionLoading && !signedIn ? (
            <View className="items-start gap-item px-margin">
              <Text className="text-[15px] leading-[21px] text-muted-foreground">
                Masuk dengan akun Newton BC untuk melihat pendaftaran Mabar dan status pembayarannya.
              </Text>
              <Button onPress={() => router.push("/masuk")}>Masuk</Button>
            </View>
          ) : null}
          {signedIn && error && bookings.length === 0 ? (
            <LoadError message={error} onRetry={retry} />
          ) : null}
          {signedIn && !loading && !error && bookings.length === 0 ? (
            <View className="items-start gap-item px-margin">
              <Text className="text-[15px] leading-[21px] text-muted-foreground">
                Belum ada pendaftaran. Mabar muncul di sini setelah kamu mendaftar.
              </Text>
              <Button onPress={() => router.navigate("/")}>Lihat jadwal</Button>
            </View>
          ) : null}
        </View>
      }
      ListFooterComponent={
        signedIn && data && visible.length > 0 && !history ? (
          <View className="gap-stack px-margin pt-item">
            <Text className="text-[14px] text-muted-foreground">
              {isGoPaySimulation ? "Pembayaran QRIS sedang dalam simulasi. Pembatalan dan oper slot tersedia di website klub." : "Pembatalan dan oper slot juga tersedia di website klub."}
            </Text>
            {!isGoPaySimulation && <Button
              variant="tinted"
              onPress={() => void WebBrowser.openBrowserAsync(data.ticketsUrl)}
            >
              Kelola Mabar di website ↗
            </Button>}
          </View>
        ) : undefined
      }
    />
  );
}

