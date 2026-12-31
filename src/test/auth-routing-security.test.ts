import { describe, expect, it, vi } from "vitest";
import { resolvePostLoginDestination, safeRedirect } from "@/lib/safe-redirect";

describe("post-login destinations", () => {
  it("preserves legacy operational and owner admin routing without an extra RPC", async () => {
    const lookup = vi.fn();
    expect(await resolvePostLoginDestination([{ role: "admin" }], false, lookup)).toBe("/admin");
    expect(lookup).not.toHaveBeenCalled();
  });
  it.each(["finance", "mabar", "membership"])("routes scoped role %s to Admin", async role => {
    expect(await resolvePostLoginDestination([{ role: "user" }], true, async () => role)).toBe("/admin");
  });
  it.each(["player", "unknown", "superadmin", null])("does not elevate nonlegacy role %s", async role => {
    expect(await resolvePostLoginDestination([{ role: "user" }], true, async () => role)).toBe("/tiket");
  });
  it("does not query scoped access outside allowed environment", async () => {
    const lookup = vi.fn(async () => "finance");
    expect(await resolvePostLoginDestination([{ role: "user" }], false, lookup)).toBe("/tiket");
    expect(lookup).not.toHaveBeenCalled();
  });
  it("fails closed on revoked or unavailable scoped access", async () => {
    expect(await resolvePostLoginDestination([{ role: "user" }], true, async () => { throw Error("denied"); })).toBe("/tiket");
  });
});

describe("safe redirect canonicalization", () => {
  it.each(["//evil.invalid", "/\\evil.invalid", "/\t/evil.invalid", "/\n/evil.invalid", "/a/..//evil.invalid", "/x/../auth", "/%2f%2fevil.invalid", "/%5cevil.invalid", "/%252f%252fevil.invalid", "https://evil.invalid"])
    ("rejects ambiguous or external redirect %j", value => expect(safeRedirect(value)).toBe("/tiket"));
  it("preserves safe local destination and query", () => {
    expect(safeRedirect("/jadwal?event=x#detail")).toBe("/jadwal?event=x#detail");
    expect(safeRedirect("/admin")).toBe("/admin");
    expect(safeRedirect("/a/../jadwal")).toBe("/jadwal");
  });
});
