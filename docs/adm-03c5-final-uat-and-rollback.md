# ADM-03C.5 — Final UAT & Security Regression
Tanggal: 31 Desember 2026 (WIB). **NO-GO production** sampai gate terbuka dan pemilik memberi persetujuan eksplisit.

## Environment dan baseline
- GitHub: `feat/admin-rbac-scopes`, tidak merge `main`.
- Staging Supabase: `omezqvllcreewpcguftp`, QRIS simulation; deployment preview Vercel `9d0024f382b109c712bac584f21245860145ba1f` (READY).
- Production Supabase: `urijsqkxagpmxxmfhwcv` (read-only): 0 lifecycle columns, FK CASCADE, RBAC schema absent, 1 event, 4 bookings, 0 refund requests/GoPay receipts at observation. Do not infer actual bank settlement from these counts.
- Production main HEAD `a5ea0f3cfaed3b8880d7cc5826349153981ceb03`; current production deployment `dpl_Dekz3vwH4PEin9hwWxzcSLXwtt4K`. Keep deployment retained.
- Staging migrations verified: `adm_03c4_schedule_lifecycle_compatibility`, `adm_03c4_schedule_lifecycle_closed_edit_guard`. Candidate `database/production/adm_03c4_schedule_lifecycle_candidate.sql` combines both and adds production function-drift gate. The production-only zero-column/CASCADE branch has not been rehearsed on a pristine production-like clone; staging was already lifecycle-compatible.

## Evidence
- `database/tests/adm_03c5_role_callback_regression.sql`: PASS (rolled back): SuperAdmin, Admin full, Finance, Mabar, Membership, Pemain, anonymous; direct event status/delete and unauthorised callback denied; unknown legacy callback rejected as service role.
- `database/tests/adm_03c5_lifecycle_regression.sql`: PASS (rolled back): 4 synthetic bookings cancelled, 2 refund requests Rp40,000 total, 1 manual review, 4 notifications, no payment execution, late/replay QRIS, closed-event immutability, no revival after archive/restore, no waiting list promotion.
- Existing SQL regression PASS: newton_admin_rbac_scopes, newton_admin_rbac_mabar, newton_gopay_bridge (pairing, ACL, replay/conflict, revoke), newton_gopay_reconciliation, newton_gopay_notice_matching, newton_gopay_amount_mismatch, newton_mabar_confirmation. Earlier stage activation and transfer test also passed.
- Concurrent seat test: two independent connector calls, starts 250 ms apart; first transaction held lock via pg_sleep(2); both successful, final exactly one awaiting_payment + one waiting_list for quota 1. Fixture event `47e8f62b-9392-4cd9-81ef-3cb4884d9139` archived, both bookings cancelled, no payment. No external push device was registered for selected users. Connector timing suggests contention but not a trace of exact lock wait; payment vs cancellation/duplicate payment true concurrency remains to test.
- Website preview GET /, /jadwal, /admin, /api/public/events all HTTP 200. This is smoke testing, not authenticated browser UAT. TypeScript and 53 Vitest passed in earlier workspace copy before final recovery/commit; new preview build READY, final local typecheck not independently rerun (workspace offline).
- Expo Android preview build `186f3566-15fa-46e4-be82-175c72c5b65c` versionCode 4 FINISHED, earlier commit; preview config points to staging mobile-api/Supabase, deployed mobile-api v5 ACTIVE; code checks active/deleted status, filters public events and forwards booking/roster. No final APK device UI execution. Do not start billable simulator without owner approval. Test installed APK: login, list events, join QRIS simulation, verify approved name on roster, cancellation removes event and prevents further payment, refund status stays pending review. Also test error/empty/offline handling.
- Security Advisor: 9 RLS-no-policy INFO (private tables intentionally default deny), 2 anonymous and 23 authenticated SECURITY DEFINER executable findings (review each intended caller and guards), leaked password protection WARN. No blanket certification. Review exposed event cancellation metadata, do not enter personal data in reasons. Actual Android notification/HTTP bridge callback and WA delivery not exercised; SQL bridge tests are not external callback tests.

## Backup before production approval
No actual production dump/restore performed; CLI/Docker unavailable in workspace and no backup connector. Never commit data dumps, passwords, tokens, private proofs or personal data to GitHub.
1. Keep production and staging credentials separate; owner obtains direct/session pooler connection in Supabase Connect privately; no password reset just to run audit.
2. On owner's trusted machine with current Supabase CLI and Docker, set private connection string in environment, verify target ref `urijsqkxagpmxxmfhwcv`, and use a private encrypted directory outside repository, permissions limited to owner. Current CLI:
   ```sh
   umask 077
   mkdir -p "$BACKUP_DIR"
   supabase db dump --remote="$PROD_DB_URL" -f "$BACKUP_DIR/roles.sql" --role-only
   supabase db dump --remote="$PROD_DB_URL" -f "$BACKUP_DIR/schema.sql"
   supabase db dump --remote="$PROD_DB_URL" -f "$BACKUP_DIR/data.sql" --use-copy --data-only -x storage.buckets_vectors -x storage.vector_indexes
   shasum -a 256 "$BACKUP_DIR/"*.sql > "$BACKUP_DIR/SHA256SUMS"
   ```
   Check CLI version/flags; older CLI uses --db-url. Avoid shell history / process exposure and redact all secrets.
3. Confirm backups include relevant Auth data, custom schemas, grants/RLS, triggers, edge function configs, booking, refund, receipts, bridge, notification ledgers; check managed-schema limitations. Export actual Storage files (booking evidence, event posters) separately via authorized Storage API, not DB metadata alone. Encrypt, verify checksums, retain offline/offsite copies.
4. Restore to isolated disposable local/project database (NOT production or shared staging), compare row counts, permissions, receipt IDs/amounts, RLS, owner and roles. Use production-like schema to rehearse zero-column/FK CASCADE conversion and subsequent RBAC candidate. Disable real webhook, payment and external push/WA credentials on clone.
5. Recheck production function fingerprints and counts just before rollout; backup again if changed. Stop on mismatched ref, schema drift, lock timeout, data inconsistency, missing tested backup or unreviewed high-risk security issue.

## Rollout order (not authorized yet)
- Close all final UAT/security gates; owner approval required at final exact commit and migration hashes.
- Maintenance window / pause new bookings and manual confirmation using an approved safe maintenance mechanism; snapshot transaction ledger and unresolved notices. Do not discard pending GoPay hints.
- Apply lifecycle candidate as one transaction with lock timeout; validate booking FK RESTRICT, 11 columns, triggers, audit table, ACL, pre/post row counts and existing payment functions.
- Apply separate `database/production/adm_03c_rbac_candidate.sql` only after confirming preflight. Establish SuperAdmin via approved owner account; reverify RBAC. No promotion of a staging-environment build to production; build main using production env only after approved merge.
- Smoke tests and monitoring for booking, refund, roster, notification and errors; no actual customer money test without owner consent.

## Rollback and stop criteria
- No-go if role bypass, overbooking, duplicate receipts, refund mismatch, unavailable API, migration timeout, or loss of data/audit.
- If SQL migration fails before commit: transaction rolls back; inspect failure, never force dependency drops.
- If code deployment fails: stop new writes via approved maintenance; revert Vercel to previously valid production deployment (baseline ID above) if available, retaining protections in database. Old UI hard-delete may fail by design; do NOT restore CASCADE or relax ACL. Prefer forward-fix using verified SQL and rollback-compatible UI. Do not promote preview built against staging into production.
- If RBAC rollout fails, revoke only newly enabled scoped grants via verified owner-authorized path; preserve existing owner/admin and full audit. Do not drop role/audit tables.
- If financial integrity issue: freeze confirmation/refund processing, preserve receipt/transaction keys, reconcile GoPay Merchant with ledger. Do not restore stale snapshot over newer receipts/bookings. Full DB restore only after separate explicit authorization and documented reconciliation of post-backup writes, rehearsed restore and storage validation.
- Verify state after rollback (login, public events, booking/reference uniqueness, QRIS, refund history, roster); record timestamp, migration hash, actor, incident, impacted records and recovery results.

References: https://supabase.com/docs/guides/platform/backups ; https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore ; https://vercel.com/docs/instant-rollback .
