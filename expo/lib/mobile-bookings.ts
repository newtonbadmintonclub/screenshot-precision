// Project-owned typed helpers. Keep the generated API client as the only transport.
import { createBooking, listMyBookings, type CreateBookingInput, type ListMyBookingsOutput } from "./api.gen";
export type PaymentMethod = NonNullable<CreateBookingInput["paymentMethod"]>;
export type QrisMode = NonNullable<ListMyBookingsOutput["qrisMode"]>;
export type MobileBooking = ListMyBookingsOutput["bookings"][number];
export const listMobileBookings = listMyBookings;
export function createMobileBooking(input: CreateBookingInput & { paymentMethod: PaymentMethod }) {
  return createBooking(input);
}
