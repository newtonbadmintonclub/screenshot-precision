
import { useEffect, useRef } from "react";
import { useSession } from "@/lib/newton-auth";
import { activeByEvent } from "@/lib/ticket-state";
import { useTicketClock } from "@/lib/use-ticket-clock";
import { subscribeScheduleUpdates } from "@/lib/schedule-sync";

import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";

import {
  StyleSheet,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from "react-native";

import {
  LoadError,
  SkeletonRows,
} from "@/components/Screen";

import { Text } from "@/components/ui/Text";
import { NotificationBell } from "@/components/NotificationBell";

import {
  getMyProfile,
  listMyBookings,
  listEvents,
  type ListEventsOutput,
} from "@/lib/api.gen";

import {
  statusLabel,
  dayParts,
  formatRp,
  slotsLeft,
} from "@/lib/format";

import { readable } from "@/lib/layout";

import {
  sampleEvents,
  useSampleData,
} from "@/lib/sample-data";

import { symbolProps } from "@/lib/symbols";
import { useTabInsets } from "@/lib/tab-insets";
import { useThemeColors } from "@/lib/theme";
import { useApi } from "@/lib/use-api";

// ======================================================
// NEWTON BC — EVENT TYPES
// ======================================================

type ClubEvent =
  ListEventsOutput["events"][number];

type EventProps = {
  event: ClubEvent;
  status?: string;
};

// ======================================================
// EVENT NAVIGATION
// ======================================================

const open = (
  event: ClubEvent,
  status?: string
) =>
  status
    ? router.navigate({
        pathname: "/tiket",
        params: {
          eventId: event.id,
          filter: "active",
        },
      })
    : router.push({
        pathname: "/daftar/[id]",
        params: {
          id: event.id,
        },
      });

// ======================================================
// EVENT QUOTA
// ======================================================

function slotText(event: ClubEvent) {
  const { remaining, isFull } = slotsLeft(
    event.filled,
    event.quotaMax
  );

  return isFull
    ? "Penuh — waiting list"
    : `Sisa ${remaining} dari ${event.quotaMax} slot`;
}

// ======================================================
// FEATURED NEXT SESSION
// ======================================================

function NextSession({
  event,
  status,
}: EventProps) {
  const date = dayParts(event.startsAt);

  const { share, isFull } = slotsLeft(
    event.filled,
    event.quotaMax
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${date.weekday} ${date.day} ${date.month}, ${
        status
          ? statusLabel(status) + ". Lihat tiket"
          : slotText(event)
      }`}
      onPress={() => open(event, status)}
      className="mx-margin overflow-hidden rounded-hero bg-[#0F2544] p-margin active:opacity-90 dark:bg-[#10233F]"
    >
      <Image
        source={require("../../assets/hero-smash.webp")}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top center"
        accessible={false}
      />

      <LinearGradient
        style={StyleSheet.absoluteFill}
        colors={[
          "#071d36ee",
          "#071d3644",
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
      />

      <LinearGradient
        style={StyleSheet.absoluteFill}
        colors={[
          "transparent",
          "#091f39",
          "#091f39",
        ]}
        locations={[0, 0.68, 1]}
      />

      <Text className="self-start rounded-full bg-[#91EBE7] px-item py-inline text-[13px] font-semibold text-[#0F2544]">
        {event.eventType}
      </Text>

      <Text className="mt-item text-[15px] font-semibold text-white">
        {event.title}
      </Text>

      <Text className="mt-inline font-display text-[29px] leading-[40px] text-white">
        {date.weekday}, {date.day} {date.month}
      </Text>

      <Text className="mt-inline text-[17px] leading-[22px] text-white">
        {event.timeSlots}
      </Text>

      <Text className="text-[15px] leading-[21px] text-[#B6C6DA]">
        {event.venue}
      </Text>

      {/* EVENT CAPACITY */}

      <View className="mt-margin h-[6px] overflow-hidden rounded-full bg-white/15">
        <View
          className="h-[6px] rounded-full bg-[#4FD1DC]"
          style={{
            width: `${Math.min(
              100,
              Math.max(0, share * 100)
            )}%`,
          }}
        />
      </View>

      <Text className="mt-stack text-[13px] text-[#B6C6DA]">
        {status
          ? statusLabel(status)
          : slotText(event)}
      </Text>

      {/* PRICE AND BOOKING ACTION */}

      <View className="mt-margin flex-row flex-wrap items-center justify-between gap-item">

        <Text className="font-heading text-[22px] text-white">
          {formatRp(event.price)}
        </Text>

        <View className="min-h-[48px] min-w-[108px] items-center justify-center rounded-control bg-[#F27405] px-margin">

          <Text className="font-heading text-[17px] text-[#0F2544]">
            {status
              ? "Lihat tiket"
              : isFull
                ? "Waiting list"
                : "Daftar"}
          </Text>

        </View>

      </View>
    </Pressable>
  );
}

// ======================================================
// SCHEDULE LIST ITEM
// ======================================================

function SessionRow({
  event,
  status,
}: EventProps) {
  const colors = useThemeColors();
  const date = dayParts(event.startsAt);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${date.weekday} ${date.day} ${date.month}, ${
        status
          ? statusLabel(status) + ". Lihat tiket"
          : slotText(event)
      }`}
      onPress={() => open(event, status)}
      className="min-h-[72px] flex-row items-center mx-margin gap-item rounded-card border border-border bg-card p-item mb-item active:bg-secondary"
    >

      {/* EVENT DATE */}

      <View className="w-[52px] items-center rounded-control bg-secondary py-stack">

        <Text className="font-display text-[22px] leading-[26px] text-foreground">
          {date.day}
        </Text>

        <Text className="text-[13px] text-muted-foreground">
          {date.month}
        </Text>

      </View>

      {/* EVENT INFORMATION */}

      <View className="flex-1 flex-row items-center">

        <View className="flex-1">

          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">
            {event.title}
          </Text>

          <Text className="text-[15px] leading-[21px] text-muted-foreground">
            {date.weekday}, {event.timeSlots}
          </Text>

          <Text className="text-[13px] text-muted-foreground">
            {event.venue}
          </Text>

          <Text className="mt-stack text-[13px] font-semibold text-foreground">
            {status
              ? statusLabel(status) + " · Lihat tiket"
              : slotText(event)}
          </Text>

        </View>

        <SymbolView
          {...symbolProps("chevron.right")}
          size={16}
          tintColor={colors.mutedForeground}
        />

      </View>
    </Pressable>
  );
}

// ======================================================
// AUTHENTICATED SCHEDULE SCREEN
// ======================================================

export default function JadwalScreen() {
  const sample = useSampleData();

  const { session, loading } =
    useSession();

  if (loading && !sample) {
    return <SkeletonRows />;
  }

  const userId = sample
    ? undefined
    : session?.user.id;

  return (
    <Schedule
      key={
        sample
          ? "sample"
          : (userId ?? "guest")
      }
      sample={sample}
      signedIn={!!userId}
    />
  );
}

// ======================================================
// MAIN SCHEDULE SCREEN
// ======================================================

function Schedule({
  sample,
  signedIn,
}: {
  sample: boolean;
  signedIn: boolean;
}) {
  const insets = useTabInsets();
  const now = useTicketClock();

  // --------------------------------------------------
  // PLAYER PROFILE
  // --------------------------------------------------

  const profile = useApi(
    getMyProfile,
    "Profil",
    signedIn
  );

  const first =
    profile.data?.fullName
      .trim()
      .split(/\s+/)[0];

  // --------------------------------------------------
  // PLAYER BOOKINGS
  // --------------------------------------------------

  const tickets = useApi(
    listMyBookings,
    "Tiket kamu",
    signedIn
  );

  const byEvent = activeByEvent(
    tickets.data?.bookings ?? [],
    now
  );

  // --------------------------------------------------
  // PUBLIC SCHEDULE API
  // --------------------------------------------------

  const {
    data,
    error,
    loading,
    refreshing,
    refresh,
    retry,
  } = useApi(
    sample ? sampleEvents : listEvents,
    "Jadwal mabar"
  );

  // ====================================================
  // REALTIME REFRESH CALLBACK
  // ====================================================

  const refreshRef = useRef(
    async (): Promise<void> => {}
  );

  useEffect(() => {
    refreshRef.current = async () => {
      const requests = [
        Promise.resolve().then(
          () => refresh()
        ),
      ];

      if (signedIn && !sample) {
        requests.push(
          Promise.resolve().then(
            () => tickets.refresh()
          )
        );
      }

      await Promise.allSettled(requests);
    };
  }, [
    refresh,
    tickets.refresh,
    signedIn,
    sample,
  ]);

  // ====================================================
  // REALTIME SCHEDULE SUBSCRIPTION
  // ====================================================

  useEffect(() => {
    if (sample) return;

    const unsubscribe =
      subscribeScheduleUpdates(
        () => refreshRef.current()
      );

    return unsubscribe;
  }, [sample]);

  // --------------------------------------------------
  // SCHEDULE DATA
  // --------------------------------------------------

  const waitingForTickets =
    signedIn && !tickets.data;

  const events = data?.events ?? [];

  const [next, ...rest] = events;

  // ====================================================
  // MOBILE SCHEDULE INTERFACE
  // ====================================================

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        readable,
        insets,
      ]}
      data={
        waitingForTickets
          ? []
          : rest
      }
      keyExtractor={(event) => event.id}

      refreshControl={
        <RefreshControl
          refreshing={
            refreshing ||
            tickets.refreshing
          }
          onRefresh={() => {
            void refreshRef.current();
          }}
        />
      }

      renderItem={({ item }) => (
        <SessionRow
          event={item}
          status={
            byEvent.get(item.id)?.status
          }
        />
      )}

      ListHeaderComponent={
        <View>

          {/* ==========================================
              PLAYER GREETING
          ========================================== */}

          <View className="mx-margin mb-margin flex-row items-center gap-item">

            <Image
              source={require("../../assets/icon.png")}
              style={{
                width: 54,
                height: 54,
                borderRadius: 16,
              }}
            />

            <View className="flex-1">

              <Text
                className="font-heading text-[18px]"
                numberOfLines={1}
              >
                {first
                  ? "Halo, " + first + "!"
                  : "Newton BC"}
              </Text>

              <Text
                className="text-[13px] text-muted-foreground"
                numberOfLines={1}
              >
                {first
                  ? "Newton BC • Malang"
                  : "Badminton Club • Malang"}
              </Text>

            </View>

            {/* REALTIME NOTIFICATION BELL */}

            {signedIn && !sample ? (
              <NotificationBell />
            ) : null}

            {/* PLAYER ACCOUNT */}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buka akun"
              onPress={() =>
                router.navigate("/akun")
              }
              className="size-[46px] items-center justify-center rounded-full bg-[#0F2544] active:opacity-80"
            >
              <SymbolView
                {...symbolProps("person")}
                size={22}
                tintColor="#91EBE7"
              />
            </Pressable>

          </View>

          {/* ==========================================
              NEXT MABAR
          ========================================== */}

          <Text
            accessibilityRole="header"
            className="px-margin pb-item font-display text-[26px]"
          >
            Mabar berikutnya
          </Text>

          {/* BOOKING ERROR */}

          {signedIn && tickets.error ? (
            <LoadError
              message={tickets.error}
              onRetry={tickets.retry}
            />
          ) : null}

          {/* FEATURED SESSION */}

          {waitingForTickets ? (
            tickets.error || loading
              ? null
              : <SkeletonRows count={1} />
          ) : next ? (
            <NextSession
              event={next}
              status={
                byEvent.get(next.id)?.status
              }
            />
          ) : null}

          {/* LOADING STATE */}

          {loading ? (
            <SkeletonRows />
          ) : null}

          {/* SCHEDULE ERROR */}

          {error ? (
            <LoadError
              message={error}
              onRetry={retry}
            />
          ) : null}

          {/* EMPTY SCHEDULE */}

          {!loading && !error && !next ? (
            <Text className="px-margin text-[15px] leading-[21px] text-muted-foreground">
              Belum ada jadwal mabar. Jadwal baru dari Admin muncul di sini.
            </Text>
          ) : null}

          {/* OTHER SCHEDULES */}

          {!waitingForTickets &&
          rest.length > 0 ? (
            <Text
              accessibilityRole="header"
              className="px-margin pb-item pt-group font-heading text-[17px] text-foreground"
            >
              Jadwal lainnya
            </Text>
          ) : null}

        </View>
      }
    />
  );
}
