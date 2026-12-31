# ADM-02 — Payment Center

Admin Hub → Payment Center centralizes existing Mabar payment operations:
- QRIS Payment Bridge: device pairing and candidate suggestions; a notification is never a payment receipt.
- Verifikasi: defaults to pending verification, with exact booking-code focus when opened from a candidate. Confirm only against the actual merchant history and uploaded proof.
- Rekonsiliasi: the existing GoPay exception ledger (late, cancelled, duplicate, wrong amount), status filtering and exact booking-ID focus. Existing RPCs control all write actions.
- Refund: existing booking refund process, with QRIS exceptions routed to Rekonsiliasi. No funds are sent by this app.
- Riwayat: verified GoPay receipt references and paid booking records, not a settlement or bank balance. These lists can describe the same payment; do not sum them.

The Booking menu retains contextual payment actions and a shortcut to the new center; Keuangan retains its existing refund access. No schema, policy, token, payment logic, or WhatsApp sending provider changes. The center is gated to the official production host or pinned isolated staging database; preview builds pointing at production are blocked. The existing Admin route and RLS remain authoritative for access.

Staging acceptance (synthetic records only):
1. Open Payment Center as Admin; confirm tabs and metrics. Non-admin must not access the Admin route.
2. Pick a QRIS candidate, check exact booking code, verify only with the existing merchant review flow and proof. Ambiguous candidates remain unconfirmed.
3. Review duplicate / mismatch / late exception and confirm its status without sending funds. Refund completion is only recorded after independently verified refund; do not use real funds in staging.
4. Verify the receipt history, paid booking history and roster changes; no ticket should be required.
5. Check that unauthorised requests fail and that a preview pointing to production cannot render the workspace.

Do not merge or activate production until staging acceptance is complete and approved. Club Store payments remain in Keuangan/Club Store.
