import { queryOptions } from "@tanstack/react-query";
import { listEvents, listProducts } from "./public.functions";
import { fetchShopifyProductByHandle, fetchShopifyProducts, indexByClubSlug } from "./shopify";

export const eventsQuery = () =>
  queryOptions({ queryKey: ["events"], queryFn: () => listEvents(), staleTime: 20_000 });

export const productsQuery = () =>
  queryOptions({ queryKey: ["products"], queryFn: () => listProducts(), staleTime: 60_000 });

export const shopifyProductByHandleQuery = (handle: string) =>
  queryOptions({
    queryKey: ["shopify", "product", handle],
    queryFn: () => fetchShopifyProductByHandle(handle),
    staleTime: 60_000,
  });

export const shopifyClubIndexQuery = () =>
  queryOptions({
    queryKey: ["shopify", "club-index"],
    queryFn: async () => indexByClubSlug(await fetchShopifyProducts(100, "tag:club*")),
    staleTime: 60_000,
  });
