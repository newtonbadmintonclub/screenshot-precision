import { describe, expect, it } from "vitest";
import { parseXenditCallback } from "../lib/xendit-callback";

const payload = (amount: unknown, status = "SUCCEEDED") => ({
  event: "qr.payment", data: { qr_id: "synthetic-qr", reference_id: "synthetic-booking", status, amount },
});
describe("legacy Xendit callback validation", () => {
  it("accepts the exact positive integer amount without rounding", () => {
    expect(parseXenditCallback(payload(1000))).toMatchObject({ kind: "payment", data: { amount: 1000 } });
  });
  it.each([0, -1, 1000.1, 2147483648, "1000", null])("rejects invalid amount %s", (amount) => {
    expect(parseXenditCallback(payload(amount))).toEqual({ kind: "invalid" });
  });
  it("ignores other event types and non-success statuses", () => {
    expect(parseXenditCallback({ event: "other" })).toEqual({ kind: "ignored" });
    expect(parseXenditCallback(payload(1000, "FAILED"))).toEqual({ kind: "ignored" });
  });
  it("rejects missing reference and malformed success payload", () => {
    expect(parseXenditCallback({ event: "qr.payment", data: { status: "SUCCEEDED", amount: 1000 } })).toEqual({ kind: "invalid" });
    expect(parseXenditCallback(null)).toEqual({ kind: "invalid" });
  });
});
