// Public static merchant payload verified against the Owner-provided QRIS.
// Never return it in staging or for a booking without a current manual QRIS hold.
import { NEWTON_SUPABASE_URL } from "./newton-db";
export const GOPAY_MERCHANT_QR = "00020101021126610014COM.GO-JEK.WWW01189360091437264263530210G7264263530303UMI51440014ID.CO.QRIS.WWW0215ID10266775569320303UMI5204794153033605802ID5921Newton Badminton Club6006MALANG61056512462070703A016304B7EB";
declare global { interface ImportMetaEnv { readonly VITE_NEWTON_ENV?: string } }
export type QrisMode = "disabled" | "simulation" | "live";
export function resolveQrisMode(raw: string | null | undefined, url: string): QrisMode {
  if (raw === "live" && url === NEWTON_SUPABASE_URL) return "live";
  if (raw === "simulation" && url === "https://omezqvllcreewpcguftp.supabase.co") return "simulation";
  return "disabled";
}
export function payableQr(mode: QrisMode, b: { payment_provider: string | null; payment_method: string | null; status: string; payment_expires_at: string | null }, active: boolean, now = Date.now()): string | null {
  if (import.meta.env.VITE_NEWTON_ENV === "staging") return null;
  return mode === "live" && active && b.payment_provider === "gopay_manual" &&
    b.payment_method === "qris" && b.status === "awaiting_payment" &&
    b.payment_expires_at !== null && Date.parse(b.payment_expires_at) > now
      ? GOPAY_MERCHANT_QR : null;
}
