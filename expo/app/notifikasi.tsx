
import { PlayerInbox } from "@/components/PlayerActivity";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { SkeletonRows } from "@/components/Screen";

import { useSession } from "@/lib/newton-auth";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

import { router } from "expo-router";
import { ScrollView, View } from "react-native";

export default function NotifikasiScreen() {
  const { session, loading } =
    useSession();

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        readable,
        {
          padding: space.margin,
          gap: space.item,
        },
      ]}
    >

      <Text className="text-[12px] font-semibold tracking-[2px] text-primary">
        NEWTON BADMINTON CLUB
      </Text>

      <Text
        accessibilityRole="header"
        className="font-display text-[28px] leading-[34px] text-foreground"
      >
        Pusat Notifikasi
      </Text>

      <Text className="text-[15px] leading-[21px] text-muted-foreground">
        Informasi jadwal mabar, booking,
        pembayaran, waiting list dan
        pengumuman terbaru klub.
      </Text>

      {loading ? (
        <SkeletonRows count={3} />

      ) : session ? (

        <PlayerInbox
          key={session.user.id}
          standalone
        />

      ) : (

        <View className="gap-item rounded-card bg-card p-inset">

          <Text className="font-heading text-[17px]">
            Masuk ke akun kamu
          </Text>

          <Text className="text-muted-foreground">
            Masuk untuk melihat notifikasi
            pribadi Pemain Newton BC.
          </Text>

          <Button
            onPress={() =>
              router.push("/masuk")
            }
          >
            Masuk
          </Button>

        </View>

      )}

    </ScrollView>
  );
}
