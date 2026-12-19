import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
// Idea: the club's match ticket — navy shield ink, a teal line, the orange feather only on Daftar. Motion: snap.
export const palette = {
  light: {
    background: "#f8fafc",
    foreground: "#0f2544",
    card: "#ffffff",
    cardForeground: "#0f2544",
    primary: "#0f2544",
    primaryForeground: "#ffffff",
    secondary: "#e8edf3",
    secondaryForeground: "#0f2544",
    muted: "#e8edf3",
    mutedForeground: "#51627a",
    destructive: "#be1e1e",
    destructiveForeground: "#ffffff",
    border: "#e1e7ee",
    input: "#eaeff5",
  },
  dark: {
    background: "#081528",
    foreground: "#f1f5f9",
    card: "#10233f",
    cardForeground: "#f1f5f9",
    primary: "#4fd1dc",
    primaryForeground: "#06202a",
    secondary: "#17304f",
    secondaryForeground: "#f1f5f9",
    muted: "#17304f",
    mutedForeground: "#9db0c7",
    destructive: "#ff7a6e",
    destructiveForeground: "#2a0a06",
    border: "#1e3857",
    input: "#17304f",
  },
} as const;

// The orange shuttle feather: the register action's fill, with navy ink on it in both appearances.
export const brand = { navy: "#0f2544", orange: "#f27405", teal: "#0e9aa7" } as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
