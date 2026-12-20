# Staging manual migration verification

Owner reported successful manual SQL execution. On Supabase staging `omezqvllcreewpcguftp` verified ACTIVE_HEALTHY, all three required booking columns, proof RPC, waitlist RPC and refund table. All 11 public tables have RLS enabled. Do not rerun the one-time guarded manual SQL; the remote schema, not the connector migration history, is authoritative for this verification.

Transactional smoke tests passed with synthetic Auth identities and claims:
- QRIS creates awaiting_payment with expiry and no paid_at (no real QRIS or gateway).
- Cross-player profile, booking and order reads blocked; ordinary player admin RPC denied.
- Booking cancellation before payment, waitlist offer promotion and acceptance.
- Invalid proof path and missing-file proof rejected; admin cannot approve without proof.
- Order total correct.
- Simulated paid booking cancellation generates refund; admin status workflow approved -> processing -> completed; refund visible only to owner/admin. No payment or refund actually processed.

Rollback verified: zero Auth users, bookings, orders, refunds, and storage objects; two synthetic events remain. Existing Expo 7/7 config tests, web 28/28 unit tests, TypeScript and Web/Android/iOS exports previously passed.

Remaining: positive email/password Auth with disposable staging-only accounts created via official Auth Admin or dashboard, actual authenticated upload and cross-user Storage test, authenticated API/mobile device test, and review of SECURITY DEFINER warnings. No credentials or production data copied. Vercel Hobby eligibility and monthly quota not verified, so no deployment or plan changes. No main merge.
