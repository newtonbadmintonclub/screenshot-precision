BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
-- ADM-03D.5 candidate. DO NOT execute on production without explicit approval.
-- Preserve the existing callback signature and payment provider separation.
DO $preflight$
BEGIN
  IF md5(pg_get_functiondef('public.confirm_qris_payment(text,text,integer)'::regprocedure)) <> '26a5952b0b1308729aa308a895c047e5' THEN
    RAISE EXCEPTION 'Unexpected legacy callback definition; stop and reconcile schema';
  END IF;
  IF to_regprocedure('newton_admin_access.has_scope(text)') IS NULL OR
     NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime' AND NOT puballtables) THEN
    RAISE EXCEPTION 'Missing RBAC or explicit Realtime publication';
  END IF;
END $preflight$;

CREATE TABLE public.newton_xendit_callback_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
  received_amount integer NOT NULL CHECK(received_amount > 0),
  reason text NOT NULL CHECK(reason IN ('amount_mismatch','schedule_closed','booking_cancelled','payment_expired','invalid_booking_state')),
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(booking_id, received_amount, reason)
);
ALTER TABLE public.newton_xendit_callback_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.newton_xendit_callback_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.newton_xendit_callback_reviews TO authenticated, service_role;
CREATE POLICY xendit_reviews_finance_read ON public.newton_xendit_callback_reviews FOR SELECT TO authenticated
USING ((SELECT public.has_role(auth.uid(),'admin'::public.app_role)) OR (SELECT newton_admin_access.has_scope('finance')));

CREATE OR REPLACE FUNCTION public.confirm_qris_payment(_qr_id text, _reference text, _amount integer)
RETURNS public.bookings LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $callback$
DECLARE b public.bookings; e public.events; bid uuid; eid uuid; why text;
BEGIN
  IF _qr_id IS NULL OR btrim(_qr_id)='' OR length(_qr_id)>100 OR
     _reference IS NULL OR btrim(_reference)='' OR length(_reference)>100 OR
     _amount IS NULL OR _amount<=0 THEN
    RAISE EXCEPTION 'invalid payment callback';
  END IF;
  SELECT id,event_id INTO bid,eid FROM public.bookings
    WHERE xendit_qr_id=_qr_id AND code=_reference AND payment_method='qris' AND payment_provider='xendit';
  IF NOT FOUND THEN RAISE EXCEPTION 'booking not found'; END IF;
  -- Same lock order as cancellation/booking RPCs: event then booking.
  SELECT * INTO e FROM public.events WHERE id=eid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking not found'; END IF;
  SELECT * INTO b FROM public.bookings WHERE id=bid AND event_id=eid AND xendit_qr_id=_qr_id
    AND code=_reference AND payment_method='qris' AND payment_provider='xendit' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking not found'; END IF;
  IF _amount<>b.amount THEN
    why:='amount_mismatch';
  ELSIF b.status='confirmed' AND b.paid_at IS NOT NULL THEN
    RETURN b; -- replay; do not notify or pay twice
  ELSIF b.status='cancelled' THEN
    why:='booking_cancelled';
  ELSIF e.status<>'active' OR e.deleted_at IS NOT NULL OR e.starts_at<=clock_timestamp() THEN
    why:='schedule_closed';
  ELSIF b.status<>'awaiting_payment' OR b.paid_at IS NOT NULL THEN
    why:='invalid_booking_state';
  ELSIF b.payment_expires_at IS NULL OR b.payment_expires_at<=clock_timestamp() THEN
    why:='payment_expired';
  END IF;
  IF why IS NOT NULL THEN
    INSERT INTO public.newton_xendit_callback_reviews(booking_id,received_amount,reason)
      VALUES(b.id,_amount,why) ON CONFLICT (booking_id,received_amount,reason) DO NOTHING;
    RETURN b; -- durable review record, no participant/booking mutation or refund
  END IF;
  UPDATE public.bookings SET status='confirmed',paid_at=clock_timestamp(),updated_at=clock_timestamp()
    WHERE id=b.id RETURNING * INTO b;
  INSERT INTO public.notifications(user_id,kind,title,message)
    VALUES(b.user_id,'booking','Booking Terkonfirmasi 🎉',public.newton_mabar_confirmation_text(b.id));
  RETURN b;
END $callback$;
REVOKE ALL ON FUNCTION public.confirm_qris_payment(text,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_qris_payment(text,text,integer) TO service_role;

-- Public invalidation only; no event IDs, lifecycle notes, actor IDs, or booking data.
CREATE TABLE public.newton_schedule_signal (
  id boolean PRIMARY KEY DEFAULT true CHECK(id),
  revision uuid NOT NULL DEFAULT gen_random_uuid()
);
INSERT INTO public.newton_schedule_signal(id) VALUES(true);
ALTER TABLE public.newton_schedule_signal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.newton_schedule_signal FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.newton_schedule_signal TO anon, authenticated, service_role;
CREATE POLICY newton_schedule_signal_public_read ON public.newton_schedule_signal FOR SELECT TO anon, authenticated USING(true);
CREATE FUNCTION newton_admin_access.bump_schedule_signal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $signal$
BEGIN
  UPDATE public.newton_schedule_signal SET revision=gen_random_uuid() WHERE id=true;
  RETURN NULL;
END $signal$;
REVOKE ALL ON FUNCTION newton_admin_access.bump_schedule_signal() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER newton_events_schedule_signal AFTER INSERT OR UPDATE OR DELETE ON public.events
FOR EACH STATEMENT EXECUTE FUNCTION newton_admin_access.bump_schedule_signal();
DO $publication$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='events') THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.events;
  END IF;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.newton_schedule_signal;
END $publication$;

COMMIT;