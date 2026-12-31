# ADM-03C.8 — Final Acceptance & Release Approval
Status: NO-GO production; 1 Januari 2027 WIB.
## Evidence
- APK preview build 293669c6-9d15-44cc-a1c2-0cb5632b80e2: FINISHED, no reported error, internal Android, commit 8b31abc520c7beead7a0e266d96405e3274aad64. [Build](https://expo.dev/accounts/newtonbadmintonclubmlg/projects/newton-badminton-club/builds/293669c6-9d15-44cc-a1c2-0cb5632b80e2). Install on test device only. Actual device login not tested.
- Web preview b5418d8218283bc55dd33d4c416d9424b9a9c934 READY at https://newtonbadmintonclub-9dnz65sr1-newton-badminton-club.vercel.app. No production deployment or main merge; main a5ea0f3cfaed3b8880d7cc5826349153981ceb03 as of this check.
- SQL regressions rerun on staging omezqvllcreewpcguftp after checking QRIS mode simulation: all five PASS with transaction rollback: adm_03c5_role_callback_regression, adm_03c5_lifecycle_regression, adm_03c6_public_quota_privacy, newton_admin_rbac_scopes, newton_admin_rbac_mabar. Covers role authorization, revoked scope, callback denial, lifecycle/refunds, waiting list, privacy and matching/check-in. Not an authenticated browser session test.
- Staging Auth dashboard: email and Google enabled, email confirmation enabled, anonymous sign-in disabled. Site URL was http://localhost:3000; one allowed redirect (APK callback). The web code requests /auth with optional redirect query and /reset-password. Missing website redirect configuration is a release gate. No Auth settings changed. Minimum password length could not be confirmed; the app UI requires 12, server setting needs verification.
## Proposed staging-only settings (await owner approval)
Keep existing APK callback. Site URL = https://newtonbadmintonclub-9dnz65sr1-newton-badminton-club.vercel.app. Allow only this preview host, narrow paths /auth, /auth\\?redirect=** (escaped literal question mark as documented), /reset-password; verify exact redirect behavior, no wildcard over Vercel domains. Confirm server minimum password length at least 12; do not reduce a stricter existing setting. No changes to production Auth. Ref: https://supabase.com/docs/guides/auth/redirect-urls.
## Owner-assisted acceptance (record PASS/FAIL, not assumed)
| Test | Expected | Evidence required |
|---|---|---|
| Android install / sign in | Staging env, email/Google login, logout and signup/reset | screenshot with secrets/PII redacted |
| SuperAdmin | authorized role granting/revocation, audit | screenshots + rollback scope |
| Admin | operational menus, cannot grant owner/scope escalation | screenshot or error |
| Finance | scoped payment verification/refund, forbidden member edits | synthetic payment status + denial |
| Mabar | roster/check-in/matchmaking, no financial operation | confirmed roster and denied action |
| Membership | member scope only, denied payment verification | screenshot of result and denial |
| Pemain | own booking, no admin access or other user's data | app/website result |
| Join Mabar | QRIS simulation, verify, confirmed roster; no ticket | booking timeline and name in roster |
| Bridge | stage token and controlled test notice only, duplicates/replay revoked | stage log; no actual money |
| WhatsApp | preview exact session, name, amount; no live send by default | preview; delivery pending separate authorized sandbox |
| Backup | owner-operated encrypted dump, checksum and isolated restore | verified manifest/counts, no sensitive data in repository |
No real payment, refund, live WhatsApp or billed cloud emulator in this phase. Backup/restore not actually performed. Production approval remains blocked until all required gates clear.
