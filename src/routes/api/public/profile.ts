import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { ClubProfile } from "@/lib/api-schemas/club";
import { clubClientFor } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/profile")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyProfile",
        output: ClubProfile,
        handler: async ({ request, userId }) => {
          const sb = clubClientFor(request);
          const [profile, user] = await Promise.all([
            sb.from("profiles").select("full_name,whatsapp,level").eq("id", userId).maybeSingle(),
            sb.auth.getUser(request.headers.get("authorization")?.slice(7)),
          ]);
          if (profile.error) throw profile.error;
          return {
            email: user.data.user?.email ?? null,
            fullName: profile.data?.full_name ?? "",
            whatsapp: profile.data?.whatsapp ?? "",
            level: profile.data?.level ?? "Beginner",
          };
        },
      }),
      apiDelete({
        name: "deleteMyAccount",
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ userId }) => {
          const { newtonAdmin } = await import("@/lib/newton-admin.server");
          const { error } = await newtonAdmin().auth.admin.deleteUser(userId);
          if (error) {
            console.error("[deleteMyAccount]", error.message);
            throw apiError(
              409,
              "Akun ini masih punya transaksi yang tercatat. Hubungi Admin lewat WhatsApp untuk menghapusnya.",
            );
          }
          return { deleted: true };
        },
      }),
    ),
  },
});
