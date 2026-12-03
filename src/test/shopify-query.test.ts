import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { shopifyProductByHandleQuery } from "@/lib/queries";

afterEach(() => vi.unstubAllGlobals());

describe("Shopify product query", () => {
  it("loads the requested handle through the Storefront API and preserves a missing product", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { productByHandle: null },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    expect(await client.fetchQuery(shopifyProductByHandleQuery("missing-product"))).toBeNull();
    expect(fetch).toHaveBeenCalledOnce();
    const request = fetch.mock.calls[0];
    expect(request?.[0]).toContain("/api/2026-10/graphql.json");
    expect(JSON.parse(request?.[1].body).variables).toEqual({ handle: "missing-product" });
    client.clear();
  });
});