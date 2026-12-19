import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";

import { LoadError, ScreenTitle, SkeletonRows } from "@/components/Screen";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, deleteMyAccount, getAppLinks, getMyProfile } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { signOut, useSession } from "@/lib/newton-auth";
import { useTabInsets } from "@/lib/tab-insets";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

function Row({ label, onPress, last, destructive }: { label: string; onPress: () => void; last?: boolean; destructive?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[48px] justify-center px-margin active:bg-secondary">
      <View className={cn("min-h-[48px] justify-center", !last && "border-b-hairline border-border")}>
        <Text className={cn("text-[17px]", destructive ? "text-destructive" : "text-foreground")}>{label}</Text>
      </View>
    </Pressable>
  );
}

export default function AkunScreen() {
  const insets = useTabInsets();
  const toast = useToast();
  const { session, loading: sessionLoading } = useSession();
  const signedIn = Boolean(session);
  const links = useApi(getAppLinks, "Tautan klub");
  const profile = useApi(getMyProfile, "Profil kamu", signedIn);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function removeAccount() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteMyAccount();
      await signOut();
      setConfirmingDelete(false);
      toast.show({ message: "Akun kamu sudah dihapus." });
    } catch (error) {
      setDeleteError(
        error instanceof ApiError && error.status === 409
          ? error.message
          : "Akun belum bisa dihapus. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, insets]}>
      <ScreenTitle>Akun</ScreenTitle>

      {sessionLoading ? <SkeletonRows count={2} /> : null}

      {!sessionLoading && !signedIn ? (
        <View className="items-start gap-item px-margin">
          <Text className="font-display text-[22px] leading-[28px] text-foreground">Newton Badminton Club Malang</Text>
          <Text className="text-[15px] leading-[21px] text-muted-foreground">
            Mabar No Pressure, Malang Semua Teman For Sure! Pakai akun yang sama dengan website klub.
          </Text>
          <Button onPress={() => router.push("/masuk")}>Masuk atau daftar</Button>
        </View>
      ) : null}

      {signedIn ? (
        <View className="px-margin">
          {profile.loading ? <View className="h-[64px] rounded-control bg-muted" /> : null}
          {profile.error && !profile.data ? <LoadError message={profile.error} onRetry={profile.retry} /> : null}
          {profile.data ? (
            <View className="gap-inline">
              <Text className="font-display text-[22px] leading-[28px] text-foreground">
                {profile.data.fullName || "Player Newton BC"}
              </Text>
              <Text className="text-[15px] leading-[21px] text-muted-foreground">{profile.data.email ?? session?.user.email}</Text>
              <Text className="text-[15px] leading-[21px] text-muted-foreground">
                Level {profile.data.level}
                {profile.data.whatsapp ? `, WhatsApp ${profile.data.whatsapp}` : ""}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View className="pt-group">
        {links.data ? (
          <>
            <Row label="Hubungi Admin lewat WhatsApp" onPress={() => void Linking.openURL(links.data!.adminWhatsappUrl)} />
            <Row label="Kebijakan Privasi" onPress={() => void WebBrowser.openBrowserAsync(links.data!.privacyUrl)} />
            <Row label="Syarat Layanan" onPress={() => void WebBrowser.openBrowserAsync(links.data!.termsUrl)} last={!signedIn} />
          </>
        ) : null}
        {signedIn ? (
          <>
            <Row label="Keluar" onPress={() => void signOut()} />
            <Row label="Hapus akun" destructive last onPress={() => setConfirmingDelete(true)} />
          </>
        ) : null}
      </View>

      {signedIn && confirmingDelete ? (
        <View className="mx-margin mt-inset gap-item rounded-card bg-card p-inset">
          <Text className="text-[15px] leading-[21px] text-foreground">
            Akun, profil, dan akses tiket kamu dihapus permanen dan tidak bisa dikembalikan.
          </Text>
          {deleteError ? <Text className="text-[15px] leading-[21px] text-destructive">{deleteError}</Text> : null}
          <View className="flex-row gap-item">
            <Button variant="tinted" className="flex-1" disabled={deleting} onPress={() => setConfirmingDelete(false)}>
              Batal
            </Button>
            <Pressable
              accessibilityRole="button"
              disabled={deleting}
              onPress={() => void removeAccount()}
              className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-destructive px-inset active:opacity-80"
            >
              <Text className="font-semibold text-destructive-foreground">{deleting ? "Menghapus…" : "Hapus permanen"}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}
