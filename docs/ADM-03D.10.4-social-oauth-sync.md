# ADM-03D.10.4 — Production social-oauth source synchronization

Verified 2027-01-03 WIB. Production project `urijsqkxagpmxxmfhwcv`. Baseline main `82e54dcfaf18a02434a1fe6c7f6a770047cf81f8`.

## Scope
- `social-oauth` production version **21**, ACTIVE, `verify_jwt=false` (unchanged; required by OAuth provider callback; authenticated privileged actions have handler authorization).
- Both deployed source files match approved commit `7dcd3c76ee8c57688c6478c606aea9b591da169b` byte-for-byte: `supabase/functions/social-oauth/index.ts` and `supabase/functions/_shared/social-worker-auth.ts`. Only the internal refresh-due Bearer validation/import differs from main in the OAuth entrypoint.
- Shared helper is copied exactly, including the currently unused `hasSchedulerToken` export. No scheduler token is configured or activated by this PR. `social-media-scheduler/index.ts` is unchanged and matches production v11 (`verify_jwt=true`). The pg_net privilege blocker stays separate; **never merge the full blocked candidate branch to include scheduler hardening**.
- This source sync does not change Supabase config, deploy an Edge Function, mutate either database, change authentication settings, initiate provider refresh/publication, build an APK, or deploy Vercel. Vercel disabled for this branch. Merge to main may cause a normal Vercel automatic deployment; request approval separately.

## Verification
Run `node --test supabase/functions/tests/social-oauth-auth.test.mjs` under Node 24. All 6 tests passed using actual OAuth handler code with in-memory DB/HTTP mocks and synthetic credentials:
- Service Bearer accepted, malformed/absent/wrong credentials denied.
- Only valid worker accesses refresh query; missing secret fails closed.
- Approved CORS origin and unrelated origin behavior.
- Provider cancellation callback remains redirect (no real provider calls).

Production logs from after v21 deployment (2027-01-02T16:29:52Z) through this audit: OAuth 122/122 HTTP 200, Scheduler 120/120 HTTP 200, zero observed HTTP 401 or 500 for either in that window. This is runtime evidence, not a full connected-provider token-refresh or publication UAT. No real credentials read or stored.

Existing production functionality is already on v21, so no redeployment required. Any future authorized function deploy must preserve `verify_jwt=false` for social-oauth only, include the shared helper, and run post-deploy regression. No rollout of scheduler token/security remediation until managed pg_net permissions are resolved.
