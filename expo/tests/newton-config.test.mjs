import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveMobileConfig } from "../lib/newton-config.ts";
import appConfig from "../app.config.js";

const staging = {
  environment: "staging",
  apiUrl: "https://api.staging.example.invalid/",
  supabaseUrl: "https://db.staging.example.invalid/",
  publishableKey: "sb_publishable_test",
};
const production = {
  environment: "production",
  apiUrl: "https://newtonbadmintonclub.my.id",
  supabaseUrl: "https://urijsqkxagpmxxmfhwcv.supabase.co",
  publishableKey: "sb_publishable_test",
};
test("accepts explicit staging and normalizes origins", () => {
  const result = resolveMobileConfig(staging);
  assert.equal(result.ok, true);
  assert.equal(result.apiUrl, "https://api.staging.example.invalid");
});
test("missing settings fail closed with no fallback", () => {
  for (const key of Object.keys(staging)) {
    assert.equal(resolveMobileConfig({ ...staging, [key]: undefined }).ok, false);
  }
});
test("rejects known production API and DB in non-production", () => {
  for (const environment of ["development", "staging"]) {
    for (const apiUrl of [production.apiUrl, "https://www.newtonbadmintonclub.my.id", "https://newtonbadmintonclub.my.id.", "https://newtonbadmintonclub.vercel.app", "https://newtonbadmintonclub-git-main-newton-badminton-club.vercel.app"]) {
      assert.equal(resolveMobileConfig({ ...staging, environment, apiUrl }).ok, false);
    }
    assert.equal(resolveMobileConfig({ ...staging, environment, supabaseUrl: production.supabaseUrl }).ok, false);
    assert.equal(resolveMobileConfig({ ...staging, environment, supabaseUrl: production.supabaseUrl + "." }).ok, false);
  }
});
test("production requires both canonical origins", () => {
  assert.equal(resolveMobileConfig(production).ok, true);
  assert.equal(resolveMobileConfig({ ...production, apiUrl: staging.apiUrl }).ok, false);
  assert.equal(resolveMobileConfig({ ...production, supabaseUrl: staging.supabaseUrl }).ok, false);
});
test("rejects secret keys and unsafe URLs", () => {
  for (const publishableKey of ["sb_secret_test", "eyJ.fake.jwt", ""]) {
    assert.equal(resolveMobileConfig({ ...staging, publishableKey }).ok, false);
  }
  for (const apiUrl of ["http://example.invalid", "https://user:pass@example.invalid", "https://example.invalid/api", "https://example.invalid/?a=b", "https://example.invalid/#hash", "file:///"]) {
    assert.equal(resolveMobileConfig({ ...staging, apiUrl }).ok, false);
  }
});
test("allows local HTTP only for development and explicit loopback/emulator", () => {
  assert.equal(resolveMobileConfig({ ...staging, environment: "development", apiUrl: "http://10.0.2.2:3000" }).ok, true);
  assert.equal(resolveMobileConfig({ ...staging, apiUrl: "http://localhost:3000" }).ok, false);
  assert.equal(resolveMobileConfig({ ...staging, environment: "development", apiUrl: "http://192.168.0.1:3000" }).ok, false);
});
test("internal builds keep release package identifiers separate", () => {
  const config = { name: "Newton", scheme: "original", ios: { bundleIdentifier: "app.newton.test" }, android: { package: "app.newton.test" } };
  const old = process.env.EXPO_PUBLIC_NEWTON_ENV;
  try {
    for (const [mode, suffix] of [["development", "dev"], ["staging", "staging"]]) {
      process.env.EXPO_PUBLIC_NEWTON_ENV = mode;
      const result = appConfig({ config });
      assert.equal(result.ios.bundleIdentifier, "app.newton.test." + suffix);
      assert.equal(result.android.package, "app.newton.test." + suffix);
      assert.equal(result.scheme, "newtonbc-" + suffix);
    }
    process.env.EXPO_PUBLIC_NEWTON_ENV = "production";
    assert.deepEqual(appConfig({ config }), config);
  } finally {
    if (old === undefined) delete process.env.EXPO_PUBLIC_NEWTON_ENV;
    else process.env.EXPO_PUBLIC_NEWTON_ENV = old;
  }
});
