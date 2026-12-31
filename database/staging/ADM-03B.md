# ADM-03B — RBAC (staging only)
Requires ADM-03A owner bootstrap, QRIS, lifecycle and attendance migrations. Apply the SQL increment only in the isolated staging database. It captures existing staging finance RPC bodies: diff production against those bodies before planning a separate production migration. Do not run on production unchanged.
 
- A verified ordinary player may have one scope: finance, mabar, membership; never broad admin simultaneously. Only SuperAdmin assigns or revokes roles. No staff were permanently assigned by tests.
- Finance: payment bookings, proof files, QRIS manual review, reconciliation, refund status, payment summaries. Bridge device creation/revocation and cancellation/swap approval remain broad admin only. No automatic transfer of money. No store or operating expense module in this scope.
- Mabar: projected confirmed/waitlist roster (no phone or transaction amount), future empty active schedule creation/editing, check-in and matchmaking. Booking-bearing schedules, cancellation, archive and posters remain broad admin only.
- Membership: verified ordinary player profiles only, edits name/WhatsApp/level; no transaction access or staff editing.
- Ordinary player permissions are retained. Scoped dashboard caches are isolated by user and role; database is authoritative. Scope changes are audited; scoped schedule, attendance, matchmaking and profile mutations log the actor and target.
 
Tests: execute database/tests/newton_admin_rbac_scopes.sql and database/tests/newton_admin_rbac_mabar.sql only on staging (four verified ordinary staging players and one owner required; rolled back). TypeScript and Vitest must pass. Before production compare RLS, grants, RPCs, storage and other modules; rehearse migration and rollback and validate real role logins on a staging preview. No production deployment is authorized by this increment.
