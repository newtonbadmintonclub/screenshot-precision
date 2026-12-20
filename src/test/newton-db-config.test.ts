import { describe, expect, it, vi } from "vitest";
import { NEWTON_SUPABASE_URL, newtonDbConfig, resolveNewtonDbConfig } from "../lib/newton-db";

const sample = { environment: "staging", url: "https://db.staging.example.invalid", publishableKey: "sb_publishable_test" };
describe("Newton database configuration", () => {
  it("never falls back to the live database in local development without configuration", () => {
    try {
      vi.stubEnv("DEV", true);
      vi.stubEnv("VITE_NEWTON_ENV", "");
      vi.stubEnv("VITE_NEWTON_SUPABASE_URL", "");
      vi.stubEnv("VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY", "");
      expect(() => newtonDbConfig()).toThrow("URL Supabase staging belum valid");
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("preserves the existing production database", () => {
    expect(resolveNewtonDbConfig({ environment: "production" }).url).toBe(NEWTON_SUPABASE_URL);
  });
  it("uses only explicitly configured isolated staging", () => {
    expect(resolveNewtonDbConfig(sample)).toEqual(sample);
    expect(() => resolveNewtonDbConfig({ environment: "staging" })).toThrow();
    expect(() => resolveNewtonDbConfig({ ...sample, url: NEWTON_SUPABASE_URL })).toThrow();
    expect(() => resolveNewtonDbConfig({ ...sample, url: NEWTON_SUPABASE_URL + "." })).toThrow();
    expect(() => resolveNewtonDbConfig({ ...sample, publishableKey: "sb_secret_test" })).toThrow();
  });
  it("rejects HTTP except local development", () => {
    expect(() => resolveNewtonDbConfig({ ...sample, url: "http://localhost:54321" })).toThrow();
    expect(resolveNewtonDbConfig({ ...sample, environment: "development", url: "http://localhost:54321" }).url).toBe("http://localhost:54321");
  });
});
