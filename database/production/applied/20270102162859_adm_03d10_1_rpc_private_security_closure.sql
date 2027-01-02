-- Manual candidate only. Verify API schemas before execution.
BEGIN;
-- ADM-03D.10.1 candidate: move existing SECURITY DEFINER bodies to an unexposed schema.
-- Preserve original OIDs, body, grants, argument defaults, return types and volatility.
-- Public RPC facades are SECURITY INVOKER, not a new privilege grant.
-- Precondition: newton_rpc_private must NOT be in PostgREST exposed schemas.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;
CREATE SCHEMA newton_rpc_private;
REVOKE ALL ON SCHEMA newton_rpc_private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA newton_rpc_private TO anon, authenticated, service_role;

DO $hardening$
DECLARE
  item record;
  f record;
  oid_to_move oid;
  arguments_sql text;
  result_sql text;
  identity_sql text;
  invoke_sql text;
  wrapper_body text;
  accessible_anon boolean;
  accessible_auth boolean;
  accessible_service boolean;
  moved_count integer := 0;
BEGIN
  IF (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.prosecdef
      and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))) <> 24 THEN
    RAISE EXCEPTION 'Unexpected public SECURITY DEFINER inventory; stop and re-audit';
  END IF;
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
  ) AS v(fn, argtypes, expected_anon)
  LOOP
    oid_to_move := to_regprocedure(format('public.%I(%s)',item.fn,item.argtypes));
    IF oid_to_move IS NULL THEN RAISE EXCEPTION 'Missing expected RPC %', item.fn; END IF;
    SELECT * INTO f FROM pg_proc WHERE oid=oid_to_move;
    accessible_anon := has_function_privilege('anon',oid_to_move,'EXECUTE');
    accessible_auth := has_function_privilege('authenticated',oid_to_move,'EXECUTE');
    accessible_service := has_function_privilege('service_role',oid_to_move,'EXECUTE');
    IF NOT f.prosecdef OR accessible_anon IS DISTINCT FROM item.expected_anon OR NOT accessible_auth
      OR f.prokind <> 'f' OR f.provariadic <> 0 OR f.proisstrict OR f.proleakproof OR f.proparallel <> 'u'
      OR EXISTS (SELECT 1 FROM aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) acl
          WHERE acl.privilege_type='EXECUTE' AND acl.grantee NOT IN
           (f.proowner, 'anon'::regrole::oid, 'authenticated'::regrole::oid, 'service_role'::regrole::oid))
      THEN RAISE EXCEPTION 'Unexpected signature, properties or ACL for %',item.fn;
    END IF;
    arguments_sql := pg_get_function_arguments(oid_to_move);
    result_sql := pg_get_function_result(oid_to_move);
    identity_sql := pg_get_function_identity_arguments(oid_to_move);
    SELECT coalesce(string_agg('$'||n::text, ', ' ORDER BY n),'') INTO invoke_sql
      FROM generate_series(1,f.pronargs) AS n;
    EXECUTE format('ALTER FUNCTION public.%I(%s) SET SCHEMA newton_rpc_private',item.fn,identity_sql);
    wrapper_body := format('SELECT * FROM newton_rpc_private.%I(%s)',item.fn,invoke_sql);
    EXECUTE format('CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE sql %s SECURITY INVOKER SET search_path TO %L AS %L',
      item.fn, arguments_sql, result_sql, CASE f.provolatile WHEN 'i' THEN 'IMMUTABLE' WHEN 's' THEN 'STABLE' ELSE 'VOLATILE' END, '',wrapper_body);
    EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon, authenticated, service_role',item.fn,identity_sql);
    IF accessible_anon THEN EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO anon',item.fn,identity_sql); END IF;
    IF accessible_auth THEN EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated',item.fn,identity_sql); END IF;
    IF accessible_service THEN EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO service_role',item.fn,identity_sql); END IF;
    moved_count := moved_count+1;
  END LOOP;
  IF moved_count <> 24 OR EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prosecdef AND
    (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE'))
  ) THEN RAISE EXCEPTION 'RPC hardening inventory check failed'; END IF;
END $hardening$;

NOTIFY pgrst, 'reload schema';
COMMIT;
