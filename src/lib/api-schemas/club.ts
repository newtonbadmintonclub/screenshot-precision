import { z } from "zod/v4";

const timestamp = z.iso.datetime({ offset: true });

export const ClubEvent = z.object({
  id: z.uuid(),
  title: z.string(),
  eventType: z.string(),
  startsAt: timestamp,
  timeSlots: z.string(),
  venue: z.string(),
  address: z.string(),
  mapsUrl: z.string(),
  price: z.number(),
  quotaMax: z.number(),
  filled: z.number(),
  waitlist: z.number(),
});

export const ClubProduct = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string(),
  price: z.number(),
  stock: z.number(),
  badge: z.string().nullable(),
  sizes: z.array(z.string()),
});

export const ClubBooking = z.object({
  eventId: z.uuid().nullable(),
  paymentExpiresAt: timestamp.nullable(),
  id: z.uuid(),
  code: z.string(),
  status: z.string(),
  paymentMethod: z.string().nullable(),
  paymentProvider: z.string().nullable().optional(),
  qrPayload: z.string().nullable().optional(),
  waitlistPosition: z.number().nullable(),
  amount: z.number(),
  playerName: z.string(),
  createdAt: timestamp,
  eventTitle: z.string().nullable(),
  eventStartsAt: timestamp.nullable(),
  eventTimeSlots: z.string().nullable(),
  eventVenue: z.string().nullable(),
  proofUploadedAt: timestamp.nullable(),
  canCancel: z.boolean(),
  cancelIsInstant: z.boolean(),
  canSwap: z.boolean(),
  canUploadProof: z.boolean(),
});

export const ClubOrder = z.object({
  id: z.uuid(),
  code: z.string(),
  productName: z.string(),
  quantity: z.number(),
  size: z.string().nullable(),
  total: z.number(),
  status: z.string(),
  createdAt: timestamp,
});

export const PLAYER_LEVELS = ["Beginner", "Intermediate", "Advance"] as const;

export const ClubProfile = z.object({
  email: z.string().nullable(),
  fullName: z.string(),
  whatsapp: z.string(),
  level: z.string(),
});
