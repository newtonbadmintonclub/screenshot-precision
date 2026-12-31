# ADM-03C.8 — Final Acceptance & Release Approval
Status: NO-GO production; 1 Januari 2027 WIB.
## Evidence
- APK preview build 293669c6-9d15-44cc-a1c2-0cb5632b80e2: FINISHED, no reported error, internal Android, commit 8b31abc520c7beead7a0e266d96405e3274aad64. [Build](https://expo.dev/accounts/newtonbadmintonclubmlg/projects/newton-badminton-club/builds/293669c6-9d15-44cc-a1c2-0cb5632b80e2). Install on test device only. Actual device login not tested.
- Web preview b5418d8218283bc55dd33d4c416d9424b9a9c934 READY at https://newtonbadmintonclub-9dnz65sr1-newton-badminton-club.vercel.app. No production deployment or main merge; main a5ea0f3cfaed3b8880d7cc5826349153981ceb03 as of this check.
- SQL regressions rerun on staging omezqvllcreewpcguftp after checking QRIS mode simulation: all five PASS with transaction rollback: adm_03c5_role_callback_regression, adm_03c5_lifecycle_regression, adm_03c6_public_quota_privacy, newton_admin_rbac_scopes, newton_admin_rbac_mabar. Covers role authorization, revoked scope, callback denial, lifecycle/refunds, waiting list, privacy and matching/check-in. Not an authenticated browser session test.
- Staging Auth dashboard: email and Google enabled, email confirmation enabled, anonymous sign-in disabled. Site URL was http://localhost:3000; one allowed redirect (APK callback). The web code requests /auth with optional redirect query and /reset-password. At the initial ADM-03C.8 check, website redirects were missing and password length was unconfirmed. See ADM-03C.8.1 outcome below.
## ADM-03C.8.1 — Staging Auth configuration (owner approved and saved)
Changed and verified in Supabase dashboard on staging project omezqvllcreewpcguftp only:
- Site URL: http://localhost:3000 -> https://newtonbadmintonclub-9dnz65sr1-newton-badminton-club.vercel.app.
- Redirect allowed list, verified after reload, 4 entries:
  - p9e9a4f92e9ce411692e194783d431599://oauth-callback (existing, preserved)
  - https://newtonbadmintonclub-9dnz65sr1-newton-badminton-club.vercel.app/auth
  - https://newtonbadmintonclub-9dnz65sr1-newton-badminton-club.vercel.app/auth?redirect=**
  - https://newtonbadmintonclub-9dnz65sr1-newton-badminton-club.vercel.app/reset-password
- Dashboard rejected backslashes in the proposed query glob, so saved unescaped question-mark glob; scope remains on the single exact preview host. End-to-end OAuth redirect matching and reset flow still require authenticated UAT. Do not use generic Vercel host wildcard. Use the approved fixed preview URL for this UAT.
- Server minimum password length was 6; changed to 12, successful save and verified after reload. No other Email provider settings changed. Leaked password protection requires Pro; no paid upgrade.
- No production configuration, database, merge or app release action. No user credentials accessed or changed.
- Rollback if authorized for staging: restore previous Site URL, remove only the three newly added website redirects, keep APK callback; retain stronger password length unless specifically approved for rollback. No production rollback needed.
Ref: https://supabase.com/docs/guides/auth/redirect-urls.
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

## ADM-03C.8.2 and ADM-03C.8.3 — Scoped login and stable staging
- Scoped login default routes Finance, Mabar, Membership to /admin only when existing environment guard is satisfied and server scope lookup succeeds; legacy Admin/owner path retained. Dashboard/RLS remain authorization boundary. Canonical relative redirects reject controls, backslash, external URLs and ambiguous encoded separators. Source commit dc176c047282e0001094eaf65299fabe567fe319. Previous local regression 15 files / 74 tests PASS; tsc --noEmit PASS.
- Verified Vercel branch alias targets READY preview dc176c047282e0001094eaf65299fabe567fe319, target null (preview), project prj_oaf36bF3SFShl0IcEPJcoc76LI1V.
- New stable Site URL (staging only): https://newtonbadmintonclub-git-feat-admin-50a32f-newton-badminton-club.vercel.app.
- Added exact host redirects /auth, /auth?redirect=**, /reset-password; UI confirmed seven entries total: three new, three previous preview redirects retained during transition, one existing APK callback unchanged. No wildcard across hosts. Admin owner explicitly approved stage changes. Previous specific preview entries can be retired after UAT; rollback restores previous Site URL and removes ONLY the three stable alias redirects if separately approved.
- Protected HTTP reads on stable alias: /, /auth, /auth?redirect=%2Fadmin, /reset-password, /admin, /api/public/events all 200. API returned empty events. HTTP responses are not authenticated user UAT. Vercel protection remains enabled; no broad bypass or production modifications.
- Rechecked staging QRIS mode simulation. adm_03c5_role_callback_regression, adm_03c5_lifecycle_regression, newton_admin_rbac_scopes all PASS after rollback. No real funds or notifications.
- End-to-end Google/email, actual role UI sessions, Android device, merchant delivery, WhatsApp delivery and actual backup/isolated restore remain unverified. Production remains NO-GO unless acceptance complete and separate owner approval.

## ADM-03C.8.4 — Final UAT regression rerun (1 Januari 2027 WIB)
- Owner Google device verification progressed, but final staging callback returned `bad_oauth_state / OAuth state has expired`. The staging auth database confirmed no owner sign-in, Google identity or session. Owner/legacy Admin mapping remained present. This is not a successful authenticated browser UAT; no authentication protections were weakened.
- Local frontend regression rerun: 15 files, 74 tests PASS; TypeScript noEmit exit 0. Backend staging project omezqvllcreewpcguftp: 13 SQL suites PASS after one legacy fixture correction. Each transaction was guarded by simulation mode and rolled back. No real payments, external sends, or persistent temporary role assignments.
- Suites: adm_03c5_role_callback_regression, adm_03c5_lifecycle_regression, adm_03c6_public_quota_privacy, newton_admin_rbac_scopes, newton_admin_rbac_mabar, newton_mabar_confirmation, newton_gopay_bridge, newton_gopay_notice_matching, newton_gopay_activation, newton_gopay_amount_mismatch, newton_gopay_manual_review, newton_gopay_proof_review, newton_gopay_reconciliation.
- Initially newton_gopay_manual_review failed because it assumed bookings could be manually verified without payment proof. Updated only the regression fixture to explicitly assert denial without proof, submit synthetic owned storage metadata for the two bookings, and expect pending_verification until approved. Updated expiry fixture to precede proof upload; the current server policy was not changed. Rerun PASS; test-only commit 7e71939a91927e90edb4302e9e41cd5dc07dae7e.
- Before/after: 9 events, 8 bookings, 6 users; QRIS simulation retained. SQL verifies all six roles, callback denial/replay, refund/reconciliation, and confirmed-player-only roster including mobile roster contract; not physical APK or authenticated role UI UAT. No production modifications. Concurrent requests across real independent sessions, owner browser login, role UI, Android APK, real-merchant bridge delivery, WhatsApp delivery, and actual backup/isolated restore remain acceptance gates. NO-GO production.

### Subsequent Google sign-in verification — 1 Januari 2027 WIB
- Staging recorded one new Google-linked login at 04:51 WIB with an active session. That user is a Pemain, not owner or Admin. Owner account still has no sign-in/session recorded. No account email or identifier of the other user is stored in this report.
- Read-only transactional SQL authorization test for the recently signed-in Pemain: admin_access_level() returned player; admin_list_role_accounts() and admin_scoped_finance_summary() denied access. Transaction rolled back; no permission or auth changes. Google login for a Pemain verified server-side; authenticated SuperAdmin UI remains pending. Browser was still on Google authentication and private account-page access was blocked; not used as evidence of authenticated admin UI. QRIS remains simulation. Production remains NO-GO.

### SuperAdmin Google sign-in and read-only backend UAT — 1 Januari 2027 WIB
- Owner's Google login and server session recorded at 05:05 WIB. Google identity linked; owner mapping remains valid. Under authenticated owner authorization context, admin_access_level() returned superadmin; legacy admin true; role management returned 1 staff account. The scoped-only finance RPC denied the owner as designed (it is intended exclusively for scoped Finance, while the full Admin dashboard uses regular RLS-protected reads). No permissions changed.
- Payment Center underlying read queries as authenticated owner: 1 pending verification, 3 verified QRIS receipts, 0 open reconciliation cases, 0 open booking refunds; bridge device listing returned array; 1 bridge signal visible. QRIS simulation confirmed.
- Roster integrity check: all 9 staging events had matching counts between confirmed bookings, newton_session_roster, and mobile_session_players; totals 1/1/1. This confirms backend consistency, not physical-device rendering.
- All queries read-only/rolled back. Owner separately reported successful sign-in; browser agent's separate session still redirected to sign-in, so authenticated UI inspection was not completed. Actual role UI tests, concurrent independent sessions, physical APK, real WhatsApp delivery, backup/restore remain open. No production activity. NO-GO production pending gates and owner approval.
