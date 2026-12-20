// Expo statically replaces direct process.env.EXPO_PUBLIC_* access at bundle time.
import "react-native-url-polyfill/auto";
import { resolveMobileConfig } from "./newton-config";

export const mobileConfig = resolveMobileConfig({
  environment: process.env.EXPO_PUBLIC_NEWTON_ENV,
  apiUrl: process.env.EXPO_PUBLIC_NEWTON_API_URL,
  supabaseUrl: process.env.EXPO_PUBLIC_NEWTON_SUPABASE_URL,
  publishableKey: process.env.EXPO_PUBLIC_NEWTON_SUPABASE_PUBLISHABLE_KEY,
});
