# ADM-03C.7 — Final Device UAT & Backup Validation
1 Januari 2027 (WIB). **NO-GO production.** Branch feat/admin-rbac-scopes only.

## Verified in this phase
- Expo account billing showed Free $0/month, 4 Android of 15 used before this build; estimate $0.00. No upgrade or paid add-on.
- Android internal preview build 293669c6-9d15-44cc-a1c2-0cb5632b80e2 triggered from 8b31abc520c7beead7a0e266d96405e3274aad64 (base directory expo, autoSubmit false). Build IN_PROGRESS at last check; installable artifact not yet available. The preview profile points to staging Supabase only.
- Vercel preview same SHA READY: https://newtonbadmintonclub-gco0si64r-newton-badminton-club.vercel.app. This is deployment readiness, not an authenticated UI approval.
- Staging QRIS get_newton_qris_mode() returns simulation. Edge Functions gopay-bridge v2, mobile-api v5 and player-push v1 are ACTIVE. This checks inventory, not actual device delivery.
- Existing Mabar WhatsApp helper produces message and wa.me URL only, staging preview rather than live send. Automatic in-app confirmation is distinct from automatic WhatsApp delivery. No live recipient contacted.
- Backup helper hardened: parsed URL exact production project, direct or session pooler 5432, rejects arbitrary query/host overrides, requires SSL, marks incomplete dumps. Only --db-url accepted; private URL typed on trusted machine, never committed. Offline tests simulate CLI (not database) and pass 11 cases: 2 valid targets with checksum, 8 rejected targets, failed dump remains incomplete. Re-run `bash scripts/adm_03c7_test_backup.sh`.
- Main baseline a5ea0f3cfaed3b8880d7cc5826349153981ceb03 verified unchanged after initial helper commit. No production DB, release, branch merge or WhatsApp send.

## Remaining gates (owner-assisted)
- APK installation on dedicated Android. Confirm environment staging and use exclusively stage-only credentials. Sign in, join, proof upload, simulate payment, verify as Finance or authorized Admin; roster only confirmed. Logout/revocation, empty/error and refresh/realtime. No real transfer, refund or QRIS payment.
- Browser: stage-only accounts for SuperAdmin, Operations, Finance, Mabar, Membership, Pemain. Check direct URLs, navigation, API denies, revoked scope behavior. No weakening of production.
- Bridge: do not re-pair production phone listener. Use separate test phone/temporary stage pairing and controlled synthetic notice; validate replay, duplicate and token revocation; merchant history remains source of truth.
- WhatsApp: confirm generated preview details; actual delivery only with approved staging recipient and sandbox; no external send on staging by default.
- Production read-only backup requires owner trusted machine, Supabase CLI, Docker, Python 3, encrypted directory outside Git. Run helper after coordinating quiet window. Check STATUS and SHA256SUMS; include Auth/custom schemas/roles/grants and separate Storage object export, reconcile booking and payment counts. Restore to isolated disposable database (not production/shared staging), check foreign keys, functions, RLS, counts, QRIS/refund ledger and audit entries. Do not treat logical dump status as successful restore. No real backup/restore yet.
- Production rollout and merge require separate explicit approval after manual UAT and backup/restore gate; no automatic release.
