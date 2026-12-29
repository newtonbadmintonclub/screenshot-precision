import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveMobileConfig } from "../lib/newton-config.ts";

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

test("APK preview keeps the staging API path and pins its matching database", async () => {
  const { readFileSync } = await import("node:fs");
  const { build } = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url), "utf8"));
  const env = build.preview.env;
  const input = {
    environment: env.EXPO_PUBLIC_NEWTON_ENV,
    apiUrl: env.EXPO_PUBLIC_NEWTON_API_URL,
    supabaseUrl: env.EXPO_PUBLIC_NEWTON_SUPABASE_URL,
    publishableKey: env.EXPO_PUBLIC_NEWTON_SUPABASE_PUBLISHABLE_KEY,
  };
  const result = resolveMobileConfig(input);
  assert.equal(result.ok, true);
  assert.equal(result.apiUrl, "https://omezqvllcreewpcguftp.supabase.co/functions/v1/mobile-api");
  assert.equal(resolveMobileConfig({ ...input, supabaseUrl: staging.supabaseUrl }).ok, false);
  assert.equal(resolveMobileConfig({ ...input, environment: "production" }).ok, false);
  assert.equal(resolveMobileConfig({ ...input, apiUrl: input.apiUrl + "/other" }).ok, false);
});
