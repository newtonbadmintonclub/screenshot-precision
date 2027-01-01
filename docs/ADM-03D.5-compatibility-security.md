# ADM-03D.5 — Migration Compatibility & Security Hardening

Status: **staging DB regression passed; release approval pending**. 2027-01-01 WIB.

## Boundaries

- Main baseline: `70c06cc4feb5779b11ca500ea6242b25e3b4716d`.
- Branch: `feat/adm-03d5-security-hardening`; do not merge or deploy production.
- Staging: `omezqvllcreewpcguftp`, simulation only. Production: `urijsqkxagpmxxmfhwcv`, metadata only. No real payments, refunds, external callbacks or production DDL.
- Vercel automatic deployment disabled for this branch, matching the repository's existing mobile branch convention. CI uses invalid test hosts and synthetic keys, not production credentials.
- ADM-03D.4 was skipped at owner's instruction: backup/restore unavailable. This is **not** a verified rollback or permission to migrate production.

## Compatibility

Keep Supabase migration directory and generated Lovable schema intact. Stage history before D5: 21; production: 31; GitHub Supabase migrations: 27 (2 exact matches, 22 matching names with different timestamps, 3 unmatched names). Unmatched inventory/admin SQL objects already exist. Do not replay historical files, run db push --include-all, repair history, replace production from staging schema, or touch unrelated modules. C4, C6 and RBAC must be verified/applied in their established order before this candidate; verify fingerprints, schema privileges, cron and Storage again before any approval.

The callback legacy definition matched MD5 `26a5952b0b1308729aa308a895c047e5` on both DBs. The candidate asserts this exact shape plus RBAC and explicit publication prerequisites; no silent replace if drifted. Stage applied migration `20261231235329_adm_03d5_compatibility_security_candidate`. The candidate is in database/production/ for review only; run within a single SQL transaction with approved lock/statement timeouts on any later explicitly approved target. Stop on conflict. Production lacks the two new tables, callback remains legacy, and publication remains ai_sync_logs and notifications.

## Hardening

- Legacy Xendit: service-role only, exact positive integer IDR, QR code + reference + provider match, event-before-booking locking, no cancelled/expired/closed booking resurrection, one notification on successful replay. Known ambiguous or mismatched callbacks create deduplicated, read-only finance review history without auto refund. Review is operational evidence, not proof of separate merchant transactions; reconcile in provider records. Unknown or malformed callbacks fail.
- GoPay manual flow unchanged. No automatic fund movements.
- Public Realtime no longer publishes events with private lifecycle data. Singleton public signal contains only boolean id and random revision UUID; grant read only. Events trigger invalidation; existing filtered API fetches schedule. Preserve notifications and any unrelated publications. Booking-driven quota still updates by polling (web 30s, Expo 60s foreground).
- Web homepage/schedule and Expo home/booking detail subscribe to the opaque invalidation signal, with polling fallback; Expo cleans up on blur. Admin Payment Center displays read-only review history.
- Preview service client rejects live database in non-production Vercel environments. No real preview or APK published by this branch.

## Tests executed on staging

`database/tests/adm_03d5_security_hardening.sql` passed exact, replay, under/over amount, expired, cancelled, closed/unknown and zero value callbacks; notification once, no refund, RLS finance/owner vs player/anon, publication and signal read-only. Creates historical synthetic rows only inside a rollback transaction. Provider assignment trigger was restored before callback execution and confirmed enabled afterwards. All staging players used for regression have no mobile push devices.

All 16 existing SQL suites passed: adm_03c5_role_callback_regression, adm_03c5_lifecycle_regression, adm_03c6_public_quota_privacy, newton_gopay_reconciliation, newton_admin_rbac_scopes, newton_admin_rbac_mabar, newton_mabar_confirmation; additionally adm_03c6_production_structure_rehearsal, newton_admin_roles, newton_gopay_activation, newton_gopay_amount_mismatch, newton_gopay_bridge, newton_gopay_bridge_ping, newton_gopay_manual_review, newton_gopay_notice_matching, newton_gopay_proof_review. All fixture changes rolled back. Verified staging 9 events, 8 bookings, 0 review records, 1 signal, 1 owner, no D5 fixture events; simulation unchanged. No schema mutation on production.

Initial CI: configuration and Expo exports passed, web typecheck and 89/90 tests passed. A legacy GoPay unit test expected a live QR under the intentionally staging CI environment. The test now mocks the environment locally for the pure live case and separately asserts rejection in staging; runtime guard unchanged. CI: branch-specific web typecheck/test/build, Expo typecheck/config/export, mobile config unit tests. Check workflow results before proceeding; database tests do not establish browser/device or actual socket delivery. End-to-end Web/Expo, auth roles, simultaneous requests, exact live DB compatibility, and real-world notification delivery remain manual/isolated test gates.

## Rollback and release guard

- Prior to a SQL COMMIT: ROLLBACK the whole candidate on any error. Do not bypass fingerprint or security guards.
- After commit: no destructive rollback, no restoration of the vulnerable Xendit callback or full events publication. If needed, pause/disable the affected callback via specifically approved operational action and use polling; preserve review evidence, existing notifications and all booking/payment/refund data. Rehearse a forward fix on staging. Reverting the app alone does not roll back database changes and old clients may not receive instant events (polling still works where present).
- Before production approval: explicitly accept missing-backup risk or arrange verified restore; recheck production dependencies/schema hash, build checks, browser + APK UAT, actual Realtime and concurrency; review freeze/restore decision and candidate checksum. Apply DB first, then application release only after database checks pass. Obtain the owner's explicit approval naming target and commit. Do not merge main or change production from this branch without approval.
