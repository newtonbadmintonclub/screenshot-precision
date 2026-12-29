import { Route as push } from "../routes/api/public/push";
import { describe, it, expect } from "vitest";
import { Route as activity } from "../routes/api/public/activity";
import { Route as inbox } from "../routes/api/public/inbox";
import { Route as photo } from "../routes/api/public/photo";

type Handler = (ctx: { request: Request; params: Record<string, string> }) => Promise<Response>;
describe("API Pemain", () => {
  for (const [path, route, methods] of [
    ["activity", activity, ["GET"]],
    ["inbox", inbox, ["GET", "PUT"]],
    ["push", push, ["GET", "PUT"]],
    ["photo", photo, ["GET", "POST"]],
  ] as const) {
    for (const method of methods) {
      it(method + " " + path + " memerlukan sesi", async () => {
        const handlers = (
          route.options as unknown as { server: { handlers: Record<string, Handler> } }
        ).server.handlers;
        const request = new Request("https://example.invalid/api/public/" + path, { method });
        const result = await handlers[method]!({ request, params: {} });
        expect(result.status).toBe(401);
      });
    }
  }
});
