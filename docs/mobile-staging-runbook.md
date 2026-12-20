# Newton BC — isolated mobile staging runbook

Status: pre-provisioning. Do not enable Vercel deploy for this branch until all isolation checks pass.

## Scope and cost gates

- Source: `feat/mobile-app-development`; no merge, main changes, production deploy, domain reassignment, production env edits, or Lovable messages.
- Supabase: one existing active project on Free; request organization confirmation, obtain actual creation quote, then create a **new empty** project `newton-bc-mobile-staging` in Singapore only after the owner confirms costs. Never clone production data. Production project ref `urijsqkxagpmxxmfhwcv` is deny-listed.
- Vercel: one existing project, but billing API reported costs_not_found (404) and the dashboard requires authentication. Do not create a project, upgrade the plan, or trigger a build until plan, use eligibility and remaining usage are confirmed. Prefer a separate staging project `newton-bc-mobile-staging`, with a Vercel-hosted URL and no production domain. Document the quoted cost and quota.
- Keep branch deployment disabled in `vercel.json`. Use an explicit deployment of the feature SHA to the verified staging project only after environment validation. Do not remove the branch-wide block while the production Git integration could auto-deploy this branch.

## Supabase bootstrap candidate sequence (review first; not yet executed)

Inspect the staging project's actual schema, extensions, grants and existing migrations first. The repo's core SQL is in drizzle and includes legacy sample events/products; use the schema portion before the Seed marker instead of its old fixtures. Do not edit tracked Lovable migrations or execute them against production.

1. `drizzle/migrations/0000_newton_club_core.sql` (schema only)
2. `drizzle/migrations/0001_qris_payment_status.sql`
3. `drizzle/migrations/0002_admin_store_management.sql`
4. `supabase/migrations/20261122000100_admin_event_write_policies.sql`
5. `supabase/migrations/20261125150000_admin_booking_review_workflow.sql`
6. `supabase/migrations/20261125163830_admin_delete_events_without_bookings.sql`
7. `supabase/migrations/20261125170000_booking_transfer_proof_upload.sql`
8. `supabase/migrations/20261125190000_waitlist_automation.sql`
9. `supabase/migrations/20261125200000_harden_waitlist_offer_acceptance.sql`
10. `supabase/migrations/20261125220000_preserve_waitlist_queue_order.sql`
11. `supabase/migrations/20261125230000_refund_management_and_cancellation_workflow.sql`
12. `supabase/migrations/20261125231000_refund_indexes_and_rls_policy.sql`
13. `supabase/migrations/20261125232000_harden_refund_admin_function_search_path.sql`
14. `supabase/migrations/20261126170000_event_feature_images_storage.sql`

This is a candidate subset for the **mobile APIs**, not a full admin-site clone. Verify ordering, dependencies and any drift from the actual club schema; do not treat the listed scripts as a verified migration result. Validate function signatures, RLS, storage access and the `bookings.payment_proof_uploaded_at` column. Keep the waitlist cron and social-media HTTP scheduler migrations out initially; invoke waitlist expiration only on staging as a controlled test. Do not copy vault secrets, webhooks, Edge Functions credentials, auth users, private storage objects, payments or production data.

## Synthetic test dataset

Create only after confirming exact staging project ref in connector input. Inspect that target is empty and has the expected schema. Use visibly fake names and values; no personal info.

- Two dummy events: `[TEST] Mabar Kuota Tersedia` (2 slots, 0 filled, tomorrow); `[TEST] Mabar Kuota Penuh` (1 slot, 1 base filled, next week). Use a fictitious testing venue, address, and maps URL; prices are simulated.
- Two products: `[TEST] Jersey` (stock 10, sizes M/L) and `[TEST] Stok Habis` (stock 0), unique test slugs.
- Create two disposable player identities through staging Auth (no production OAuth or real player accounts). Create one separate staging admin only if admin tests are needed, with no production roles or passwords.
- Upload visibly synthetic proof image/pdf to `booking-payment-proofs`; never actual banking screenshots. Bucket must be private.
- No real transfer, QRIS, order fulfillment, WhatsApp message, social posting or email campaign. Real club WhatsApp links are currently hardcoded in server helpers and UI; block external messaging in staging and verify the mobile links before testing orders. Do not use real contacts.

## Vercel env configuration (staging project only)

| Key | Value |
| --- | --- |
| VITE_NEWTON_ENV | staging |
| VITE_NEWTON_SUPABASE_URL | exact staging Supabase URL |
| VITE_NEWTON_SUPABASE_PUBLISHABLE_KEY | staging publishable key |
| SUPABASE_URL | staging Supabase URL (legacy API helper) |
| SUPABASE_PUBLISHABLE_KEY | staging publishable key |
| VITE_SUPABASE_URL | staging Supabase URL if legacy generated client is used |
| VITE_SUPABASE_PUBLISHABLE_KEY | staging publishable key if legacy generated client is used |
| SUPABASE_PROJECT_ID / VITE_SUPABASE_PROJECT_ID | staging project ref if required |
| NEWTON_STAGING_SUPABASE_SERVICE_ROLE_KEY | staging-only server secret (never expose or commit) |

Do not copy production secrets, payment keys, social credentials, service role, Shopify or Lovable gateway credentials. Leave external integrations unconfigured. Check both runtime and build environment. Reject a staging build without explicit `VITE_NEWTON_ENV=staging` and a non-production URL. Restrict access to testers where compatible with native mobile API authentication; do not embed a deployment protection bypass secret in the app. Disable search indexing. Do not deploy the rest of the admin workflows as tested until separately verified.

## Expo env (local/EAS preview)

Set `EXPO_PUBLIC_NEWTON_ENV=staging`, `EXPO_PUBLIC_NEWTON_API_URL` to the isolated Vercel URL, `EXPO_PUBLIC_NEWTON_SUPABASE_URL` to the isolated Supabase URL, and `EXPO_PUBLIC_NEWTON_SUPABASE_PUBLISHABLE_KEY` to its publishable key. Never place server secrets in EXPO_PUBLIC. Use the separate staging bundle identity. EAS build/signing and quota are separate from this setup.

## Acceptance checklist (currently pending)

- [ ] Actual creation cost accepted, Vercel plan/usage eligibility and quota confirmed.
- [ ] Separate Supabase ref healthy; no private prod data or integration secrets.
- [ ] Schema, grants, RLS, functions and private storage validated on staging.
- [ ] Synthetic data seeded; two players cannot read/write each other's bookings, profiles, orders or proofs.
- [ ] API version/events/products read; protected API rejects no/invalid token and production JWT; valid staging token succeeds.
- [ ] Test booking and waitlist, change/cancel, proof upload permissions, order stock and profile; no actual payment or external contacts.
- [ ] Account deletion test only with a disposable staging user and staging server key.
- [ ] Staging build and native Expo app use distinct endpoints; no production secrets/alias; check Vercel build logs.
- [ ] Main SHA and production deployment unchanged. Record staging deployment URL, SHA, CI results and known gaps.
