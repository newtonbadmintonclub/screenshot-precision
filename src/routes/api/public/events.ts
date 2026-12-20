import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiPost, apiGet, apiHandlers } from "@/lib/api-route";
import { ClubEvent } from "@/lib/api-schemas/club";
import { clubClient, clubClientFor } from "@/lib/newton-api.server";

export const Route = createFileRoute("/api/public/events")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "listSessionPlayers",
        input: z.object({ eventId: z.uuid() }),
        output: z.object({
          players: z.array(
            z.object({ initials: z.string(), skill: z.string().nullable(), is_me: z.boolean() }),
          ),
        }),
        handler: async ({ input, request }) => {
          const { data, error } = await clubClientFor(request).rpc("mobile_session_players", {
            p_event: input.eventId,
          });
          if (error) throw error;
          return { players: data ?? [] };
        },
      }),
      apiGet({
        name: "listEvents",
        public: true,
        output: z.object({ events: z.array(ClubEvent) }),
        handler: async () => {
          const sb = clubClient();
          const since = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
          const [events, quota] = await Promise.all([
            sb
              .from("events")
              .select(
                "id,title,event_type,starts_at,time_slots,venue,address,maps_url,price,quota_max",
              )
              .gte("starts_at", since)
              .order("starts_at", { ascending: true })
              .order("id", { ascending: true })
              .limit(60),
            sb.rpc("event_quota"),
          ]);
          if (events.error) throw events.error;
          if (quota.error) throw quota.error;
          const byId = new Map((quota.data ?? []).map((q) => [q.event_id, q]));
          return {
            events: (events.data ?? []).map((e) => ({
              id: e.id,
              title: e.title,
              eventType: e.event_type,
              startsAt: new Date(e.starts_at).toISOString(),
              timeSlots: e.time_slots,
              venue: e.venue,
              address: e.address,
              mapsUrl: e.maps_url,
              price: e.price,
              quotaMax: e.quota_max,
              filled: byId.get(e.id)?.filled ?? 0,
              waitlist: byId.get(e.id)?.waitlist ?? 0,
            })),
          };
        },
      }),
    ),
  },
});
