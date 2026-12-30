
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import {
  apiPost,
  apiGet,
  apiHandlers,
  apiError,
} from "@/lib/api-route";

import { ClubEvent } from "@/lib/api-schemas/club";
import { lifecycleColumnsMissing } from "@/lib/event-lifecycle";

import {
  clubClient,
  clubClientFor,
} from "@/lib/newton-api.server";

// ======================================================
// NEWTON BC — PUBLIC EVENTS API
// ======================================================

export const Route = createFileRoute(
  "/api/public/events"
)({
  server: {
    handlers: apiHandlers(

      // ==================================================
      // SESSION PLAYERS
      // ==================================================

      apiPost({
        name: "listSessionPlayers",

        input: z.object({
          eventId: z.uuid(),
        }),

        output: z.object({
          players: z.array(
            z.object({
              initials: z.string(),
              display_name: z.string().optional(),
              skill: z.string().nullable(),
              is_me: z.boolean(),
            })
          ),
        }),

        handler: async ({
          input,
          request,
        }) => {
          const sb = clubClientFor(request);

          // Validate event lifecycle.

          const findEvent = (lifecycle: boolean) => {
            const q = sb.from("events").select("id").eq("id", input.eventId);
            return (
              lifecycle ? q.eq("status", "active").is("deleted_at", null) : q
            ).maybeSingle();
          };
          let found = await findEvent(true);
          if (lifecycleColumnsMissing(found.error)) found = await findEvent(false);
          const { data: event, error: eventError } = found;

          if (eventError) {
            throw eventError;
          }

          if (!event) {
            throw apiError(
              404,
              "Jadwal sudah tidak tersedia"
            );
          }

          const { data, error } =
            await sb.rpc(
              "newton_session_roster",
              {
                p_event: input.eventId,
              }
            );

          if (error) {
            throw error;
          }

          return {
            players: data ?? [],
          };
        },
      }),

      // ==================================================
      // LIST ACTIVE EVENTS
      // ==================================================

      apiGet({
        name: "listEvents",

        public: true,

        output: z.object({
          events: z.array(ClubEvent),
        }),

        handler: async () => {
          const sb = clubClient();

          // Preserve the existing three-hour window.

          const since = new Date(
            Date.now() -
              3 * 60 * 60 * 1000
          ).toISOString();

          const findEvents = (lifecycle: boolean) => {
            const q = sb
              .from("events")
              .select(
                "id,title,event_type,starts_at,time_slots,venue,address,maps_url,price,quota_max"
              );
            return (
              lifecycle ? q.eq("status", "active").is("deleted_at", null) : q
            )
              .gte("starts_at", since)
              .order("starts_at", { ascending: true })
              .order("id", { ascending: true })
              .limit(60);
          };

          let [events, quota] = await Promise.all([
            findEvents(true),
            sb.rpc("event_quota"),
          ]);
          if (lifecycleColumnsMissing(events.error)) events = await findEvents(false);

          if (events.error) {
            throw events.error;
          }

          if (quota.error) {
            throw quota.error;
          }

          const byId = new Map(
            (quota.data ?? []).map(
              (q) => [
                q.event_id,
                q,
              ]
            )
          );

          return {
            events: (
              events.data ?? []
            ).map((e) => ({

              id: e.id,

              title: e.title,

              eventType: e.event_type,

              startsAt: new Date(
                e.starts_at
              ).toISOString(),

              timeSlots: e.time_slots,

              venue: e.venue,

              address: e.address,

              mapsUrl: e.maps_url,

              price: e.price,

              quotaMax: e.quota_max,

              filled:
                byId.get(e.id)?.filled ?? 0,

              waitlist:
                byId.get(e.id)?.waitlist ?? 0,

            })),
          };
        },
      }),

    ),
  },
});

