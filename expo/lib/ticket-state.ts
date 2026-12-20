import type { ListMyBookingsOutput } from "./api.gen";
type Ticket = ListMyBookingsOutput["bookings"][number];

// The API has no end time. Keep today's tickets accessible through midnight WIB.
const jakartaDay = (ms: number) => Math.floor((ms + 7 * 3600000) / 86400000);
export function paymentExpired(ticket: Ticket, now: number) {
  return (
    ticket.status === "awaiting_payment" &&
    !!ticket.paymentExpiresAt &&
    Date.parse(ticket.paymentExpiresAt) <= now
  );
}
export function archived(ticket: Ticket, now: number) {
  return (
    ticket.status === "cancelled" ||
    paymentExpired(ticket, now) ||
    (!!ticket.eventStartsAt && jakartaDay(Date.parse(ticket.eventStartsAt)) < jakartaDay(now))
  );
}
export function activeByEvent(tickets: Ticket[], now: number) {
  const result = new Map<string, Ticket>();
  // The API returns newest first.
  for (const ticket of tickets) {
    if (ticket.eventId && !result.has(ticket.eventId) && !archived(ticket, now))
      result.set(ticket.eventId, ticket);
  }
  return result;
}
