BEGIN;
-- Rollback of the candidate RPC facade migration only; never use CASCADE.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;
DO $rollback$
DECLARE item record; private_oid oid; facade_oid oid; moved_count integer := 0;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('accept_waitlist_offer', 'uuid,text', false),
    ('admin_create_bridge_device', '', false),
    ('admin_list_bridge_devices', '', false),
    ('admin_record_gopay_exception', 'uuid,text,integer,timestamp with time zone,text,boolean', false),
    ('admin_record_order_payment', 'uuid,text,text', false),
    ('admin_reject_gopay', 'uuid,text,boolean', false),
    ('admin_review_booking', 'uuid,text,uuid,text', false),
    ('admin_revoke_bridge_device', 'uuid', false),
    ('admin_update_gopay_exception', 'uuid,text,text,text,boolean', false),
    ('admin_update_refund_status', 'uuid,text,text,text', false),
    ('admin_verify_gopay', 'uuid,text,integer,timestamp with time zone,boolean', false),
    ('book_event', 'uuid,text,text,text,text', false),
    ('cancel_event', 'uuid,text', false),
    ('event_quota', '', true),
    ('get_newton_qris_mode', '', true),
    ('has_role', 'uuid,app_role', false),
    ('manage_event_lifecycle', 'uuid,text,text', false),
    ('mobile_session_players', 'uuid', false),
    ('my_player_activity', '', false),
    ('newton_session_roster', 'uuid', false),
    ('place_order', 'uuid,integer,text,text', false),
    ('player_push', 'text,text', false),
    ('request_booking_change', 'uuid,text,text,text,text', false),
    ('submit_booking_transfer_proof', 'uuid,text', false)
  ) AS v(fn,argtypes,expected_anon) LOOP
    private_oid := to_regprocedure(format('newton_rpc_private.%I(%s)',item.fn,item.argtypes));
    facade_oid := to_regprocedure(format('public.%I(%s)',item.fn,item.argtypes));
    IF private_oid IS NULL OR facade_oid IS NULL
      OR NOT (SELECT prosecdef FROM pg_proc WHERE oid=private_oid)
      OR (SELECT prosecdef FROM pg_proc WHERE oid=facade_oid)
      OR (SELECT prosrc FROM pg_proc WHERE oid=facade_oid) NOT LIKE 'SELECT * FROM newton_rpc_private.%'
    THEN RAISE EXCEPTION 'Unexpected or changed RPC %; stop rollback',item.fn; END IF;
    EXECUTE format('DROP FUNCTION public.%I(%s) RESTRICT',item.fn,pg_get_function_identity_arguments(facade_oid));
    EXECUTE format('ALTER FUNCTION newton_rpc_private.%I(%s) SET SCHEMA public',item.fn,pg_get_function_identity_arguments(private_oid));
    moved_count := moved_count+1;
  END LOOP;
  IF moved_count<>24 THEN RAISE EXCEPTION 'Rollback inventory mismatch'; END IF;
END $rollback$;
DROP SCHEMA newton_rpc_private RESTRICT;

NOTIFY pgrst, 'reload schema';
COMMIT;
