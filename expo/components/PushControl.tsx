import Constants from "expo-constants";
import { useState } from "react";
import { Platform, View } from "react-native";
import { getPushPreference, setPushPreference } from "@/lib/api.gen";
import { useApi } from "@/lib/use-api";
import { Button } from "./ui/Button";
import { Text } from "./ui/Text";

export function PushControl() {
  const { data, retry, error } = useApi(
    getPushPreference,
    "Pengaturan notifikasi",
    Platform.OS !== "web",
  );
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (Platform.OS === "web") return null;
  async function change() {
    if (!data || busy) return;
    setBusy(true);
    setNote("");
    try {
      let token: string | null = null;
      if (!data.enabled) {
        const projectId =
          Constants.easConfig?.projectId ??
          Constants.expoConfig?.extra?.eas?.projectId ??
          process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
        if (!projectId)
          return setNote("Versi aplikasi ini belum terhubung ke layanan notifikasi perangkat.");
        const push = await import("expo-notifications");
        if (Platform.OS === "android")
          await push.setNotificationChannelAsync("newton", {
            name: "Newton BC",
            importance: push.AndroidImportance.HIGH,
          });
        if (!(await push.requestPermissionsAsync()).granted)
          return setNote("Izinkan notifikasi melalui pengaturan perangkat.");
        token = (await push.getExpoPushTokenAsync({ projectId })).data;
      }
      await setPushPreference({ token });
      await retry();
    } catch {
      setNote("Pengaturan belum tersimpan. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="gap-stack">
      <Text>Notifikasi perangkat untuk sesi ini</Text>
      {error ? (
        <Text onPress={retry}>Muat ulang pengaturan</Text>
      ) : (
        <Button disabled={!data || busy} onPress={change}>
          {busy ? "Menyimpan…" : data?.enabled ? "Nonaktifkan notifikasi" : "Aktifkan notifikasi"}
        </Button>
      )}
      {note && <Text accessibilityLiveRegion="polite">{note}</Text>}
    </View>
  );
}
