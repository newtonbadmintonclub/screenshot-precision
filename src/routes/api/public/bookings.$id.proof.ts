import { isGoPaySimulation } from "@/lib/newton-db";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { ticketActions, type BookingStatus } from "@/lib/booking-status";
import { clubClientFor } from "@/lib/newton-api.server";

const EXTENSION = { "image/jpeg": "jpg", "image/png": "png" } as const;

async function proofTicket(request: Request, id: string, userId: string) {
  const sb = clubClientFor(request);
  const { data, error } = await sb
    .from("bookings")
    .select("id,status,payment_method,payment_expires_at")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "Tiket tidak ditemukan");
  if (!ticketActions(data.status as BookingStatus, data.payment_method, data.payment_expires_at, new Date(), isGoPaySimulation()).canUploadProof) {
    throw apiError(409, "Tiket ini tidak sedang menunggu bukti pembayaran.");
  }
  return sb;
}

export const Route = createFileRoute("/api/public/bookings/$id/proof")({
  server: {
    handlers: apiHandlers(
      // Step 1: a one-time upload address in the player's own private folder.
      apiPost({
        name: "createProofUpload",
        input: z.object({ id: z.uuid(), contentType: z.enum(["image/jpeg", "image/png"]) }),
        output: z.object({ path: z.string(), uploadUrl: z.string() }),
        handler: async ({ input, request, userId }) => {
          if (!userId) throw apiError(401, "Masuk dulu");
          const sb = await proofTicket(request, input.id, userId);
          const path = `${userId}/${input.id}/${crypto.randomUUID()}.${EXTENSION[input.contentType]}`;
          const { data, error } = await sb.storage.from("booking-payment-proofs").createSignedUploadUrl(path);
          if (error || !data) {
            console.error("[createProofUpload]", error?.message);
            throw apiError(409, "Bukti pembayaran belum bisa diunggah. Coba lagi sebentar.");
          }
          return { path, uploadUrl: data.signedUrl };
        },
      }),
      // Step 2: attach the uploaded file to the ticket; the database checks the file exists and is the player's.
      apiPut({
        name: "submitTransferProof",
        input: z.object({ id: z.uuid(), path: z.string().max(200) }),
        output: z.object({ uploaded: z.boolean() }),
        handler: async ({ input, request, userId }) => {
          if (!userId) throw apiError(401, "Masuk dulu");
          const sb = await proofTicket(request, input.id, userId);
          const { error } = await sb.rpc("submit_booking_transfer_proof", { _booking_id: input.id, _proof_path: input.path });
          if (error) throw apiError(409, error.message || "Bukti pembayaran gagal disimpan");
          return { uploaded: true };
        },
      }),
    ),
  },
});
