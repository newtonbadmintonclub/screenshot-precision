import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { clubClientFor } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/photo")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlayerPhoto",
        output: z.object({ url: z.string().nullable() }),
        handler: async ({ request, userId }) => {
          const bucket = clubClientFor(request).storage.from("player-photos");
          const files = await bucket.list(userId, { search: "avatar" });
          if (files.error) throw files.error;
          if (!files.data.some((file) => file.name === "avatar")) return { url: null };
          const { data, error } = await bucket.createSignedUrl(userId + "/avatar", 600);
          if (error) throw error;
          return { url: data.signedUrl };
        },
      }),
      apiPost({
        name: "createPlayerPhotoUpload",
        input: z.object({ contentType: z.enum(["image/jpeg", "image/png"]) }),
        output: z.object({ uploadUrl: z.string() }),
        handler: async ({ request, userId }) => {
          const { data, error } = await clubClientFor(request)
            .storage.from("player-photos")
            .createSignedUploadUrl(userId + "/avatar", { upsert: true });
          if (error) throw error;
          return { uploadUrl: data.signedUrl };
        },
      }),
    ),
  },
});
