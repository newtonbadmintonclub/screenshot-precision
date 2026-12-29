import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { apiGet, apiHandlers, apiPut, apiError } from "@/lib/api-route";
import { clubClientFor } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/inbox")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlayerInbox",
        output: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              title: z.string(),
              message: z.string(),
              is_read: z.boolean(),
              created_at: z.string(),
            }),
          ),
        }),
        handler: async ({ request, userId }) => {
          const { data, error } = await clubClientFor(request)
            .from("notifications")
            .select("id,title,message,is_read,created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(50);
          if (error) throw error;
          return { items: data };
        },
      }),
      apiPut({
        name: "markPlayerMessageRead",
        input: z.object({ id: z.uuid() }),
        output: z.object({ read: z.boolean() }),
        handler: async ({ request, userId, input }) => {
          const { data, error } = await clubClientFor(request)
            .from("notifications")
            .update({ is_read: true })
            .eq("user_id", userId)
            .eq("id", input.id)
            .select("id")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Notifikasi tidak ditemukan.");
          return { read: true };
        },
      }),
    ),
  },
});
