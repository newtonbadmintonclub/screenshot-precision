import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { apiGet, apiHandlers } from "@/lib/api-route";
import { clubClientFor } from "@/lib/newton-api.server";

const activity = z.object({
  total: z.number(),
  wins: z.number(),
  losses: z.number(),
  results: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      number: z.number(),
      start: z.string(),
      won: z.boolean(),
      own: z.number(),
      other: z.number(),
    }),
  ),
  visits: z.array(z.object({ id: z.string(), title: z.string(), at: z.string() })),
  games: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      number: z.number(),
      court: z.string(),
      status: z.string(),
      scheduled: z.string().nullable(),
      start: z.string(),
      players: z.array(z.object({ partner: z.boolean(), initials: z.string() })).nullable(),
    }),
  ),
});

export const Route = createFileRoute("/api/public/activity")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlayerActivity",
        output: activity,
        handler: async ({ request }) => {
          const { data, error } = await clubClientFor(request).rpc("my_player_activity", {});
          if (error) throw error;
          return activity.parse(data);
        },
      }),
    ),
  },
});
