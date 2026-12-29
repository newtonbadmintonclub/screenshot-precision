
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";

import {
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";

import Constants from "expo-constants";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colorScheme } from "nativewind";
import { useLayoutEffect } from "react";
import { Platform, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { mobileConfig } from "../lib/newton-config.runtime";
import { LovableApiGate } from "../components/lovable-api-gate";
import { LovablePreviewErrorReporter } from "../components/lovable-preview-error-reporter";

import {
  isEmbeddedWeb,
  LovablePreviewSafeArea,
} from "../components/lovable-preview-safe-area";

import { LovablePreviewTextSelection } from "../components/lovable-preview-text-selection";
import { LovableSimulatorGuard } from "../components/lovable-simulator-guard";
import { platformStackOptions } from "../components/native/stackOptions";
import { OSBridge } from "../components/os/OSBridge";
import { ExpandHost } from "../components/ui/ExpandCard";
import { ReduceMotionSync, useEntranceReady } from "../lib/motion";
import { navigationThemes, useAppColorScheme } from "../lib/theme";
import { ToastHost } from "../components/ui/Toast";
import { ScheduleRealtimeSync } from "../components/ScheduleRealtimeSync";

declare const document: {
  documentElement: {
    classList: {
      toggle(token: string, force?: boolean): void;
    };
  };
};

const userInterfaceStyle =
  Constants.expoConfig?.userInterfaceStyle ?? "light";

const homeRoutes =
  __DEV__ && isEmbeddedWeb
    ? require.context(
        "./",
        true,
        /^\.\/(?:(?:\([^/]+\)\/)?index|\([^/]+\)\/_layout)\.[jt]sx?$/
      )
    : null;

function findHomeRoute(
  routeFiles: string[]
): string | undefined {
  const groups = routeFiles
    .filter((file) => /\/index\.[jt]sx?$/.test(file))
    .map(
      (file) => /^\.\/(\([^/]+\))\//.exec(file)?.[1]
    );

  if (groups.includes(undefined)) return "index";
  if (groups.length !== 1) return undefined;

  const group = groups[0];

  if (group?.includes(",")) return undefined;

  return routeFiles.some((file) =>
    file.startsWith(`./${group}/_layout.`)
  )
    ? group
    : `${group}/index`;
}

export const unstable_settings = {
  get anchor() {
    return homeRoutes
      ? findHomeRoute(homeRoutes.keys())
      : undefined;
  },
};

export default function RootLayout() {
  const scheme = useAppColorScheme();
  const entranceReady = useEntranceReady();

  const [fontsLoaded, fontsFailed] = useFonts({
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useLayoutEffect(() => {
    if (Platform.OS !== "web") return;

    colorScheme.set(
      userInterfaceStyle === "automatic"
        ? "system"
        : userInterfaceStyle
    );
  }, []);

  useLayoutEffect(() => {
    if (Platform.OS !== "web") return;

    document.documentElement.classList.toggle(
      "dark",
      scheme === "dark"
    );
  }, [scheme]);

  if (
    !entranceReady ||
    (!fontsLoaded && !fontsFailed)
  ) {
    return null;
  }

  if (!mobileConfig.ok) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 32,
          backgroundColor: "#F4F7FA",
        }}
      >
        <Text
          accessibilityRole="header"
          style={{
            fontSize: 22,
            fontWeight: "700",
            color: "#0F2544",
          }}
        >
          Konfigurasi aplikasi belum siap
        </Text>

        <Text
          style={{
            marginTop: 12,
            color: "#0F2544",
          }}
        >
          {mobileConfig.error}
        </Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LovablePreviewErrorReporter>
          <LovablePreviewSafeArea>
            <LovableSimulatorGuard>
              <ThemeProvider
                value={navigationThemes[scheme]}
              >
                <LovablePreviewTextSelection />
                <ReduceMotionSync />
                <OSBridge />
                <StatusBar style="auto" />

                <ExpandHost>
                  <LovableApiGate>
                    <>
                      <ScheduleRealtimeSync />

                      <Stack
                        screenOptions={{
                          headerShown: false,
                          ...platformStackOptions,
                        }}
                      >
                        <Stack.Screen name="(tabs)" />

                        <Stack.Screen
                          name="daftar/[id]"
                          options={{
                            headerShown: true,
                            title: "Daftar Mabar",
                            headerBackTitle: "Jadwal",
                          }}
                        />

                        <Stack.Screen
                          name="masuk"
                          options={{
                            headerShown: true,
                            title: "Masuk",
                            headerBackTitle: "Kembali",
                          }}
                        />

                        <Stack.Screen
                          name="notifikasi"
                          options={{
                            headerShown: true,
                            title: "Notifikasi",
                            headerBackTitle: "Kembali",
                          }}
                        />
                      </Stack>
                    </>
                  </LovableApiGate>
                </ExpandHost>

                <ToastHost />

              </ThemeProvider>
            </LovableSimulatorGuard>
          </LovablePreviewSafeArea>
        </LovablePreviewErrorReporter>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
