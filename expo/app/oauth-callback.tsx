import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { finishGoogleSignIn } from "@/lib/newton-auth";
import { space } from "@/lib/theme";

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

// Where Google sends the player back. In Quick view this runs inside the sign-in popup and hands the
// link to the window that opened it; on Android the link also opens this route on top of the sign-in screen.
export default function OAuthCallbackScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ code?: string; error?: string }>();
  const [failed, setFailed] = useState<string | null>(null);
  const code = typeof params.code === "string" ? params.code : "";
  const denied = params.error === "access_denied";

  useEffect(() => {
    if (WebBrowser.maybeCompleteAuthSession().type === "success") return;
    if (!code) {
      if (denied) leave();
      else setFailed("Masuk dengan Google belum berhasil. Coba lagi.");
      return;
    }
    let mounted = true;
    void finishGoogleSignIn(`newton://oauth-callback?code=${encodeURIComponent(code)}`).then((error) => {
      if (!mounted) return;
      if (error) setFailed(error);
      else leave();
    });
    return () => {
      mounted = false;
    };
  }, [code, denied]);

  return (
    <View
      className="flex-1 items-center justify-center bg-background"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom, paddingHorizontal: space.margin, gap: space.item }}
    >
      {failed ? (
        <>
          <Text className="text-center text-[15px] leading-[21px] text-foreground">{failed}</Text>
          <Button onPress={leave}>Kembali</Button>
        </>
      ) : (
        <>
          <ActivityIndicator />
          <Text className="text-[15px] leading-[21px] text-muted-foreground">Sebentar, menyelesaikan masuk…</Text>
        </>
      )}
    </View>
  );
}
