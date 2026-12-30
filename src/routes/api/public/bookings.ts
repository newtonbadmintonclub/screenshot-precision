
import { eventIsActive as isActiveEvent, lifecycleColumnsMissing, type EventLifecycle } from "@/lib/event-lifecycle";
import { resolveQrisMode, payableQr } from "@/lib/gopay-qr";
import { isGoPaySimulation, newtonDbConfig } from "@/lib/newton-db";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import {
  apiError,
  apiGet,
  apiHandlers,
  apiPost,
} from "@/lib/api-route";

import {
  ClubBooking,
  PLAYER_LEVELS,
} from "@/lib/api-schemas/club";

import {
  quotaState,
  ticketActions,
  type BookingStatus,
} from "@/lib/booking-status";

import {
  clubClientFor,
} from "@/lib/newton-api.server";

// ======================================================
// DATE FORMATTER
// ======================================================

const iso = (
  value: string | null | undefined
) =>
  value
    ? new Date(value).toISOString()
    : null;

// ======================================================
// NEWTON BC — PUBLIC BOOKINGS API
// ======================================================

export const Route = createFileRoute(
  "/api/public/bookings"
)({
  server: {
    handlers: apiHandlers(

      // ==================================================
      // PLAYER BOOKING HISTORY
      // ==================================================

      apiGet({
        name: "listMyBookings",

        output: z.object({
          bookings: z.array(ClubBooking),
          qrisMode: z.enum(["disabled","simulation","live"]).optional(),
        }),

        handler: async ({
          request,
          userId,
        }) => {
          const sbMine = clubClientFor(request);
          const findBookings = (eventColumns: string) =>
            sbMine
              .from("bookings")
              .select(
                `id,event_id,code,status,payment_method,payment_provider,payment_expires_at,payment_proof_uploaded_at,waitlist_position,amount,player_name,created_at,events(${eventColumns})` as "id,event_id,code,status,payment_method,payment_provider,payment_expires_at,payment_proof_uploaded_at,waitlist_position,amount,player_name,created_at,events(title,starts_at,time_slots,venue)"
              )
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .order("id", { ascending: false })
              .limit(100);
          let mine = await findBookings("title,starts_at,time_slots,venue,status,deleted_at");
          if (lifecycleColumnsMissing(mine.error)) {
            mine = await findBookings("title,starts_at,time_slots,venue");
          }
          const { data, error } = mine;

          if (error) {
            throw error;
          }

          const modeResult = await sbMine.rpc("get_newton_qris_mode", {});
          const qrisMode = resolveQrisMode(modeResult.error ? null : modeResult.data, newtonDbConfig().url);
          return {
            qrisMode,
            bookings: (
              data ?? []
            ).map((b) => {

              const event =
                Array.isArray(b.events)
                  ? b.events[0]
                  : b.events;

              const eventIsActive = isActiveEvent(
                event as EventLifecycle | null | undefined
              );

              const actions = ticketActions(
                b.status as BookingStatus,
                b.payment_method,
                b.payment_expires_at, new Date(), b.payment_provider === "gopay_manual"
              );

              return {
                id: b.id,

                eventId: b.event_id,

                paymentExpiresAt:
                  iso(b.payment_expires_at),

                code: b.code,

                status: b.status,

                paymentMethod:
                  b.payment_method,
                paymentProvider: b.payment_provider,
                qrPayload: payableQr(qrisMode, b, eventIsActive),

                waitlistPosition:
                  b.waitlist_position,

                amount: b.amount,

                playerName:
                  b.player_name,

                createdAt: new Date(
                  b.created_at
                ).toISOString(),

                eventTitle:
                  event?.title ?? null,

                eventStartsAt:
                  iso(event?.starts_at),

                eventTimeSlots:
                  event?.time_slots ?? null,

                eventVenue:
                  event?.venue ?? null,

                proofUploadedAt:
                  iso(
                    b.payment_proof_uploaded_at
                  ),

                ...actions,

                // Disable booking actions for
                // inactive or deleted events.

                canCancel:
                  eventIsActive &&
                  actions.canCancel,

                cancelIsInstant:
                  eventIsActive &&
                  actions.cancelIsInstant,

                canSwap:
                  eventIsActive &&
                  actions.canSwap,

                canUploadProof:
                  eventIsActive &&
                  actions.canUploadProof,

              };
            }),
          };
        },
      }),

      // ==================================================
      // CREATE PLAYER BOOKING
      // ==================================================

      apiPost({
        name: "createBooking",

        input: z.object({

          eventId: z.uuid(),

          playerName: z
            .string()
            .trim()
            .min(2)
            .max(80),

          whatsapp: z
            .string()
            .trim()
            .regex(
              /^[0-9+ -]{8,20}$/
            ),

          level: z.enum(
            PLAYER_LEVELS
          ),
          paymentMethod: z.enum(["qris","transfer"]).optional(),

        }),

        output: z.object({
          id: z.uuid(),
          code: z.string(),
          status: z.string(),
          waitlistPosition:
            z.number().nullable(),
          amount: z.number(),
        }),

        handler: async ({
          input,
          request,
          userId,
        }) => {

          const sb =
            clubClientFor(request);

          // ==============================================
          // EVENT LIFECYCLE VALIDATION
          // ==============================================

          const findEvent = (columns: string) =>
            sb
              .from("events")
              .select(columns as "id,quota_max,starts_at")
              .eq("id", input.eventId)
              .maybeSingle();

          let [eventRow, quota] = await Promise.all([
            findEvent("id,quota_max,starts_at,status,deleted_at"),
            sb.rpc("event_quota"),
          ]);
          if (lifecycleColumnsMissing(eventRow.error)) {
            eventRow = await findEvent("id,quota_max,starts_at");
          }
          const event = {
            error: eventRow.error,
            data: eventRow.data
              ? {
                  ...eventRow.data,
                  status: (eventRow.data as EventLifecycle).status ?? "active",
                  deleted_at: (eventRow.data as EventLifecycle).deleted_at ?? null,
                }
              : null,
          };

          if (event.error) {
            throw event.error;
          }

          if (!event.data) {
            throw apiError(
              404,
              "Jadwal tidak ditemukan"
            );
          }

          if (
            event.data.deleted_at !== null
          ) {
            throw apiError(
              409,
              "Jadwal sudah tidak tersedia"
            );
          }

          if (
            event.data.status ===
            "cancelled"
          ) {
            throw apiError(
              409,
              "Jadwal mabar telah dibatalkan oleh Admin"
            );
          }

          if (
            event.data.status ===
            "archived"
          ) {
            throw apiError(
              409,
              "Jadwal mabar telah diarsipkan"
            );
          }

          if (
            event.data.status ===
            "completed"
          ) {
            throw apiError(
              409,
              "Jadwal mabar telah selesai"
            );
          }

          if (
            event.data.status !==
            "active"
          ) {
            throw apiError(
              409,
              "Pendaftaran jadwal tidak tersedia"
            );
          }

          // ==============================================
          // EVENT TIME VALIDATION
          // ==============================================

          const startsAt = new Date(
            event.data.starts_at
          ).getTime();

          if (
            !Number.isFinite(startsAt) ||
            startsAt <= Date.now()
          ) {
            throw apiError(
              409,
              "Pendaftaran jadwal sudah ditutup"
            );
          }

          if (quota.error) {
            throw quota.error;
          }

          // ==============================================
          // QUOTA AND WAITING LIST
          // ==============================================

          const filled = (
            quota.data ?? []
          ).find(
            (q) =>
              q.event_id === input.eventId
          )?.filled ?? 0;

          const paymentMode = await sb.rpc("get_newton_qris_mode", {});
          const qrisMode = resolveQrisMode(paymentMode.error ? null : paymentMode.data, newtonDbConfig().url);
          const requested = input.paymentMethod ?? (isGoPaySimulation() ? "qris" : "transfer");
          const paymentMethod =
            quotaState(
              filled,
              event.data.quota_max
            ).isFull
              ? ""
              : requested;
          if (paymentMethod === "qris" && qrisMode === "disabled") throw apiError(409, "QRIS belum tersedia. Pilih transfer manual.");

          // ==============================================
          // CREATE BOOKING VIA DATABASE RPC
          // ==============================================

          const { data, error } =
            await sb.rpc(
              "book_event",
              {

                _event_id:
                  input.eventId,

                _player_name:
                  input.playerName,

                _whatsapp:
                  input.whatsapp,

                _level:
                  input.level,

                _payment_method:
                  paymentMethod,

              }
            );

          if (error) {
            throw apiError(
              409,
              error.message ||
                "Pendaftaran gagal"
            );
          }

          const row =
            data as unknown as {
              id: string;
              code: string;
              status: string;
              waitlist_position:
                number | null;
              amount: number;
            };

          // ==============================================
          // UPDATE PLAYER PROFILE
          // ==============================================

          await sb
            .from("profiles")
            .update({

              full_name:
                input.playerName,

              whatsapp:
                input.whatsapp,

              level:
                input.level,

              updated_at:
                new Date().toISOString(),

            })
            .eq("id", userId);

          // ==============================================
          // BOOKING RESPONSE
          // ==============================================

          return {

            id: row.id,

            code: row.code,

            status: row.status,

            waitlistPosition:
              row.waitlist_position,

            amount: row.amount,

          };
        },
      }),

    ),
  },
});

