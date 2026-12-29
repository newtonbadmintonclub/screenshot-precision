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

export interface CreatePlayerPhotoUploadInput {
  contentType: "image/jpeg" | "image/png";
}
export interface CreatePlayerPhotoUploadOutput {
  uploadUrl: string;
}
export function createPlayerPhotoUpload(input: CreatePlayerPhotoUploadInput): Promise<CreatePlayerPhotoUploadOutput> {
  return api.post<CreatePlayerPhotoUploadOutput>(`/api/public/photo`, input);
}

export interface CreateProofUploadInput {
  id: string;
  contentType: "image/jpeg" | "image/png";
}
export interface CreateProofUploadOutput {
  path: string;
  uploadUrl: string;
}
export function createProofUpload(input: CreateProofUploadInput): Promise<CreateProofUploadOutput> {
  const { id, ...rest } = input;
  return api.post<CreateProofUploadOutput>(`/api/public/bookings/${encodeURIComponent(String(id))}/proof`, rest);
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

export interface GetPlayerActivityOutput {
  total: number;
  wins: number;
  losses: number;
  results: {
    id: string;
    title: string;
    number: number;
    start: string;
    won: boolean;
    own: number;
    other: number;
  }[];
  visits: {
    id: string;
    title: string;
    at: string;
  }[];
  games: {
    id: string;
    title: string;
    number: number;
    court: string;
    status: string;
    scheduled: string | null;
    start: string;
    players:
      | {
          partner: boolean;
          initials: string;
        }[]
      | null;
  }[];
}
export function getPlayerActivity(): Promise<GetPlayerActivityOutput> {
  return api.get<GetPlayerActivityOutput>(`/api/public/activity`);
}

export interface GetPlayerInboxOutput {
  items: {
    id: string;
    title: string;
    message: string;
    is_read: boolean;
    created_at: string;
  }[];
}
export function getPlayerInbox(): Promise<GetPlayerInboxOutput> {
  return api.get<GetPlayerInboxOutput>(`/api/public/inbox`);
}

export interface GetPlayerPhotoOutput {
  url: string | null;
}
export function getPlayerPhoto(): Promise<GetPlayerPhotoOutput> {
  return api.get<GetPlayerPhotoOutput>(`/api/public/photo`);
}

export interface GetPushPreferenceOutput {
  enabled: boolean;
}
export function getPushPreference(): Promise<GetPushPreferenceOutput> {
  return api.get<GetPushPreferenceOutput>(`/api/public/push`);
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
    eventId: string | null;
    paymentExpiresAt: string | null;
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
    proofUploadedAt: string | null;
    canCancel: boolean;
    cancelIsInstant: boolean;
    canSwap: boolean;
    canUploadProof: boolean;
  }[];
}
export function listMyBookings(): Promise<ListMyBookingsOutput> {
  return api.get<ListMyBookingsOutput>(`/api/public/bookings`);
}

export interface ListMyOrdersOutput {
  orders: {
    id: string;
    code: string;
    productName: string;
    quantity: number;
    size: string | null;
    total: number;
    status: string;
    createdAt: string;
  }[];
}
export function listMyOrders(): Promise<ListMyOrdersOutput> {
  return api.get<ListMyOrdersOutput>(`/api/public/orders`);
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

export interface ListSessionPlayersInput {
  eventId: string;
}
export interface ListSessionPlayersOutput {
  players: {
    initials: string;
    skill: string | null;
    is_me: boolean;
  }[];
}
export function listSessionPlayers(input: ListSessionPlayersInput): Promise<ListSessionPlayersOutput> {
  return api.post<ListSessionPlayersOutput>(`/api/public/events`, input);
}

export interface MarkPlayerMessageReadInput {
  id: string;
}
export interface MarkPlayerMessageReadOutput {
  read: boolean;
}
export function markPlayerMessageRead(input: MarkPlayerMessageReadInput): Promise<MarkPlayerMessageReadOutput> {
  return api.put<MarkPlayerMessageReadOutput>(`/api/public/inbox`, input);
}

export interface PlaceOrderInput {
  productId: string;
  quantity: number;
  size?: string;
  note?: string;
}
export interface PlaceOrderOutput {
  code: string;
  total: number;
  whatsappUrl: string;
}
export function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderOutput> {
  return api.post<PlaceOrderOutput>(`/api/public/orders`, input);
}

export interface RequestBookingChangeInput {
  id: string;
  type: "cancel" | "swap";
  reason: string;
  replacementName?: string;
  replacementWhatsapp?: string;
}
export interface RequestBookingChangeOutput {
  status: string;
}
export function requestBookingChange(input: RequestBookingChangeInput): Promise<RequestBookingChangeOutput> {
  const { id, ...rest } = input;
  return api.post<RequestBookingChangeOutput>(`/api/public/bookings/${encodeURIComponent(String(id))}/change`, rest);
}

export interface SetPushPreferenceInput {
  token: string | null;
}
export interface SetPushPreferenceOutput {
  enabled: boolean;
}
export function setPushPreference(input: SetPushPreferenceInput): Promise<SetPushPreferenceOutput> {
  return api.put<SetPushPreferenceOutput>(`/api/public/push`, input);
}

export interface SubmitTransferProofInput {
  id: string;
  path: string;
}
export interface SubmitTransferProofOutput {
  uploaded: boolean;
}
export function submitTransferProof(input: SubmitTransferProofInput): Promise<SubmitTransferProofOutput> {
  const { id, ...rest } = input;
  return api.put<SubmitTransferProofOutput>(`/api/public/bookings/${encodeURIComponent(String(id))}/proof`, rest);
}

export interface UpdateMyProfileInput {
  fullName: string;
  whatsapp: string;
  level: "Beginner" | "Intermediate" | "Advance";
}
export interface UpdateMyProfileOutput {
  saved: boolean;
}
export function updateMyProfile(input: UpdateMyProfileInput): Promise<UpdateMyProfileOutput> {
  return api.put<UpdateMyProfileOutput>(`/api/public/profile`, input);
}
