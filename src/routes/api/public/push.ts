import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { apiGet, apiHandlers, apiPut } from "@/lib/api-route";
import { clubClientFor } from "@/lib/newton-api.server";

const output = z.object({ enabled: z.boolean() });
async function settings(request: Request, action: string, token?: string) {
  const { data, error } = await clubClientFor(request).rpc("player_push", {
    _action: action,
    ...(token ? { _token: token } : {}),
  });
  if (error) throw error;
  return { enabled: data === true };
}
export const Route = createFileRoute("/api/public/push")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPushPreference",
        output,
        handler: ({ request }) => settings(request, "status"),
      }),
      apiPut({
        name: "setPushPreference",
        input: z.object({
          token: z
            .string()
            .regex(/^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{10,200}\]$/)
            .nullable(),
        }),
        output,
        handler: ({ request, input }) =>
          settings(request, input.token ? "enable" : "disable", input.token ?? undefined),
      }),
    ),
  },
});
