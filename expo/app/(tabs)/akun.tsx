import { MemberPanel } from "@/components/Member";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { symbolProps } from "@/lib/symbols";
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

function Row({
  icon,
  label,
  onPress,
  last,
  destructive,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
  last?: boolean;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="min-h-[56px] flex-row items-center gap-item px-inset active:bg-secondary"
    >
      <SymbolView
        {...symbolProps(icon)}
        size={20}
        tintColor={destructive ? "#DB5353" : "#19919B"}
      />
      <View
        className={cn(
          "min-h-[56px] flex-1 flex-row items-center gap-stack",
          !last && "border-b-hairline border-border",
        )}
      >
        <Text
          className={cn("flex-1 text-[16px]", destructive ? "text-destructive" : "text-foreground")}
        >
          {label}
        </Text>
        <SymbolView {...symbolProps("chevron.right")} size={16} tintColor="#8294A6" />
      </View>
    </Pressable>
  );
}

export default function AkunScreen() {
  const { session } = useSession();
  return <Account key={session?.user.id ?? "guest"} />;
}
function Account() {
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
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, insets]}
    >
      <ScreenTitle>Akun</ScreenTitle>

      {sessionLoading ? <SkeletonRows count={2} /> : null}

      {!sessionLoading && !signedIn ? (
        <View className="items-start gap-item px-margin">
          <Text className="font-display text-[22px] leading-[28px] text-foreground">
            Newton Badminton Club Malang
          </Text>
          <Text className="text-[15px] leading-[21px] text-muted-foreground">
            Mabar No Pressure, Malang Semua Teman For Sure! Pakai akun yang sama dengan website
            klub.
          </Text>
          <Button onPress={() => router.push("/masuk")}>Masuk atau daftar</Button>
        </View>
      ) : null}

      {signedIn ? (
        <View className="px-margin">
          {profile.loading ? <View className="h-[64px] rounded-control bg-muted" /> : null}
          {profile.error && !profile.data ? (
            <LoadError message={profile.error} onRetry={profile.retry} />
          ) : null}
          {profile.data ? (
            <View className="gap-stack rounded-card bg-[#0F2544] p-margin">
              <View className="mb-item flex-row items-center gap-item">
                <View className="size-[54px] items-center justify-center rounded-full bg-[#91EBE7]">
                  <Text className="font-display text-[21px] text-[#0F2544]">
                    {(profile.data.fullName?.trim() || "Pemain")
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase()}
                  </Text>
                </View>
                <View className="flex-1">
                  <Text className="text-[12px] tracking-[2px] text-[#91EBE7]">
                    PEMAIN NEWTON BC
                  </Text>
                  <Text className="font-display text-[22px] text-white">
                    {profile.data.fullName || "Pemain Newton BC"}
                  </Text>
                </View>
              </View>
              <Text selectable className="text-[15px] text-white">
                {profile.data.email ?? session?.user.email}
              </Text>
              {!!profile.data.whatsapp && (
                <Text className="text-[15px] text-white">WhatsApp {profile.data.whatsapp}</Text>
              )}
              {!!profile.data.level && (
                <Text className="mt-stack self-start rounded-full bg-white/15 px-item py-stack text-[14px] font-semibold text-white">
                  Level {profile.data.level}
                </Text>
              )}
            </View>
          ) : null}
        </View>
      ) : null}

      {signedIn && profile.data ? (
        <View className="mx-margin">
          <MemberPanel key={session?.user.id} profile={profile.data} refresh={profile.retry} />
        </View>
      ) : null}
      {!!links.error && !links.data && <LoadError message={links.error} onRetry={links.retry} />}
      <View className="mx-margin mt-margin overflow-hidden rounded-card bg-card">
        {links.data ? (
          <>
            <Row
              icon="message"
              label="Hubungi Admin lewat WhatsApp"
              onPress={() => void Linking.openURL(links.data!.adminWhatsappUrl)}
            />
            <Row
              icon="shield"
              label="Kebijakan Privasi"
              onPress={() => void WebBrowser.openBrowserAsync(links.data!.privacyUrl)}
            />
            <Row
              icon="doc.text"
              label="Syarat Layanan"
              onPress={() => void WebBrowser.openBrowserAsync(links.data!.termsUrl)}
              last
            />
          </>
        ) : null}
      </View>
      <View className="mx-margin mt-item overflow-hidden rounded-card bg-card">
        {signedIn ? (
          <>
            <Row
              icon="rectangle.portrait.and.arrow.right"
              label="Keluar"
              onPress={() => void signOut()}
            />
            <Row
              icon="trash"
              label="Hapus akun"
              destructive
              last
              onPress={() => setConfirmingDelete(true)}
            />
          </>
        ) : null}
      </View>

      {signedIn && confirmingDelete ? (
        <View className="mx-margin mt-inset gap-item rounded-card bg-card p-inset">
          <Text className="text-[15px] leading-[21px] text-foreground">
            Akun, profil, dan akses tiket kamu dihapus permanen dan tidak bisa dikembalikan.
          </Text>
          {deleteError ? (
            <Text className="text-[15px] leading-[21px] text-destructive">{deleteError}</Text>
          ) : null}
          <View className="flex-row gap-item">
            <Button
              variant="tinted"
              className="flex-1"
              disabled={deleting}
              onPress={() => setConfirmingDelete(false)}
            >
              Batal
            </Button>
            <Pressable
              accessibilityRole="button"
              disabled={deleting}
              onPress={() => void removeAccount()}
              className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-destructive px-inset active:opacity-80"
            >
              <Text className="font-semibold text-destructive-foreground">
                {deleting ? "Menghapus…" : "Hapus permanen"}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}
