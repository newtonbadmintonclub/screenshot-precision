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

function TicketRow({ booking, last }: { booking: Booking; last: boolean }) {
  const tone = SETTLED.has(booking.status)
    ? "bg-primary/15 text-primary"
    : CLOSED.has(booking.status)
      ? "bg-muted text-muted-foreground"
      : "bg-[#F27405]/15 text-[#A64B00] dark:text-[#FFB066]";
  return (
    <View className={cn("gap-inline px-margin py-inset", !last && "border-b-hairline border-border")}>
      <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{booking.eventTitle ?? "Mabar"}</Text>
      {booking.eventStartsAt ? (
        <Text className="text-[15px] leading-[21px] text-muted-foreground">
          {longDate(booking.eventStartsAt)}, {booking.eventTimeSlots}
        </Text>
      ) : null}
      <View className="mt-stack flex-row items-center justify-between gap-item">
        <Text className={cn("overflow-hidden rounded-full px-item py-inline text-[13px] font-semibold", tone)}>
          {booking.status === "waiting_list" && booking.waitlistPosition
            ? `Waiting list no. ${booking.waitlistPosition}`
            : statusLabel(booking.status)}
        </Text>
        <Text className="text-[13px] text-muted-foreground" selectable>
          {booking.code}
        </Text>
      </View>
      <Text className="text-[13px] text-muted-foreground">{formatRp(booking.amount)}</Text>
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
      refreshControl={signedIn ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}
      renderItem={({ item, index }) => <TicketRow booking={item} last={index === bookings.length - 1} />}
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
          {signedIn && error && bookings.length === 0 ? <LoadError message={error} onRetry={retry} /> : null}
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
          <View className="items-start px-margin pt-group">
            <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(data.ticketsUrl)}>
              Bayar QRIS, batal, atau oper slot di website
            </Button>
          </View>
        ) : undefined
      }
    />
  );
}
