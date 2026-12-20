// Keep the existing store identifiers for production; internal builds install separately.
module.exports = ({ config }) => {
  // Lovable builds set EXPO_PUBLIC_LOVABLE_API_URL and no Newton environment: keep the store identifiers.
  const mode = process.env.EXPO_PUBLIC_NEWTON_ENV || (process.env.EXPO_PUBLIC_LOVABLE_API_URL ? "production" : "development");
  if (!["development", "staging", "production"].includes(mode)) {
    throw new Error("EXPO_PUBLIC_NEWTON_ENV tidak valid");
  }
  if (mode === "production") return config;
  const suffix = mode === "development" ? "dev" : "staging";
  return {
    ...config,
    name: `Newton BC (${suffix})`,
    scheme: `newtonbc-${suffix}`,
    ios: { ...config.ios, bundleIdentifier: `${config.ios.bundleIdentifier}.${suffix}` },
    android: { ...config.android, package: `${config.android.package}.${suffix}` },
  };
};
