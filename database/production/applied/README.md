# ADM-03D.10.3 — Production SQL execution archive

Verified 2027-01-03 WIB against Supabase production `urijsqkxagpmxxmfhwcv`.
Baseline GitHub `main`: `6a6d7a4c1ad7e2896a6b3d80521aab6533a4ee73`.

**Historical record only — DO NOT EXECUTE these SQL files.** Each SQL file below is the exact single statement payload recorded in `supabase_migrations.schema_migrations.statements[1]` for the listed version. Each file preserves the recorded bytes, transaction boundaries and statement/lock timeouts. SHA-256 and byte length are recorded in [manifest.json](manifest.json).

| Applied version (UTC) | Name | SHA-256 |
|---|---|---|
| 20270101014504 | [adm_03c4_schedule_lifecycle_candidate](20270101014504_adm_03c4_schedule_lifecycle_candidate.sql) | `fee077d52c3121acb9ccc02f03a35bdb8502deee7df138c03d4a72fe21d61fda` |
| 20270101014527 | [adm_03c6_public_quota_privacy_candidate](20270101014527_adm_03c6_public_quota_privacy_candidate.sql) | `805fe9bc024423b6530efd678314338fd982f7df4c05a07e6cc8839e92e8c507` |
| 20270101014547 | [adm_03c_rbac_candidate](20270101014547_adm_03c_rbac_candidate.sql) | `fa05dd07ca1e920ba44148e4b533740fb1b71faec45e966cade3bec5dbaab39f` |
| 20270101014615 | [adm_03d5_compatibility_security_candidate](20270101014615_adm_03d5_compatibility_security_candidate.sql) | `3199a7e11b9137af120dc3e4fb8e52d1987c58fc96b922c76f3ca5d7fcbfc163` |
| 20270102162859 | [adm_03d10_1_rpc_private_security_closure](20270102162859_adm_03d10_1_rpc_private_security_closure.sql) | `72403084a074e67821ad80f9b82b67f93a983b4518e6139cf1c4483bc8aa8633` |

## Scope and reconciliation

- 36 total production migration records; **5** ADM release SQL payloads archived; remaining 31 historical migration versions/names listed for inventory only. The older 31 SQL payloads are not copied, reproduced, or revalidated by this PR.
- The 4 approved ADM-03D.8 candidates (2027-01-01) retain the approved substantive statements. The first three include the executed 60-second transaction timeout; fourth includes the executed transaction wrapper and 5/60-second lock/statement timeouts. No application logic differs.
- The 24-RPC hardening migration (2027-01-02) matches approved GitHub candidate commit `7dcd3c76ee8c57688c6478c606aea9b591da169b` byte-for-byte. Actual production state was verified: 24 private definer functions, 0 public SECURITY DEFINER functions executable by client roles, 48/48 public tables with RLS.
- Rollback SQL is archived separately under [rollback](../rollback/20270102162859_adm_03d10_1_rpc_private_security_closure_rollback.sql). It has **not** been executed on production. The previously tested staging variant covered 23 actual RPCs; this approved candidate can only be executed after another preflight and explicit authorization. It does not replace a backup/restore.
- Existing candidate files remain unchanged for review provenance. The `supabase/migrations` directory and generated Lovable schema are intentionally untouched: past DB and GitHub migration versions do not align one-to-one and production and staging have different histories. This follows [ADM-03D.5 compatibility](../../../docs/ADM-03D.5-compatibility-security.md).
- Do not run `supabase db push`, `supabase migration repair`, replay, rename or reapply these archives. A full automated migration history reconciliation is a separate task, requiring verification of each older migration per environment and separate approval before modifying DB history.
- This PR does NOT include the social-oauth code change or blocked Scheduler pg_net/token hardening. It does not trigger Vercel deployment on the sync branch and is not a production release; merge and any deployment require separate approval.

## Integrity check (read-only)

For a checked-out copy, compute SHA-256 hashes of the five archive files using a local hashing tool. Compare with manifest.json; no database credentials required. To compare against production, an authorized operator can read only the five known version records and calculate `encode(sha256(convert_to(statements[1], 'UTF8')), 'hex')`, after checking statement count equals one. No need to run the archived SQL.
