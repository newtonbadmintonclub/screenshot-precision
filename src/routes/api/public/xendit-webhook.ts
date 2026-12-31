import { createFileRoute } from "@tanstack/react-router";
import { parseXenditCallback } from "@/lib/xendit-callback";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const Route = createFileRoute("/api/public/xendit-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["XENDIT_CALLBACK_TOKEN"];
        const token = request.headers.get("x-callback-token") ?? "";
        if (!expected || !safeEqual(token, expected)) {
          return new Response("Unauthorized", { status: 401 });
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        const parsed = parseXenditCallback(body);
        if (parsed.kind === "invalid") return new Response("Invalid callback", { status: 400 });
        if (parsed.kind === "ignored") return new Response("Ignored", { status: 200 });
        const { data } = parsed;

        const { newtonAdmin } = await import("@/lib/newton-admin.server");
        const { error } = await newtonAdmin().rpc("confirm_qris_payment", {
          _qr_id: data.qr_id,
          _reference: data.reference_id,
          _amount: data.amount,
        });
        if (error) {
          console.error("confirm_qris_payment failed", error.code);
          return new Response("Not processed", { status: 422 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
