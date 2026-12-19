// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface CreateBookingInput {
  eventId: string;
  playerName: string;
  whatsapp: string;
  level: "Beginner" | "Intermediate" | "Advance";
}
export interface CreateBookingOutput {
  id: string;
  code: string;
  status: string;
  waitlistPosition: number | null;
  amount: number;
}
export function createBooking(input: CreateBookingInput): Promise<CreateBookingOutput> {
  return api.post<CreateBookingOutput>(`/api/public/bookings`, input);
}

export interface DeleteMyAccountOutput {
  deleted: boolean;
}
export function deleteMyAccount(): Promise<DeleteMyAccountOutput> {
  return api.delete<DeleteMyAccountOutput>(`/api/public/profile`);
}

export interface GetAppLinksOutput {
  privacyUrl: string;
  termsUrl: string;
  ticketsUrl: string;
  storeUrl: string;
  adminWhatsappUrl: string;
}
export function getAppLinks(): Promise<GetAppLinksOutput> {
  return api.get<GetAppLinksOutput>(`/api/public/links`);
}

export interface GetMyProfileOutput {
  email: string | null;
  fullName: string;
  whatsapp: string;
  level: string;
}
export function getMyProfile(): Promise<GetMyProfileOutput> {
  return api.get<GetMyProfileOutput>(`/api/public/profile`);
}

export interface ListEventsOutput {
  events: {
    id: string;
    title: string;
    eventType: string;
    startsAt: string;
    timeSlots: string;
    venue: string;
    address: string;
    mapsUrl: string;
    price: number;
    quotaMax: number;
    filled: number;
    waitlist: number;
  }[];
}
export function listEvents(): Promise<ListEventsOutput> {
  return api.get<ListEventsOutput>(`/api/public/events`);
}

export interface ListMyBookingsOutput {
  bookings: {
    id: string;
    code: string;
    status: string;
    paymentMethod: string | null;
    waitlistPosition: number | null;
    amount: number;
    playerName: string;
    createdAt: string;
    eventTitle: string | null;
    eventStartsAt: string | null;
    eventTimeSlots: string | null;
    eventVenue: string | null;
  }[];
}
export function listMyBookings(): Promise<ListMyBookingsOutput> {
  return api.get<ListMyBookingsOutput>(`/api/public/bookings`);
}

export interface ListProductsOutput {
  products: {
    id: string;
    slug: string;
    name: string;
    category: string;
    description: string;
    price: number;
    stock: number;
    badge: string | null;
    sizes: string[];
  }[];
  storeUrl: string;
}
export function listProducts(): Promise<ListProductsOutput> {
  return api.get<ListProductsOutput>(`/api/public/products`);
}
