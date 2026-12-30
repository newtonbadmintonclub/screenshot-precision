import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { ticketActions, type BookingStatus } from "@/lib/booking-status";
import { clubClientFor } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/bookings/$id/change")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "requestBookingChange",
        input: z.object({
          id: z.uuid(),
          type: z.enum(["cancel", "swap"]),
          reason: z.string().trim().max(500),
          replacementName: z.string().trim().max(80).optional(),
          replacementWhatsapp: z.string().trim().max(20).optional(),
        }),
        output: z.object({ status: z.string() }),
        handler: async ({ input, request, userId }) => {
          const sb = clubClientFor(request);
          const { data: booking, error: readError } = await sb
            .from("bookings")
            .select("id,status,payment_method,payment_provider,payment_expires_at")
            .eq("id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (readError) throw readError;
          if (!booking) throw apiError(404, "Pendaftaran tidak ditemukan");

          const actions = ticketActions(booking.status as BookingStatus, booking.payment_method, booking.payment_expires_at, new Date(), booking.payment_provider === "gopay_manual");
          if (input.type === "cancel") {
            if (!actions.canCancel) throw apiError(409, "Pendaftaran ini tidak bisa dibatalkan.");
            if (!actions.cancelIsInstant && input.reason.length < 3) throw apiError(400, "Tulis alasan pembatalan.");
          } else {
            if (!actions.canSwap) throw apiError(409, "Pendaftaran ini tidak bisa dioper.");
            if ((input.replacementName ?? "").length < 2) throw apiError(400, "Tulis nama player pengganti.");
            if (!/^[0-9+ -]{8,20}$/.test(input.replacementWhatsapp ?? "")) {
              throw apiError(400, "Nomor WhatsApp pengganti belum benar.");
            }
          }

          const { error } = await sb.rpc("request_booking_change", {
            _booking_id: input.id,
            _request_type: input.type,
            _reason: input.reason || (input.type === "cancel" ? "Dibatalkan player" : ""),
            _replacement_name: input.replacementName ?? "",
            _replacement_whatsapp: input.replacementWhatsapp ?? "",
          });
          if (error) throw apiError(409, error.message || "Pengajuan gagal dikirim");

          const { data: after, error: afterError } = await sb.from("bookings").select("status").eq("id", input.id).maybeSingle();
          if (afterError) throw afterError;
          return { status: after?.status ?? booking.status };
        },
      }),
    ),
  },
});
