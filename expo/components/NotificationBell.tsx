
import { useCallback, useRef } from "react";
import { AppState, Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";

import { Text } from "./ui/Text";
import { getPlayerInbox } from "@/lib/api.gen";
import { useApi } from "@/lib/use-api";
import { symbolProps } from "@/lib/symbols";
import {
  useSession,
  watchPlayerUpdates,
} from "@/lib/newton-auth";

export function NotificationBell() {
  const { session, loading } = useSession();

  if (loading || !session) return null;

  return (
    <NotificationBellContent
      key={session.user.id}
      userId={session.user.id}
    />
  );
}

function NotificationBellContent({
  userId,
}: {
  userId: string;
}) {
  const { data, error, refresh } = useApi(
    getPlayerInbox,
    "Notifikasi"
  );

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useFocusEffect(
    useCallback(() => {
      let disposed = false;

      let timer:
        | ReturnType<typeof setTimeout>
        | undefined;

      const run = () => {
        if (
          !disposed &&
          AppState.currentState === "active"
        ) {
          void refreshRef.current();
        }
      };

      const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(run, 500);
      };

      const stop = watchPlayerUpdates(
        userId,
        schedule
      );

      const resume = AppState.addEventListener(
        "change",
        (state) => {
          if (state === "active") schedule();
        }
      );

      const interval = setInterval(
        run,
        30000
      );

      return () => {
        disposed = true;
        clearTimeout(timer);
        clearInterval(interval);
        resume.remove();
        stop?.();
      };
    }, [userId])
  );

  const unread = error
    ? 0
    : (data?.items ?? []).filter(
        (item) => !item.is_read
      ).length;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unread > 0
          ? `Notifikasi, ${unread} belum dibaca`
          : "Buka notifikasi"
      }
      onPress={() => router.push("/notifikasi")}
      className="relative size-[46px] items-center justify-center rounded-full border border-border bg-card active:opacity-80"
    >
      <SymbolView
        {...symbolProps("bell")}
        size={23}
        tintColor="#0E9AA7"
      />

      {unread > 0 && (
        <View className="absolute -right-1 -top-1 min-h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#F27405] px-[4px]">
          <Text className="text-[10px] font-semibold text-[#0F2544]">
            {unread > 99 ? "99+" : unread}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
