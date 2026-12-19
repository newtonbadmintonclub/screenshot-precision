import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { adminWhatsappUrl, siteUrl } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/links")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAppLinks",
        public: true,
        output: z.object({
          privacyUrl: z.string(),
          termsUrl: z.string(),
          ticketsUrl: z.string(),
          storeUrl: z.string(),
          adminWhatsappUrl: z.string(),
        }),
        handler: ({ request }) => ({
          privacyUrl: siteUrl(request, "/privacy-policy"),
          termsUrl: siteUrl(request, "/terms-of-service"),
          ticketsUrl: siteUrl(request, "/tiket"),
          storeUrl: siteUrl(request, "/store"),
          adminWhatsappUrl: adminWhatsappUrl("Halo Admin Newton BC Malang! Saya mau tanya soal mabar."),
        }),
      }),
    ),
  },
});
