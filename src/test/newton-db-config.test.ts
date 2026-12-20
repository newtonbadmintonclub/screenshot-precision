import { describe, expect, it } from "vitest";
import { NEWTON_SUPABASE_URL, resolveNewtonDbConfig } from "../lib/newton-db";

const sample = { environment: "staging", url: "https://db.staging.example.invalid", publishableKey: "sb_publishable_test" };
describe("Newton database configuration", () => {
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
