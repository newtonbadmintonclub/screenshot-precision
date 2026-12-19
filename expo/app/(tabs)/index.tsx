import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { LoadError, SkeletonRows } from "@/components/Screen";
import { Text } from "@/components/ui/Text";
import { listEvents, type ListEventsOutput } from "@/lib/api.gen";
import { dayParts, formatRp, slotsLeft } from "@/lib/format";
import { readable } from "@/lib/layout";
import { sampleEvents, useSampleData } from "@/lib/sample-data";
import { symbolProps } from "@/lib/symbols";
import { useTabInsets } from "@/lib/tab-insets";
import { useThemeColors } from "@/lib/theme";
import { useApi } from "@/lib/use-api";

type ClubEvent = ListEventsOutput["events"][number];

const open = (event: ClubEvent) => router.push({ pathname: "/daftar/[id]", params: { id: event.id } });

function slotText(event: ClubEvent) {
  const { remaining, isFull } = slotsLeft(event.filled, event.quotaMax);
  return isFull ? "Penuh — waiting list" : `Sisa ${remaining} dari ${event.quotaMax} slot`;
}

/** The next session, as the club's match ticket. */
function NextSession({ event }: { event: ClubEvent }) {
  const date = dayParts(event.startsAt);
  const { share, isFull } = slotsLeft(event.filled, event.quotaMax);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${date.weekday} ${date.day} ${date.month}, ${slotText(event)}. Daftar`}
      onPress={() => open(event)}
      className="mx-margin rounded-hero bg-[#0F2544] p-margin active:opacity-90 dark:bg-[#10233F]"
    >
      <Text className="text-[13px] font-semibold text-[#7FD6DE]">{event.eventType}</Text>
      <Text className="mt-inline font-display text-[34px] leading-[40px] text-white">
        {date.weekday}, {date.day} {date.month}
      </Text>
      <Text className="mt-inline text-[17px] leading-[22px] text-white">{event.timeSlots}</Text>
      <Text className="text-[15px] leading-[21px] text-[#B6C6DA]">{event.venue}</Text>

      <View className="mt-margin h-[6px] overflow-hidden rounded-full bg-white/15">
        <View className="h-[6px] rounded-full bg-[#4FD1DC]" style={{ width: `${Math.max(4, share * 100)}%` }} />
      </View>
      <Text className="mt-stack text-[13px] text-[#B6C6DA]">{slotText(event)}</Text>

      <View className="mt-margin flex-row items-center justify-between gap-item">
        <Text className="font-heading text-[22px] text-white">{formatRp(event.price)}</Text>
        <View className="min-h-[48px] min-w-[132px] items-center justify-center rounded-control bg-[#F27405] px-margin">
          <Text className="font-heading text-[17px] text-[#0F2544]">{isFull ? "Waiting list" : "Daftar"}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function SessionRow({ event, last }: { event: ClubEvent; last: boolean }) {
  const colors = useThemeColors();
  const date = dayParts(event.startsAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${date.weekday} ${date.day} ${date.month}, ${slotText(event)}`}
      onPress={() => open(event)}
      className="min-h-[72px] flex-row items-center gap-inset px-margin active:bg-secondary"
    >
      <View className="w-[44px] items-center">
        <Text className="font-display text-[22px] leading-[26px] text-foreground">{date.day}</Text>
        <Text className="text-[13px] text-muted-foreground">{date.month}</Text>
      </View>
      <View className={last ? "flex-1 flex-row items-center py-item" : "flex-1 flex-row items-center border-b-hairline border-border py-item"}>
        <View className="flex-1">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{event.title}</Text>
          <Text className="text-[15px] leading-[21px] text-muted-foreground">
            {date.weekday}, {event.timeSlots}
          </Text>
          <Text className="text-[13px] text-muted-foreground">{slotText(event)}</Text>
        </View>
        <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
      </View>
    </Pressable>
  );
}

export default function JadwalScreen() {
  const insets = useTabInsets();
  const sample = useSampleData();
  const { data, error, loading, refreshing, refresh, retry } = useApi(sample ? sampleEvents : listEvents, "Jadwal mabar");
  // A screenshot link can switch sample data while this screen is already open.
  useEffect(() => {
    void retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample]);
  const events = data?.events ?? [];
  const [next, ...rest] = events;

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, insets]}
      data={rest}
      keyExtractor={(event) => event.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      renderItem={({ item, index }) => <SessionRow event={item} last={index === rest.length - 1} />}
      ListHeaderComponent={
        <View>
          <Text className="px-margin pb-stack font-display text-[13px] tracking-[2px] text-muted-foreground">NEWTON BC</Text>
          <Text accessibilityRole="header" className="px-margin pb-inset font-display text-[28px] leading-[34px] text-foreground">
            Mabar berikutnya
          </Text>
          {next ? <NextSession event={next} /> : null}
          {loading ? <SkeletonRows /> : null}
          {error && !next ? <LoadError message={error} onRetry={retry} /> : null}
          {!loading && !error && !next ? (
            <Text className="px-margin text-[15px] leading-[21px] text-muted-foreground">
              Belum ada jadwal mabar. Jadwal baru dari Admin muncul di sini.
            </Text>
          ) : null}
          {rest.length > 0 ? (
            <Text accessibilityRole="header" className="px-margin pb-item pt-group font-heading text-[17px] text-foreground">
              Jadwal lainnya
            </Text>
          ) : null}
        </View>
      }
    />
  );
}
