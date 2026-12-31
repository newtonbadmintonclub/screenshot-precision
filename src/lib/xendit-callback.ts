import { z } from "zod";

const eventSchema = z.object({ event: z.string() });
const paymentSchema = z.object({
  status: z.string(),
  qr_id: z.string().trim().min(1).max(100),
  reference_id: z.string().trim().min(1).max(100),
  amount: z.number().int().positive().max(2147483647),
});

export function parseXenditCallback(body: unknown) {
  const envelope = eventSchema.safeParse(body);
  if (!envelope.success) return { kind: "invalid" } as const;
  if (envelope.data.event !== "qr.payment") return { kind: "ignored" } as const;
  const payload = z.object({ data: z.object({ status: z.string() }).passthrough() }).safeParse(body);
  if (!payload.success) return { kind: "invalid" } as const;
  if (payload.data.data.status !== "SUCCEEDED") return { kind: "ignored" } as const;
  const payment = paymentSchema.safeParse(payload.data.data);
  return payment.success ? { kind: "payment", data: payment.data } as const : { kind: "invalid" } as const;
}
