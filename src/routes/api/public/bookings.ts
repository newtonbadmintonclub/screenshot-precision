import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ClubBooking, PLAYER_LEVELS } from "@/lib/api-schemas/club";
import { quotaState, ticketActions, type BookingStatus } from "@/lib/booking-status";
import { clubClientFor } from "@/lib/newton-api.server";

const iso = (value: string | null | undefined) => (value ? new Date(value).toISOString() : null);

export const Route = createFileRoute("/api/public/bookings")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMyBookings",
        output: z.object({ bookings: z.array(ClubBooking) }),
        handler: async ({ request, userId }) => {
          const { data, error } = await clubClientFor(request)
            .from("bookings")
            .select(
              "id,event_id,code,status,payment_method,payment_expires_at,payment_proof_uploaded_at,waitlist_position,amount,player_name,created_at,events(title,starts_at,time_slots,venue)",
            )
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(100);
          if (error) throw error;
          return {
            bookings: (data ?? []).map((b) => {
              const event = Array.isArray(b.events) ? b.events[0] : b.events;
              return {
                id: b.id,
                eventId: b.event_id,
                paymentExpiresAt: iso(b.payment_expires_at),
                code: b.code,
                status: b.status,
                paymentMethod: b.payment_method,
                waitlistPosition: b.waitlist_position,
                amount: b.amount,
                playerName: b.player_name,
                createdAt: new Date(b.created_at).toISOString(),
                eventTitle: event?.title ?? null,
                eventStartsAt: iso(event?.starts_at),
                eventTimeSlots: event?.time_slots ?? null,
                eventVenue: event?.venue ?? null,
                proofUploadedAt: iso(b.payment_proof_uploaded_at),
                ...ticketActions(b.status as BookingStatus, b.payment_method, b.payment_expires_at),
              };
            }),
          };
        },
      }),
      apiPost({
        name: "createBooking",
        input: z.object({
          eventId: z.uuid(),
          playerName: z.string().trim().min(2).max(80),
          whatsapp: z.string().trim().regex(/^[0-9+ -]{8,20}$/),
          level: z.enum(PLAYER_LEVELS),
        }),
        output: z.object({
          id: z.uuid(),
          code: z.string(),
          status: z.string(),
          waitlistPosition: z.number().nullable(),
          amount: z.number(),
        }),
        handler: async ({ input, request, userId }) => {
          const sb = clubClientFor(request);
          const [event, quota] = await Promise.all([
            sb.from("events").select("id,quota_max").eq("id", input.eventId).maybeSingle(),
            sb.rpc("event_quota"),
          ]);
          if (event.error) throw event.error;
          if (quota.error) throw quota.error;
          if (!event.data) throw apiError(404, "Jadwal tidak ditemukan");
          const filled = (quota.data ?? []).find((q) => q.event_id === input.eventId)?.filled ?? 0;
          // Same rule as the website: a full session joins the waiting list without a payment method.
          const paymentMethod = quotaState(filled, event.data.quota_max).isFull ? "" : "transfer";

          const { data, error } = await sb.rpc("book_event", {
            _event_id: input.eventId,
            _player_name: input.playerName,
            _whatsapp: input.whatsapp,
            _level: input.level,
            _payment_method: paymentMethod,
          });
          if (error) throw apiError(409, error.message || "Pendaftaran gagal");
          const row = data as unknown as {
            id: string;
            code: string;
            status: string;
            waitlist_position: number | null;
            amount: number;
          };
          await sb
            .from("profiles")
            .update({
              full_name: input.playerName,
              whatsapp: input.whatsapp,
              level: input.level,
              updated_at: new Date().toISOString(),
            })
            .eq("id", userId);
          return {
            id: row.id,
            code: row.code,
            status: row.status,
            waitlistPosition: row.waitlist_position,
            amount: row.amount,
          };
        },
      }),
    ),
  },
});
