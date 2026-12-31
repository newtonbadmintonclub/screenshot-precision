# ADM-03 — Owner and Admin role management

## Staging rollout
- Backend bootstrap executed on the isolated staging project only. Existing verified club Admin (newtonbadmintonclub@gmail.com) is bound by UUID as the single owner; no new operational Admin is granted. The owner row is not exposed. Production was not modified.
- SQL source: database/staging/newton_admin_roles.sql. This is a portable reviewed SQL bootstrap, not a CLI migration history entry. After explicit production approval, verify the owner and existing role/policy dependencies before applying once to production. Never rerun blindly.
- Public RPCs are invoker wrappers, with execute restricted to authenticated sessions. Private definer functions use a fixed search_path and current auth.uid(); owner authorization is determined from protected DB records, not the frontend or user_metadata. Private tables have RLS without client policies by design and no direct client grants. Existing user_roles direct privileges are reduced to authenticated SELECT with existing own-row RLS. The owner still has the existing legacy admin role.
- The owner account cannot be demoted or transferred through this panel. The foreign key prevents deleting the owner account while it owns the system; a future approved owner transfer/recovery requires a trusted database administrator. No MFA enforcement added in this phase; configure MFA before routinely granting production administrator privileges.
- Role changes target a registered account UUID, require explicit confirmation and a reason, preserve the user account and existing records, and record a server-side audit event. Repeated requests are idempotent. No direct access to the audit table.
- The Admin Hub rechecks access periodically, and backend role functions recheck on each call. This module is blocked on previews with a production database. Existing Admin modules use the legacy policy model; nothing in their privileges changes in this stage.

## Roles currently implemented
SuperAdmin: existing operational Admin permissions plus privileged account lookup, listing, grant/revoke of Admin access, and 30 latest role audit entries.
Admin Operasional: existing broad Admin permissions, no role management.
Pemain: existing user role; no role management.

## Restricted roles: NOT enabled
Production has dozens of policies and functions using the broad admin role. Never assign that role as a substitute for narrower roles. The next RBAC increment must inventory and migrate all relevant RLS, Storage policies, server routes and RPC guards, with negative cross-module tests:
- Admin Keuangan: payment review, reconciliation, refund, financial reporting; no user administration or unrelated data.
- Admin Mabar: schedule, waiting list, attendance, matchmaking; no payment verification/refund or unrelated player contact access.
- Admin Membership: verified member profile administration, no financial operations.
No restricted role is assignable or claims effective access yet.

## QA
The rollback SQL test checks owner protection, grant/revoke, idempotency, audit, denial for Admin and Pemain, and grants. Test only staging. The web tests mock calls and confirm explicit action and fail-closed behavior. A real owner sign-in and production migration still need approval.
