import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ClubProduct } from "@/lib/api-schemas/club";
import { clubClient, siteUrl } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/products")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProducts",
        public: true,
        output: z.object({ products: z.array(ClubProduct), storeUrl: z.string() }),
        handler: async ({ request }) => {
          const { data, error } = await clubClient()
            .from("products")
            .select("id,slug,name,category,description,price,stock,badge,sizes,sort_order")
            .order("sort_order", { ascending: true })
            .order("id", { ascending: true })
            .limit(200);
          if (error) throw error;
          return {
            storeUrl: siteUrl(request, "/store"),
            products: (data ?? []).map((p) => ({
              id: p.id,
              slug: p.slug,
              name: p.name,
              category: p.category,
              description: p.description ?? "",
              price: p.price,
              stock: p.stock,
              badge: p.badge ?? null,
              sizes: p.sizes ?? [],
            })),
          };
        },
      }),
    ),
  },
});
