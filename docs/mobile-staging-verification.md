# Staging verification — 20 December 2026

Target: Supabase `omezqvllcreewpcguftp`, branch `feat/mobile-app-development` (tested source SHA 12aa647). No production writes, no merge, no Lovable usage or Vercel deployment.

## Migration blocker
The third connector attempt to apply original `0001_qris_payment_status.sql` returned `confirmation expired`; migration history still contains only three staging migrations. Do not circumvent the provider's confirmation. The owner can review and run `docs/mobile-staging-pending-migrations.sql` in the **staging** SQL editor; this combines pending mobile migrations in an atomic transaction with a known test dataset/empty baseline guard, preserving original SQL and skipping external schedulers. The SQL itself has not been executed or verified against the remote DB; inspect its outcome before subsequent tests. Manual execution will not automatically register the original migration history, so reconcile the actual schema with Git before any automatic migration integration.

## Tests
- Supabase REST (actual HTTPS, staging publishable key): events 200 (2 [TEST]), products 200 (2 [TEST]), event_quota 200 (2). Bookings, profiles, orders anonymous access 401 / 42501.
- Auth settings 200; attempted login with nonexistent synthetic account returned 400 invalid_credentials; positive email/Google authentication pending because official admin creation needs a staging-only secret or owner dashboard action. Do not copy production keys or real users. The manual SQL baseline guard requires zero Auth users, so create test users only after it passes.
- Storage anonymous private bucket list 200 empty, public posters list 200 empty; anonymous synthetic proof upload 400 RLS rejected. No authenticated upload or cross-user object test yet.
- TanStack Start local Vite server (explicit staging env; no deployment): /api/public/version, events and products 200, data confirmed synthetic; bookings/profile/orders 401 without JWT.
- Web typecheck pass, Vitest 28/28 in six files, web default build pass (Nitro Cloudflare target; not Vercel deployment validation).
- Expo configuration tests 7/7, native/web TypeScript pass; export Web/Android/iOS pass. Expo used actual staging DB URL/key and placeholder HTTPS API domain since no Vercel staging exists. No native APK/IPA, device test, or live authenticated Expo session claimed.
- Vercel Hobby account usage/eligibility not confirmed; auto-deploy remains blocked.

Next: owner runs reviewed staging migration; verify actual schema and RLS/advisors, create disposable users via Auth admin supported workflow, run positive Auth, booking/waitlist, proofs, order and cross-user/negative tests on staging. Only proceed with Vercel after approved quota/eligibility and isolation checks.
