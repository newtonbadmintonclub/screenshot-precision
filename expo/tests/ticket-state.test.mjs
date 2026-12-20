import test from "node:test";
import assert from "node:assert/strict";
import { activeByEvent, archived, paymentExpired } from "../lib/ticket-state.ts";
const now = Date.parse("2026-12-21T14:00Z");
const ticket = { eventId: "a", eventStartsAt: "2026-12-21T12:00Z", status: "pending_verification" };
test("keeps same-day tickets until midnight WIB", () => {
  assert.equal(archived(ticket, now), false);
  assert.equal(archived(ticket, Date.parse("2026-12-21T17:00Z")), true);
});
test("selects newest matching active ticket by event ID only", () => {
  const wait = { ...ticket, status: "waiting_list", eventId: "b" };
  const result = activeByEvent(
    [
      { ...ticket, eventId: null },
      { ...ticket, status: "cancelled" },
      ticket,
      { ...ticket, status: "confirmed" },
      wait,
    ],
    now,
  );
  assert.deepEqual([...result.values()], [ticket, wait]);
});
test("expired payment and cancelled bookings allow re-registration", () => {
  const expired = {
    ...ticket,
    status: "awaiting_payment",
    paymentExpiresAt: new Date(now).toISOString(),
  };
  assert.equal(paymentExpired(expired, now - 1), false);
  assert.equal(paymentExpired(expired, now), true);
  assert.equal(activeByEvent([expired, { ...ticket, status: "cancelled" }], now).size, 0);
  assert.equal(paymentExpired({ ...expired, status: "confirmed" }, now), false);
});
