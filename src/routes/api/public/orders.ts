import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ClubOrder } from "@/lib/api-schemas/club";
import { adminWhatsappUrl, clubClientFor } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/orders")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMyOrders",
        output: z.object({ orders: z.array(ClubOrder) }),
        handler: async ({ request, userId }) => {
          const { data, error } = await clubClientFor(request)
            .from("orders")
            .select("id,code,product_name,quantity,size,total,status,created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(50);
          if (error) throw error;
          return {
            orders: (data ?? []).map((o) => ({
              id: o.id,
              code: o.code,
              productName: o.product_name,
              quantity: o.quantity,
              size: o.size || null,
              total: o.total,
              status: o.status,
              createdAt: new Date(o.created_at).toISOString(),
            })),
          };
        },
      }),
      apiPost({
        name: "placeOrder",
        input: z.object({
          productId: z.uuid(),
          quantity: z.number().int().min(1).max(20),
          size: z.string().trim().max(40).optional(),
          note: z.string().trim().max(300).optional(),
        }),
        output: z.object({ code: z.string(), total: z.number(), whatsappUrl: z.string() }),
        handler: async ({ input, request }) => {
          // Price, stock and total are decided by place_order in the database, never by the phone.
          const { data, error } = await clubClientFor(request).rpc("place_order", {
            _product_id: input.productId,
            _quantity: input.quantity,
            _size: input.size ?? "",
            _note: input.note ?? "",
          });
          if (error) throw apiError(409, error.message || "Pesanan gagal dibuat");
          const row = data as unknown as { code: string; total: number; quantity: number; product_name: string };
          return {
            code: row.code,
            total: row.total,
            whatsappUrl: adminWhatsappUrl(
              `Halo Admin, saya baru pesan ${row.code} (${row.quantity}x ${row.product_name}). Mohon infonya ya!`,
            ),
          };
        },
      }),
    ),
  },
});
