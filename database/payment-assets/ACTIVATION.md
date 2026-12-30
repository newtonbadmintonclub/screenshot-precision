# Rollout GoPay Merchant QRIS
- Web uses the verified public static merchant QR, only displayed when the database reports live and the browser connects to production. Staging simulation does not display a payable QR.
- Apply the four GoPay migrations in chronological order (manual_review, proof_review, reconciliation, amount_mismatch) then newton_gopay_activation.sql. Production mode starts disabled; existing gateway bookings stay mapped to xendit. On isolated staging, seed simulation instead of disabled.
- Validate staging tests and the deployed commit before enabling. Only a database operator may change the setting:
  `update public.newton_qris_config set mode='live' where singleton;`
- Emergency disable: `update public.newton_qris_config set mode='disabled' where singleton;`. This prevents new QRIS booking and hides payment instructions; existing claims can still be reviewed. A static QR copied earlier cannot be revoked by the website.
- Players pay the exact booking amount, upload private proof before hold expires and wait for Admin to match a unique completed GoPay Merchant transaction. Do not confirm from bank receipt or notification alone. See PROOF-MATCHING.md.
- Existing Android app booking defaults to transfer in production; initial QRIS checkout is via the website (including Android browser). No unofficial API, password, OTP, notification listener or external paid payment gateway is needed.
- Refunds are manually initiated by an authorized operator in GoPay Merchant. The system only records the outcome and unique reference. Never refund twice.
