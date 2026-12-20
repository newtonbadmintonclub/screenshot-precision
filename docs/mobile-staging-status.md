# Mobile staging status — 20 December 2026

## Provisioned
- Supabase project: newton-bc-mobile-staging, ref `omezqvllcreewpcguftp`, Singapore (ap-southeast-1), ACTIVE_HEALTHY. API: https://omezqvllcreewpcguftp.supabase.co.
- Approved quote: USD 0/month, second Free project. Production ref `urijsqkxagpmxxmfhwcv` was not mutated.
- Applied migration history: staging_0000_newton_club_core (schema only, no legacy seed), staging_core_rls_grants (restrict role lookup to caller; explicit auth grant), staging_admin_and_storage_foundation (admin products/events and storage policies; no pre-existing policy removal).
- Eight public tables with RLS enabled: user_roles, profiles, events, bookings, booking_requests, products, orders, notifications. Anonymous SELECT: events/products only; authenticated direct INSERT denied on bookings/orders.
- Two test events and two test products persisted, all clearly marked [TEST]. No production rows, private media, real users or credentials copied.
- Storage: booking-payment-proofs (private, 5 MiB, JPEG/PNG/PDF); event-posters (public, 10 MiB, JPEG/PNG/WebP); six object policies verified. The proof timestamp/path columns were added.
- Transactional SQL smoke test using two temporary synthetic auth identities and simulated JWT claims passed: auth trigger/profile creation, public catalog, owner-only profile/booking/order reads, no cross-player role lookup, booking transfer, basic waitlist and order total. Rollback verified: zero auth users, bookings and orders remain. This is not a real email/OAuth login, HTTP API or file upload test.

## Blocking issues — do not connect mobile app yet
The original `drizzle/migrations/0001_qris_payment_status.sql` changes a status CHECK constraint and requires Supabase's action confirmation. Both calls returned confirmation expired; it has not applied. Do not bypass the confirmation. Until it and subsequent booking review/waitlist/refund/proof RPC migrations are reconciled and tested, the schema is NOT API-compatible (payment_expires_at is missing), and baseline QRIS behavior is not suitable for use. Do not test QRIS, real payments, account deletion or external messaging. Do not re-run already applied policies without reconciling definitions. No waitlist cron or social schedulers installed.

Security advisor flags intentional SECURITY DEFINER endpoints: event_quota (anon/authenticated), book_event, place_order, request_booking_change and has_role (authenticated). Review these against the final schema; do not report full security sign-off. Keep staging credentials out of Git, use a staging-only publishable key and server secrets.

Vercel Hobby was visible in the owner's screenshot, but monthly usage was not available via the billing connector. The club platform supports paid bookings/store, so Hobby noncommercial eligibility is not established. No separate Vercel project, deployment, upgrade, production setting change, or merge. Keep the branch's auto-deploy block.

Next: obtain approval through the Supabase migration confirmation prompt (or run the exact reviewed SQL manually in the **staging** SQL editor), apply remaining migration subset incrementally, run advisors and end-to-end Auth/Storage/API tests, confirm Vercel eligibility and actual usage, then deploy exclusively to a verified staging project. `docs/mobile-staging-runbook.md` describes full acceptance criteria.
