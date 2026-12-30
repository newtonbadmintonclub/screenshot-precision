// Expo statically replaces direct process.env.EXPO_PUBLIC_* access at bundle time.
import "react-native-url-polyfill/auto";
import { resolveMobileConfig, type MobileConfig } from "./newton-config";

// Lovable builds (Quick view, simulator, device installs) receive EXPO_PUBLIC_LOVABLE_API_URL and
// no EXPO_PUBLIC_NEWTON_* values: they talk to the Lovable-hosted API and the live club database.
// Any build that sets EXPO_PUBLIC_NEWTON_ENV (EAS, local development) keeps the strict policy.
const lovableApiUrl = process.env.EXPO_PUBLIC_LOVABLE_API_URL;

export const mobileConfig: MobileConfig =
  !process.env.EXPO_PUBLIC_NEWTON_ENV && lovableApiUrl
    ? {
        ok: true,
        environment: "production",
        apiUrl: lovableApiUrl.replace(/\/+$/, ""),
        supabaseUrl: "https://urijsqkxagpmxxmfhwcv.supabase.co",
        publishableKey: "sb_publishable_OfIkpPT2lefJq5wZRsVfKg_7jYDGi9M",
      }
    : resolveMobileConfig({
        environment: process.env.EXPO_PUBLIC_NEWTON_ENV,
        apiUrl: process.env.EXPO_PUBLIC_NEWTON_API_URL,
        supabaseUrl: process.env.EXPO_PUBLIC_NEWTON_SUPABASE_URL,
        publishableKey: process.env.EXPO_PUBLIC_NEWTON_SUPABASE_PUBLISHABLE_KEY,
      });

export const isGoPaySimulation = mobileConfig.ok && mobileConfig.environment === "staging" && mobileConfig.supabaseUrl === "https://omezqvllcreewpcguftp.supabase.co";
