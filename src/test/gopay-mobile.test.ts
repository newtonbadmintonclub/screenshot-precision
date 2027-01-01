import { afterEach, describe, it, expect, vi } from "vitest";
import { GOPAY_MERCHANT_QR, resolveQrisMode, payableQr } from "@/lib/gopay-qr";
import { NEWTON_SUPABASE_URL } from "@/lib/newton-db";

const stage = "https://omezqvllcreewpcguftp.supabase.co";
const now = Date.parse("2027-01-02T12:00:00Z");
const hold = { payment_provider: "gopay_manual", payment_method: "qris", status: "awaiting_payment", payment_expires_at: new Date(now+60_000).toISOString() };
describe("Payable QRIS guard", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("strictly separates live, simulation and other databases", () => {
    expect(resolveQrisMode("live",NEWTON_SUPABASE_URL)).toBe("live");
    expect(resolveQrisMode("simulation",stage)).toBe("simulation");
    expect(resolveQrisMode("live",stage)).toBe("disabled");
    expect(resolveQrisMode("simulation",NEWTON_SUPABASE_URL)).toBe("disabled");
    expect(resolveQrisMode(null,NEWTON_SUPABASE_URL)).toBe("disabled");
  });
  it("returns the exact verified merchant QR for a current live manual hold only", () => {
    // Pure unit test only; no database or merchant request is made.
    vi.stubEnv("VITE_NEWTON_ENV", "production");
    expect(payableQr("live",hold,true,now)).toBe(GOPAY_MERCHANT_QR);
    expect(payableQr("simulation",hold,true,now)).toBeNull();
    expect(payableQr("disabled",hold,true,now)).toBeNull();
    expect(payableQr("live",hold,false,now)).toBeNull();
    expect(payableQr("live",hold,true,now+60_000)).toBeNull();
    expect(payableQr("live",{...hold,payment_provider:"xendit"},true,now)).toBeNull();
    expect(payableQr("live",{...hold,status:"pending_verification"},true,now)).toBeNull();
    expect(payableQr("live",{...hold,status:"confirmed"},true,now)).toBeNull();
  });
  it("never returns a payable merchant QR from staging even with a live-mode hold", () => {
    vi.stubEnv("VITE_NEWTON_ENV", "staging");
    expect(payableQr("live",hold,true,now)).toBeNull();
  });
});
