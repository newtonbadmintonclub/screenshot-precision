-- Staging simulation only; all fixtures and permission changes rolled back.
BEGIN;
DO $fixture$
DECLARE p uuid; e uuid; i int; before_rev uuid;
BEGIN
  IF public.get_newton_qris_mode()<>'simulation' THEN RAISE EXCEPTION 'Staging simulation required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='newton_schedule_signal' AND attnames::text[] = ARRAY['id','revision']::text[]) OR
    EXISTS(SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename IN ('events','newton_xendit_callback_reviews')) THEN RAISE EXCEPTION 'Unexpected publication'; END IF;
  SELECT u.id INTO p FROM auth.users u WHERE email_confirmed_at IS NOT NULL AND NOT public.has_role(u.id,'admin'::public.app_role)
    AND NOT EXISTS(SELECT 1 FROM nbc_mobile.devices d WHERE d.player=u.id) ORDER BY u.id LIMIT 1;
  IF p IS NULL THEN RAISE EXCEPTION 'Need device-free staging player'; END IF;
  PERFORM set_config('d5.player',p::text,true);
  PERFORM set_config('d5.ref','D5-'||gen_random_uuid()::text,true);
  PERFORM set_config('d5.owner',(SELECT user_id::text FROM newton_admin_access.owner_account),true);
  SELECT revision INTO before_rev FROM public.newton_schedule_signal;
  -- Only bypass the new-provider assignment for synthetic historical Xendit rows.
  -- DDL and fixtures are transaction-local; reenable before running callback.
  ALTER TABLE public.bookings DISABLE TRIGGER assign_newton_payment_provider;
  FOR i IN 1..6 LOOP
    INSERT INTO public.events(title,starts_at,time_slots,price,quota_max)
      VALUES('[ADM03D5] synthetic '||i,now()+interval '2 days','19-21',1000,5) RETURNING id INTO e;
    INSERT INTO public.bookings(code,event_id,user_id,player_name,whatsapp,level,payment_method,payment_provider,status,amount,xendit_qr_id,payment_expires_at)
    VALUES(current_setting('d5.ref')||'-'||i,e,p,'Pemain Uji','0800000000','Beginner','qris','xendit',
      CASE WHEN i=4 THEN 'cancelled' ELSE 'awaiting_payment' END,1000,current_setting('d5.ref')||'-QR-'||i,
      CASE WHEN i=3 THEN now()-interval '1 minute' ELSE now()+interval '1 hour' END);
    IF i=5 THEN UPDATE public.events SET starts_at=now()-interval '1 day' WHERE id=e; END IF;
  END LOOP;
  ALTER TABLE public.bookings ENABLE TRIGGER assign_newton_payment_provider;
  IF before_rev=(SELECT revision FROM public.newton_schedule_signal) THEN RAISE EXCEPTION 'Schedule signal not updated'; END IF;
  IF has_function_privilege('anon','public.confirm_qris_payment(text,text,integer)','execute') OR
    has_function_privilege('authenticated','public.confirm_qris_payment(text,text,integer)','execute') OR
    NOT has_function_privilege('service_role','public.confirm_qris_payment(text,text,integer)','execute') THEN RAISE EXCEPTION 'Callback grants'; END IF;
  IF has_table_privilege('anon','public.newton_schedule_signal','update') OR has_table_privilege('authenticated','public.newton_schedule_signal','update') OR
    has_table_privilege('authenticated','public.newton_xendit_callback_reviews','insert') OR has_table_privilege('anon','public.newton_xendit_callback_reviews','select') THEN RAISE EXCEPTION 'Unsafe ACL'; END IF;
  PERFORM set_config('d5.notice_count',(SELECT count(*)::text FROM public.notifications WHERE user_id=p AND title='Booking Terkonfirmasi 🎉'),true);
END $fixture$;
SET LOCAL ROLE service_role;
DO $callbacks$
DECLARE ref text:=current_setting('d5.ref'); b public.bookings; i int;
BEGIN
  b:=public.confirm_qris_payment(ref||'-QR-1',ref||'-1',1000);
  IF b.status<>'confirmed' OR b.paid_at IS NULL THEN RAISE EXCEPTION 'Exact valid amount not confirmed'; END IF;
  PERFORM public.confirm_qris_payment(ref||'-QR-1',ref||'-1',1000);
  PERFORM public.confirm_qris_payment(ref||'-QR-2',ref||'-2',900);
  PERFORM public.confirm_qris_payment(ref||'-QR-2',ref||'-2',1100);
  PERFORM public.confirm_qris_payment(ref||'-QR-2',ref||'-2',1100);
  FOR i IN 3..5 LOOP
    PERFORM public.confirm_qris_payment(ref||'-QR-'||i,ref||'-'||i,1000);
  END LOOP;
  BEGIN PERFORM public.confirm_qris_payment('unknown','unknown',1000); RAISE EXCEPTION 'UNEXPECTED'; EXCEPTION WHEN OTHERS THEN IF sqlerrm<>'booking not found' THEN RAISE; END IF; END;
  BEGIN PERFORM public.confirm_qris_payment(ref||'-QR-6',ref||'-6',0); RAISE EXCEPTION 'UNEXPECTED'; EXCEPTION WHEN OTHERS THEN IF sqlerrm<>'invalid payment callback' THEN RAISE; END IF; END;
END $callbacks$;
RESET ROLE;
DO $invariants$
DECLARE ref text:=current_setting('d5.ref'); p uuid:=current_setting('d5.player')::uuid;
BEGIN
  IF (SELECT count(*) FROM public.bookings WHERE code LIKE ref||'-%' AND status='confirmed' AND paid_at IS NOT NULL)<>1 THEN RAISE EXCEPTION 'Invalid confirmation'; END IF;
  IF (SELECT count(*) FROM public.newton_xendit_callback_reviews r JOIN public.bookings b ON b.id=r.booking_id WHERE b.code LIKE ref||'-%')<>5 THEN RAISE EXCEPTION 'Review dedup/count'; END IF;
  IF (SELECT count(DISTINCT reason) FROM public.newton_xendit_callback_reviews r JOIN public.bookings b ON b.id=r.booking_id WHERE b.code LIKE ref||'-%')<>4 THEN RAISE EXCEPTION 'Review reasons'; END IF;
  IF (SELECT count(*) FROM public.notifications WHERE user_id=p AND title='Booking Terkonfirmasi 🎉')<>current_setting('d5.notice_count')::int+1 THEN RAISE EXCEPTION 'Notification replay'; END IF;
  IF EXISTS(SELECT 1 FROM public.refund_requests r JOIN public.bookings b ON b.id=r.booking_id WHERE b.code LIKE ref||'-%') THEN RAISE EXCEPTION 'Unexpected refund'; END IF;
END $invariants$;
SET LOCAL ROLE anon;
DO $$BEGIN
 IF (SELECT count(*) FROM public.newton_schedule_signal)<>1 THEN RAISE EXCEPTION 'Signal not public'; END IF;
 BEGIN PERFORM id FROM public.newton_xendit_callback_reviews; RAISE EXCEPTION 'UNEXPECTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('d5.player'),true);
DO $$BEGIN
 IF EXISTS(SELECT 1 FROM public.newton_xendit_callback_reviews) THEN RAISE EXCEPTION 'Player can read reviews'; END IF;
END$$;
SELECT set_config('request.jwt.claim.sub',current_setting('d5.owner'),true);
DO $$BEGIN
 IF (SELECT count(*) FROM public.newton_xendit_callback_reviews)<5 THEN RAISE EXCEPTION 'Owner cannot read reviews'; END IF;
 PERFORM public.admin_set_scoped_role(current_setting('d5.player')::uuid,'finance','ADM03D5 rollback UAT');
END$$;
SELECT set_config('request.jwt.claim.sub',current_setting('d5.player'),true);
DO $$BEGIN
 IF (SELECT count(*) FROM public.newton_xendit_callback_reviews)<5 THEN RAISE EXCEPTION 'Finance cannot read reviews'; END IF;
END$$;
RESET ROLE;
SELECT 'PASS: callback exact/replay/under/over/expired/cancelled/closed/unknown, review RLS, notification once, Realtime signal, no refund' AS result;
ROLLBACK;
