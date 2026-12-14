import { describe, expect, it } from "vitest";
import { indexByClubSlug, type ShopifyProduct } from "@/lib/shopify";

const p = (id: string, tags: string[]) => ({ node: { id, tags } }) as unknown as ShopifyProduct;

describe("indexByClubSlug", () => {
  it("links a club product to the Shopify product tagged with its slug", () => {
    const idx = indexByClubSlug([p("a", ["club:jersey-official-2026"]), p("b", ["other"])]);
    expect(Object.keys(idx)).toEqual(["jersey-official-2026"]);
    expect(idx["jersey-official-2026"]?.node.id).toBe("a");
  });
  it("keeps the first match when two products share a slug", () => {
    const idx = indexByClubSlug([p("a", ["club:x"]), p("b", ["club:x"])]);
    expect(idx["x"]?.node.id).toBe("a");
  });
});
