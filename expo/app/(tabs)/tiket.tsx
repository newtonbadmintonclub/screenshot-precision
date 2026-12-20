import { useState } from "react";
import { Pressable } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { FlatList, RefreshControl, View } from "react-native";

import { LoadError, ScreenTitle, SkeletonRows } from "@/components/Screen";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getAppLinks, listMyBookings, type ListMyBookingsOutput } from "@/lib/api.gen";
import { formatRp, longDate, statusLabel } from "@/lib/format";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/newton-auth";
import { useTabInsets } from "@/lib/tab-insets";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

type Booking = ListMyBookingsOutput["bookings"][number];

const SETTLED = new Set(["confirmed"]);
const CLOSED = new Set(["cancelled"]);

function TicketRow({ booking }: { booking: Booking }) {
  const [expanded, setExpanded] = useState(false);
  const tone = SETTLED.has(booking.status)
    ? "bg-primary/15 text-primary"
    : CLOSED.has(booking.status)
      ? "bg-muted text-muted-foreground"
      : "bg-[#F27405]/15 text-[#A64B00] dark:text-[#FFB066]";
  return (
    <View className="mx-margin mb-inset overflow-hidden rounded-card border border-border bg-card">
      <View className="gap-stack bg-[#0F2544] p-inset">
        <Text className="font-heading text-[12px] tracking-[2px] text-[#91EBE7]">
          NEWTON BC • TIKET MABAR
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
        {expanded && (
          <View className="gap-stack pb-inset">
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
  const insets = useTabInsets();
  const { session, loading: sessionLoading } = useSession();
  const signedIn = Boolean(session);
  const { data, error, loading, refreshing, refresh, retry } = useApi(
    async () => {
      const [bookings, links] = await Promise.all([listMyBookings(), getAppLinks()]);
      return { bookings: bookings.bookings, ticketsUrl: links.ticketsUrl };
    },
    "Tiket kamu",
    signedIn,
  );
  const bookings = data?.bookings ?? [];

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, insets]}
      data={signedIn ? bookings : []}
      keyExtractor={(booking) => booking.id}
      refreshControl={
        signedIn ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined
      }
      renderItem={({ item }) => <TicketRow booking={item} />}
      ListHeaderComponent={
        <View>
          <ScreenTitle>Tiket saya</ScreenTitle>
          {sessionLoading || (signedIn && loading) ? <SkeletonRows count={3} /> : null}
          {!sessionLoading && !signedIn ? (
            <View className="items-start gap-item px-margin">
              <Text className="text-[15px] leading-[21px] text-muted-foreground">
                Masuk dengan akun Newton BC untuk melihat tiket mabar dan status pembayarannya.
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
                Belum ada tiket. Tiket muncul di sini setelah kamu daftar mabar.
              </Text>
              <Button onPress={() => router.navigate("/")}>Lihat jadwal</Button>
            </View>
          ) : null}
        </View>
      }
      ListFooterComponent={
        signedIn && data && bookings.length > 0 ? (
          <View className="gap-stack px-margin pt-item">
            <Text className="text-[14px] text-muted-foreground">
              Pembayaran QRIS, pembatalan, dan oper slot tersedia di website klub.
            </Text>
            <Button
              variant="tinted"
              onPress={() => void WebBrowser.openBrowserAsync(data.ticketsUrl)}
            >
              Kelola tiket di website ↗
            </Button>
          </View>
        ) : undefined
      }
    />
  );
}
