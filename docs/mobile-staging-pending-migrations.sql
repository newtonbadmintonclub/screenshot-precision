-- MANUAL REVIEW / EXECUTION ONLY, in Supabase SQL Editor for
-- newton-bc-mobile-staging (omezqvllcreewpcguftp).
-- NEVER run in Production or configure this as a GitHub auto-migration.
-- This transaction includes the original booking status constraint change,
-- policy replacements, and pending mobile RPCs. No cron, external API or data copy.
-- If any statement fails, the transaction must be rolled back; do not continue.
begin;
do $guard$
begin
  if (select count(*) from public.events) <> 2
     or (select count(*) from public.events where title in ('[TEST] Mabar Kuota Tersedia','[TEST] Mabar Kuota Penuh')) <> 2
     or (select count(*) from public.products) <> 2
     or (select count(*) from public.products where slug in ('test-jersey','test-stok-habis')) <> 2
     or exists(select 1 from auth.users)
     or exists(select 1 from public.bookings)
     or exists(select 1 from public.orders)
     or exists(select 1 from information_schema.columns where table_schema='public' and table_name='bookings' and column_name='payment_expires_at') then
     raise exception 'STOP: target does not match the known empty Newton BC staging baseline';
  end if;
end
$guard$;


-- Source: drizzle/migrations/0001_qris_payment_status.sql
ALTER TABLE public.bookings DROP CONSTRAINT bookings_status_check;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_status_check CHECK (status IN ('awaiting_payment','confirmed','pending_verification','waiting_list','cancel_requested','swap_requested','cancelled'));
ALTER TABLE public.bookings ADD COLUMN payment_expires_at timestamptz;
ALTER TABLE public.bookings ADD COLUMN xendit_qr_id text;
ALTER TABLE public.bookings ADD COLUMN qr_string text;
ALTER TABLE public.bookings ADD COLUMN paid_at timestamptz;

-- Which bookings occupy a slot right now
CREATE OR REPLACE FUNCTION public.booking_holds_slot(_status text, _expires timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT _status IN ('confirmed','pending_verification','cancel_requested','swap_requested')
      OR (_status = 'awaiting_payment' AND _expires IS NOT NULL AND _expires > now())
$$;

CREATE OR REPLACE FUNCTION public.event_quota()
RETURNS TABLE (event_id uuid, filled integer, waitlist integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id,
    LEAST(e.quota_max, e.base_filled + COALESCE((SELECT count(*) FROM public.bookings b WHERE b.event_id = e.id
      AND (b.status IN ('confirmed','pending_verification','cancel_requested','swap_requested')
           OR (b.status = 'awaiting_payment' AND b.payment_expires_at > now()))), 0))::int,
    COALESCE((SELECT count(*) FROM public.bookings b WHERE b.event_id = e.id AND b.status = 'waiting_list'), 0)::int
  FROM public.events e
$$;
DROP FUNCTION public.booking_holds_slot(text, timestamptz);

CREATE OR REPLACE FUNCTION public.book_event(
  _event_id uuid, _player_name text, _whatsapp text, _level text, _payment_method text
) RETURNS public.bookings
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _evt public.events;
  _filled int;
  _row public.bookings;
  _pos int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Silakan login terlebih dahulu'; END IF;
  _player_name := btrim(coalesce(_player_name, ''));
  _whatsapp := btrim(coalesce(_whatsapp, ''));
  IF length(_player_name) < 2 OR length(_player_name) > 80 THEN RAISE EXCEPTION 'Nama tidak valid'; END IF;
  IF _whatsapp !~ '^[0-9+ -]{8,20}$' THEN RAISE EXCEPTION 'Nomor WhatsApp tidak valid'; END IF;
  IF _level NOT IN ('Beginner','Intermediate','Advance') THEN RAISE EXCEPTION 'Level tidak valid'; END IF;

  SELECT * INTO _evt FROM public.events WHERE id = _event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jadwal tidak ditemukan'; END IF;
  IF _evt.starts_at < now() - interval '3 hours' THEN RAISE EXCEPTION 'Jadwal ini sudah lewat'; END IF;

  -- Release this player's expired unpaid QRIS holds
  UPDATE public.bookings SET status = 'cancelled', updated_at = now()
    WHERE event_id = _event_id AND user_id = _uid AND status = 'awaiting_payment' AND payment_expires_at <= now();

  IF EXISTS (SELECT 1 FROM public.bookings WHERE event_id = _event_id AND user_id = _uid AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'Kamu sudah terdaftar di jadwal ini';
  END IF;

  SELECT _evt.base_filled + count(*) INTO _filled FROM public.bookings
    WHERE event_id = _event_id
      AND (status IN ('confirmed','pending_verification','cancel_requested','swap_requested')
           OR (status = 'awaiting_payment' AND payment_expires_at > now()));

  IF _filled >= _evt.quota_max THEN
    SELECT count(*) + 1 INTO _pos FROM public.bookings WHERE event_id = _event_id AND status = 'waiting_list';
    INSERT INTO public.bookings (event_id, user_id, player_name, whatsapp, level, payment_method, status, waitlist_position, amount)
      VALUES (_event_id, _uid, _player_name, _whatsapp, _level, NULL, 'waiting_list', _pos, 0)
      RETURNING * INTO _row;
    INSERT INTO public.notifications (user_id, kind, title, message)
      VALUES (_uid, 'waitlist', 'Masuk Waiting List #' || _pos,
        'Kuota ' || _evt.title || ' sedang penuh. Kamu antrean ke-' || _pos || '. Kami kabari kalau ada slot kosong.');
    RETURN _row;
  END IF;

  IF _payment_method NOT IN ('qris','transfer') THEN RAISE EXCEPTION 'Pilih metode pembayaran'; END IF;

  IF _payment_method = 'qris' THEN
    INSERT INTO public.bookings (event_id, user_id, player_name, whatsapp, level, payment_method, status, amount, payment_expires_at)
      VALUES (_event_id, _uid, _player_name, _whatsapp, _level, 'qris', 'awaiting_payment', _evt.price, now() + interval '15 minutes')
      RETURNING * INTO _row;
  ELSE
    INSERT INTO public.bookings (event_id, user_id, player_name, whatsapp, level, payment_method, status, amount)
      VALUES (_event_id, _uid, _player_name, _whatsapp, _level, 'transfer', 'pending_verification', _evt.price)
      RETURNING * INTO _row;
    INSERT INTO public.notifications (user_id, kind, title, message)
      VALUES (_uid, 'payment', 'Menunggu Verifikasi Pembayaran',
        'Kirim bukti transfer ' || _row.code || ' ke WA Admin. Tiket aktif setelah diverifikasi.');
  END IF;
  RETURN _row;
END;
$$;
REVOKE ALL ON FUNCTION public.book_event(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.book_event(uuid, text, text, text, text) TO authenticated;

-- Called only by the payment webhook (service role)
CREATE OR REPLACE FUNCTION public.confirm_qris_payment(_qr_id text, _reference text, _amount integer)
RETURNS public.bookings
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _b public.bookings;
  _title text;
BEGIN
  SELECT * INTO _b FROM public.bookings WHERE xendit_qr_id = _qr_id AND code = _reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking not found'; END IF;
  IF _b.status = 'confirmed' THEN RETURN _b; END IF;
  IF _amount < _b.amount THEN RAISE EXCEPTION 'amount mismatch'; END IF;
  UPDATE public.bookings SET status = 'confirmed', paid_at = now(), updated_at = now()
    WHERE id = _b.id RETURNING * INTO _b;
  SELECT title INTO _title FROM public.events WHERE id = _b.event_id;
  INSERT INTO public.notifications (user_id, kind, title, message)
    VALUES (_b.user_id, 'booking', 'Booking Terkonfirmasi 🎉',
      'Pembayaran QRIS diterima. E-Ticket ' || _b.code || ' untuk ' || coalesce(_title, 'mabar') || ' sudah aktif.');
  RETURN _b;
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_qris_payment(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_qris_payment(text, text, integer) TO service_role;

-- Cancel/swap only for settled tickets
CREATE OR REPLACE FUNCTION public.request_booking_change(
  _booking_id uuid, _request_type text, _reason text, _replacement_name text, _replacement_whatsapp text
) RETURNS public.booking_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _b public.bookings;
  _row public.booking_requests;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Silakan login terlebih dahulu'; END IF;
  SELECT * INTO _b FROM public.bookings WHERE id = _booking_id AND user_id = _uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tiket tidak ditemukan'; END IF;

  IF _b.status = 'awaiting_payment' AND _request_type = 'cancel' THEN
    UPDATE public.bookings SET status = 'cancelled', updated_at = now() WHERE id = _booking_id;
    INSERT INTO public.booking_requests (booking_id, user_id, request_type, reason, status)
      VALUES (_booking_id, _uid, 'cancel', coalesce(NULLIF(btrim(coalesce(_reason,'')),''), 'Batal sebelum bayar'), 'approved') RETURNING * INTO _row;
    RETURN _row;
  END IF;

  IF _b.status NOT IN ('confirmed','pending_verification','waiting_list') THEN
    RAISE EXCEPTION 'Tiket ini sudah punya permintaan yang sedang diproses';
  END IF;

  IF _request_type = 'cancel' THEN
    _reason := btrim(coalesce(_reason, ''));
    IF length(_reason) < 3 OR length(_reason) > 500 THEN RAISE EXCEPTION 'Tulis alasan cancel (3–500 karakter)'; END IF;
    INSERT INTO public.booking_requests (booking_id, user_id, request_type, reason)
      VALUES (_booking_id, _uid, 'cancel', _reason) RETURNING * INTO _row;
    UPDATE public.bookings SET status = 'cancel_requested', updated_at = now() WHERE id = _booking_id;
    INSERT INTO public.notifications (user_id, kind, title, message)
      VALUES (_uid, 'request', 'Pengajuan Cancel Terkirim', 'Permintaan cancel & refund tiket ' || _b.code || ' sedang ditinjau Admin.');
  ELSIF _request_type = 'swap' THEN
    _replacement_name := btrim(coalesce(_replacement_name, ''));
    _replacement_whatsapp := btrim(coalesce(_replacement_whatsapp, ''));
    IF length(_replacement_name) < 2 OR length(_replacement_name) > 80 THEN RAISE EXCEPTION 'Nama pengganti tidak valid'; END IF;
    IF _replacement_whatsapp !~ '^[0-9+ -]{8,20}$' THEN RAISE EXCEPTION 'Nomor WA pengganti tidak valid'; END IF;
    IF _b.status = 'waiting_list' THEN RAISE EXCEPTION 'Slot waiting list tidak bisa dioper'; END IF;
    INSERT INTO public.booking_requests (booking_id, user_id, request_type, reason, replacement_name, replacement_whatsapp)
      VALUES (_booking_id, _uid, 'swap', NULLIF(btrim(coalesce(_reason,'')), ''), _replacement_name, _replacement_whatsapp) RETURNING * INTO _row;
    UPDATE public.bookings SET status = 'swap_requested', updated_at = now() WHERE id = _booking_id;
    INSERT INTO public.notifications (user_id, kind, title, message)
      VALUES (_uid, 'request', 'Pengajuan Oper Slot Terkirim', 'Permintaan oper slot ' || _b.code || ' ke ' || _replacement_name || ' sedang ditinjau Admin.');
  ELSE
    RAISE EXCEPTION 'Jenis permintaan tidak valid';
  END IF;
  RETURN _row;
END;
$$;
REVOKE ALL ON FUNCTION public.request_booking_change(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_booking_change(uuid, text, text, text, text) TO authenticated;

-- Source: supabase/migrations/20261125150000_admin_booking_review_workflow.sql
alter table public.booking_requests add column if not exists previous_booking_status text;

create table if not exists public.booking_admin_actions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  request_id uuid references public.booking_requests(id) on delete set null,
  actor_id uuid not null,
  action text not null check (action in ('approve_transfer','reject_transfer','approve_cancel','reject_cancel','approve_swap','reject_swap')),
  reason text,
  created_at timestamptz not null default now()
);
alter table public.booking_admin_actions enable row level security;
revoke all on public.booking_admin_actions from anon, authenticated;
grant select on public.booking_admin_actions to authenticated;
drop policy if exists "Admins read booking action history" on public.booking_admin_actions;
create policy "Admins read booking action history" on public.booking_admin_actions for select to authenticated
using (public.has_role(auth.uid(), 'admin'::public.app_role));

-- request_booking_change is replaced by the same user flow, while recording the original booking status.
create or replace function public.request_booking_change(
  _booking_id uuid, _request_type text, _reason text, _replacement_name text, _replacement_whatsapp text
) returns public.booking_requests
language plpgsql security definer set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _b public.bookings;
  _row public.booking_requests;
begin
  if _uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  select * into _b from public.bookings where id=_booking_id and user_id=_uid for update;
  if not found then raise exception 'Tiket tidak ditemukan'; end if;
  if _b.status='awaiting_payment' and _request_type='cancel' then
    update public.bookings set status='cancelled',updated_at=now() where id=_booking_id;
    insert into public.booking_requests(booking_id,user_id,request_type,reason,status,previous_booking_status)
      values(_booking_id,_uid,'cancel',coalesce(nullif(btrim(coalesce(_reason,'')),''),'Batal sebelum bayar'),'approved',_b.status)
      returning * into _row;
    return _row;
  end if;
  if _b.status not in ('confirmed','pending_verification','waiting_list') then
    raise exception 'Tiket ini sudah punya permintaan yang sedang diproses';
  end if;
  if _request_type='cancel' then
    _reason:=btrim(coalesce(_reason,''));
    if length(_reason)<3 or length(_reason)>500 then raise exception 'Tulis alasan cancel (3–500 karakter)'; end if;
    insert into public.booking_requests(booking_id,user_id,request_type,reason,previous_booking_status)
      values(_booking_id,_uid,'cancel',_reason,_b.status) returning * into _row;
    update public.bookings set status='cancel_requested',updated_at=now() where id=_booking_id;
    insert into public.notifications(user_id,kind,title,message)
      values(_uid,'request','Pengajuan Cancel Terkirim','Permintaan cancel & refund tiket '||_b.code||' sedang ditinjau Admin.');
  elsif _request_type='swap' then
    _replacement_name:=btrim(coalesce(_replacement_name,''));
    _replacement_whatsapp:=btrim(coalesce(_replacement_whatsapp,''));
    if length(_replacement_name)<2 or length(_replacement_name)>80 then raise exception 'Nama pengganti tidak valid'; end if;
    if _replacement_whatsapp !~ '^[0-9+ -]{8,20}$' then raise exception 'Nomor WA pengganti tidak valid'; end if;
    if _b.status='waiting_list' then raise exception 'Slot waiting list tidak bisa dioper'; end if;
    insert into public.booking_requests(booking_id,user_id,request_type,reason,replacement_name,replacement_whatsapp,previous_booking_status)
      values(_booking_id,_uid,'swap',nullif(btrim(coalesce(_reason,'')),''),_replacement_name,_replacement_whatsapp,_b.status)
      returning * into _row;
    update public.bookings set status='swap_requested',updated_at=now() where id=_booking_id;
    insert into public.notifications(user_id,kind,title,message)
      values(_uid,'request','Pengajuan Oper Slot Terkirim','Permintaan oper slot '||_b.code||' ke '||_replacement_name||' sedang ditinjau Admin.');
  else
    raise exception 'Jenis permintaan tidak valid';
  end if;
  return _row;
end;
$function$;

create or replace function public.admin_review_booking(
  _booking_id uuid, _action text, _request_id uuid default null, _reason text default null
) returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  _actor uuid:=auth.uid();
  _b public.bookings;
  _r public.booking_requests;
  _restore_status text;
  _message text;
begin
  if _actor is null or not public.has_role(_actor,'admin'::public.app_role) then raise exception 'Akses Admin diperlukan'; end if;
  select * into _b from public.bookings where id=_booking_id for update;
  if not found then raise exception 'Booking tidak ditemukan'; end if;

  if _action in ('approve_transfer','reject_transfer') then
    if _b.status<>'pending_verification' or _b.payment_method<>'transfer' then
      raise exception 'Booking bukan transfer yang menunggu verifikasi';
    end if;
    if _action='approve_transfer' then
      update public.bookings set status='confirmed',paid_at=now(),updated_at=now() where id=_booking_id returning * into _b;
      _message:='Pembayaran transfer telah diverifikasi. E-Ticket '||_b.code||' aktif.';
    else
      update public.bookings set status='cancelled',updated_at=now() where id=_booking_id returning * into _b;
      _message:='Pembayaran transfer untuk booking '||_b.code||' belum dapat diverifikasi. Hubungi Admin jika perlu bantuan.';
    end if;
    insert into public.notifications(user_id,kind,title,message)
      values(_b.user_id,'payment',case when _action='approve_transfer' then 'Pembayaran Terkonfirmasi 🎉' else 'Pembayaran Belum Terverifikasi' end,_message);
  elsif _action in ('approve_cancel','reject_cancel','approve_swap','reject_swap') then
    if _request_id is null then raise exception 'ID pengajuan wajib diisi'; end if;
    select * into _r from public.booking_requests where id=_request_id and booking_id=_booking_id and status='pending' for update;
    if not found then raise exception 'Pengajuan tidak ditemukan atau sudah diproses'; end if;
    if (_action in ('approve_cancel','reject_cancel') and _r.request_type<>'cancel')
      or (_action in ('approve_swap','reject_swap') and _r.request_type<>'swap') then raise exception 'Jenis tindakan tidak sesuai pengajuan'; end if;
    _restore_status:=coalesce(_r.previous_booking_status,'confirmed');
    if _restore_status not in ('confirmed','pending_verification','waiting_list') then raise exception 'Status booking asal tidak valid'; end if;
    if _action='approve_cancel' then
      update public.bookings set status='cancelled',updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message:='Pengajuan pembatalan booking '||_b.code||' disetujui Admin.';
    elsif _action='reject_cancel' then
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message:='Pengajuan pembatalan booking '||_b.code||' belum disetujui. Tiket kembali ke status sebelumnya.';
    elsif _action='approve_swap' then
      if _r.replacement_name is null or _r.replacement_whatsapp is null then raise exception 'Data pemain pengganti tidak lengkap'; end if;
      update public.bookings set player_name=_r.replacement_name,whatsapp=_r.replacement_whatsapp,status=_restore_status,updated_at=now()
        where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message:='Pengajuan oper slot booking '||_b.code||' disetujui Admin. Data peserta telah diperbarui.';
    else
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message:='Pengajuan oper slot booking '||_b.code||' ditolak. Tiket kembali ke status sebelumnya.';
    end if;
    insert into public.notifications(user_id,kind,title,message) values(_b.user_id,'request','Pembaruan Pengajuan Booking',_message);
  else
    raise exception 'Tindakan Admin tidak dikenal';
  end if;

  insert into public.booking_admin_actions(booking_id,request_id,actor_id,action,reason)
    values(_booking_id,_request_id,_actor,_action,nullif(btrim(coalesce(_reason,'')),''));
  return jsonb_build_object('booking_id',_b.id,'booking_code',_b.code,'booking_status',_b.status,'action',_action);
end;
$function$;

revoke all on function public.admin_review_booking(uuid,text,uuid,text) from public,anon;
grant execute on function public.admin_review_booking(uuid,text,uuid,text) to authenticated;


-- Source: supabase/migrations/20261125163830_admin_delete_events_without_bookings.sql
drop policy if exists "Admins delete events without bookings" on public.events;

create policy "Admins delete events without bookings"
on public.events
for delete
to authenticated
using (
  has_role((select auth.uid()), 'admin'::app_role)
  and not exists (
    select 1
    from public.bookings
    where bookings.event_id = events.id
  )
);


-- Source: supabase/migrations/20261125170000_booking_transfer_proof_upload.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('booking-payment-proofs', 'booking-payment-proofs', false, 5242880, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public=false, file_size_limit=5242880, allowed_mime_types=excluded.allowed_mime_types;

alter table public.bookings
  add column if not exists payment_proof_path text,
  add column if not exists payment_proof_uploaded_at timestamptz;

drop policy if exists "Players upload own booking payment proofs" on storage.objects;
create policy "Players upload own booking payment proofs"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'booking-payment-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (storage.foldername(name))[2] is not null
  and exists (
    select 1 from public.bookings b
    where b.id = (storage.foldername(name))[2]::uuid
      and b.user_id = auth.uid()
      and b.payment_method = 'transfer'
      and b.status = 'pending_verification'
  )
);

drop policy if exists "Players and admins read booking payment proofs" on storage.objects;
create policy "Players and admins read booking payment proofs"
on storage.objects for select to authenticated
using (
  bucket_id = 'booking-payment-proofs'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.has_role(auth.uid(), 'admin'::public.app_role)
  )
);

create or replace function public.submit_booking_transfer_proof(_booking_id uuid, _proof_path text)
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $function$
declare
  _uid uuid := auth.uid();
  _b public.bookings;
begin
  if _uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  select * into _b from public.bookings
    where id = _booking_id and user_id = _uid
    for update;
  if not found then raise exception 'Booking tidak ditemukan'; end if;
  if _b.payment_method <> 'transfer' or _b.status <> 'pending_verification' then
    raise exception 'Booking ini tidak sedang menunggu bukti transfer';
  end if;
  if _proof_path !~ ('^' || _uid::text || '/' || _booking_id::text || '/[A-Za-z0-9._-]+$') then
    raise exception 'Lokasi file bukti pembayaran tidak valid';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'booking-payment-proofs' and o.name = _proof_path
      and o.owner_id = _uid::text
  ) then
    raise exception 'File bukti pembayaran tidak ditemukan atau bukan milik akun ini';
  end if;
  update public.bookings
    set payment_proof_path = _proof_path,
        payment_proof_uploaded_at = now(),
        updated_at = now()
    where id = _booking_id;
  return jsonb_build_object('booking_id', _booking_id, 'uploaded_at', now());
end;
$function$;

revoke all on function public.submit_booking_transfer_proof(uuid,text) from public, anon;
grant execute on function public.submit_booking_transfer_proof(uuid,text) to authenticated;

create or replace function public.admin_review_booking(
  _booking_id uuid, _action text, _request_id uuid default null, _reason text default null
) returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  _actor uuid := auth.uid();
  _b public.bookings;
  _r public.booking_requests;
  _restore_status text;
  _message text;
begin
  if _actor is null or not public.has_role(_actor,'admin'::public.app_role) then
    raise exception 'Akses Admin diperlukan';
  end if;
  select * into _b from public.bookings where id=_booking_id for update;
  if not found then raise exception 'Booking tidak ditemukan'; end if;

  if _action in ('approve_transfer','reject_transfer') then
    if _b.status <> 'pending_verification' or _b.payment_method <> 'transfer' then
      raise exception 'Booking bukan transfer yang menunggu verifikasi';
    end if;
    if _action='approve_transfer' then
      if _b.payment_proof_path is null or _b.payment_proof_uploaded_at is null then
        raise exception 'Pemain belum mengunggah bukti transfer';
      end if;
      if not exists (
        select 1 from storage.objects o
        where o.bucket_id='booking-payment-proofs' and o.name=_b.payment_proof_path
      ) then raise exception 'File bukti transfer tidak ditemukan di Storage'; end if;
      update public.bookings set status='confirmed',paid_at=now(),updated_at=now()
        where id=_booking_id returning * into _b;
      _message := 'Pembayaran transfer telah diverifikasi. E-Ticket ' || _b.code || ' aktif.';
    else
      update public.bookings set status='cancelled',updated_at=now()
        where id=_booking_id returning * into _b;
      _message := 'Pembayaran transfer untuk booking ' || _b.code || ' belum dapat diverifikasi. Hubungi Admin jika perlu bantuan.';
    end if;
    insert into public.notifications(user_id,kind,title,message)
      values (_b.user_id,'payment',
        case when _action='approve_transfer' then 'Pembayaran Terkonfirmasi 🎉' else 'Pembayaran Belum Terverifikasi' end,
        _message);
  elsif _action in ('approve_cancel','reject_cancel','approve_swap','reject_swap') then
    if _request_id is null then raise exception 'ID pengajuan wajib diisi'; end if;
    select * into _r from public.booking_requests
      where id=_request_id and booking_id=_booking_id and status='pending' for update;
    if not found then raise exception 'Pengajuan tidak ditemukan atau sudah diproses'; end if;
    if (_action in ('approve_cancel','reject_cancel') and _r.request_type<>'cancel')
       or (_action in ('approve_swap','reject_swap') and _r.request_type<>'swap') then
      raise exception 'Jenis tindakan tidak sesuai pengajuan';
    end if;
    _restore_status := coalesce(_r.previous_booking_status,'confirmed');
    if _restore_status not in ('confirmed','pending_verification','waiting_list') then
      raise exception 'Status booking asal tidak valid';
    end if;
    if _action='approve_cancel' then
      update public.bookings set status='cancelled',updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message := 'Pengajuan pembatalan booking ' || _b.code || ' disetujui Admin.';
    elsif _action='reject_cancel' then
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message := 'Pengajuan pembatalan booking ' || _b.code || ' belum disetujui. Tiket kembali ke status sebelumnya.';
    elsif _action='approve_swap' then
      if _r.replacement_name is null or _r.replacement_whatsapp is null then
        raise exception 'Data pemain pengganti tidak lengkap';
      end if;
      update public.bookings set player_name=_r.replacement_name,whatsapp=_r.replacement_whatsapp,
        status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message := 'Pengajuan oper slot booking ' || _b.code || ' disetujui Admin. Data peserta telah diperbarui.';
    else
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message := 'Pengajuan oper slot booking ' || _b.code || ' ditolak. Tiket kembali ke status sebelumnya.';
    end if;
    insert into public.notifications(user_id,kind,title,message)
      values (_b.user_id,'request','Pembaruan Pengajuan Booking',_message);
  else
    raise exception 'Tindakan Admin tidak dikenal';
  end if;

  insert into public.booking_admin_actions(booking_id,request_id,actor_id,action,reason)
    values (_booking_id,_request_id,_actor,_action,nullif(btrim(coalesce(_reason,'')),''));
  return jsonb_build_object('booking_id',_b.id,'booking_code',_b.code,'booking_status',_b.status,'action',_action);
end;
$function$;

revoke all on function public.admin_review_booking(uuid,text,uuid,text) from public,anon;
grant execute on function public.admin_review_booking(uuid,text,uuid,text) to authenticated;


-- Source: supabase/migrations/20261125190000_waitlist_automation.sql
alter table public.bookings
  add column if not exists waitlist_offered_at timestamptz,
  add column if not exists waitlist_offer_expires_at timestamptz;

create index if not exists bookings_waitlist_queue_idx
  on public.bookings (event_id, waitlist_position, created_at)
  where status = 'waiting_list';

create index if not exists bookings_waitlist_offer_expiry_idx
  on public.bookings (waitlist_offer_expires_at)
  where status = 'waiting_list' and waitlist_offer_expires_at is not null;

create or replace function public.promote_waitlist_for_event(_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  _event public.events;
  _booking public.bookings;
  _filled integer;
  _slots integer;
  _promoted integer := 0;
begin
  select * into _event from public.events where id = _event_id for update;
  if not found then return 0; end if;

  -- A slot offer expires after 30 minutes; expired players leave the queue.
  for _booking in
    update public.bookings
      set status = 'cancelled', waitlist_offer_expires_at = null, updated_at = now()
      where event_id = _event_id and status = 'waiting_list'
        and waitlist_offer_expires_at <= now()
      returning *
  loop
    insert into public.notifications(user_id, kind, title, message)
      values (_booking.user_id, 'waitlist', 'Tawaran Waiting List Kedaluwarsa',
        'Batas waktu 30 menit untuk mengambil slot ' || _booking.code || ' telah berakhir. Slot ditawarkan kepada pemain berikutnya.');
  end loop;

  select _event.base_filled + count(*) into _filled
  from public.bookings b
  where b.event_id = _event_id
    and (
      b.status in ('confirmed','pending_verification','cancel_requested','swap_requested')
      or (b.status = 'awaiting_payment' and b.payment_expires_at > now())
      or (b.status = 'waiting_list' and b.waitlist_offer_expires_at > now())
    );

  _slots := greatest(0, _event.quota_max - coalesce(_filled, _event.base_filled));
  while _slots > 0 loop
    select * into _booking
    from public.bookings
    where event_id = _event_id and status = 'waiting_list'
      and waitlist_offer_expires_at is null
    order by waitlist_position nulls last, created_at asc
    for update skip locked
    limit 1;

    exit when not found;

    update public.bookings
      set waitlist_offered_at = now(),
          waitlist_offer_expires_at = now() + interval '30 minutes',
          updated_at = now()
      where id = _booking.id
      returning * into _booking;

    insert into public.notifications(user_id, kind, title, message)
      values (_booking.user_id, 'waitlist', 'Slot Mabar Tersedia! 🎉',
        'Ada slot kosong untuk ' || _event.title || '. Ambil slot dalam 30 menit melalui menu Tiket & Mabar Saya. Kode antrean: ' || _booking.code || '.');

    _promoted := _promoted + 1;
    _slots := _slots - 1;
  end loop;

  return _promoted;
end;
$function$;

revoke all on function public.promote_waitlist_for_event(uuid) from public, anon, authenticated;

create or replace function public.handle_booking_slot_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  _was_occupying boolean;
  _is_occupying boolean;
begin
  _was_occupying :=
    old.status in ('confirmed','pending_verification','cancel_requested','swap_requested')
    or (old.status = 'awaiting_payment' and old.payment_expires_at > now())
    or (old.status = 'waiting_list' and old.waitlist_offer_expires_at > now());

  _is_occupying :=
    new.status in ('confirmed','pending_verification','cancel_requested','swap_requested')
    or (new.status = 'awaiting_payment' and new.payment_expires_at > now())
    or (new.status = 'waiting_list' and new.waitlist_offer_expires_at > now());

  if _was_occupying and not _is_occupying then
    perform public.promote_waitlist_for_event(new.event_id);
  end if;
  return new;
end;
$function$;

revoke all on function public.handle_booking_slot_release() from public, anon, authenticated;

drop trigger if exists bookings_promote_waitlist_after_slot_release on public.bookings;
create trigger bookings_promote_waitlist_after_slot_release
after update of status on public.bookings
for each row execute function public.handle_booking_slot_release();

create or replace function public.process_waitlist_expirations()
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  _event_id uuid;
  _processed integer := 0;
begin
  for _event_id in
    select distinct event_id from public.bookings
    where (status = 'awaiting_payment' and payment_expires_at <= now())
       or (status = 'waiting_list' and waitlist_offer_expires_at <= now())
  loop
    update public.bookings
      set status = 'cancelled', updated_at = now()
      where event_id = _event_id and status = 'awaiting_payment'
        and payment_expires_at <= now();

    _processed := _processed + public.promote_waitlist_for_event(_event_id);
  end loop;
  return _processed;
end;
$function$;

revoke all on function public.process_waitlist_expirations() from public, anon;
revoke all on function public.process_waitlist_expirations() from public, anon, authenticated;

create or replace function public.accept_waitlist_offer(_booking_id uuid, _payment_method text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  _uid uuid := auth.uid();
  _booking public.bookings;
  _event public.events;
begin
  if _uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  if _payment_method not in ('qris','transfer') then raise exception 'Pilih metode pembayaran'; end if;

  select * into _booking from public.bookings
    where id = _booking_id and user_id = _uid for update;
  if not found then raise exception 'Booking waiting list tidak ditemukan'; end if;

  perform public.promote_waitlist_for_event(_booking.event_id);
  select * into _booking from public.bookings where id = _booking_id for update;

  if _booking.status <> 'waiting_list' or _booking.waitlist_offer_expires_at is null
     or _booking.waitlist_offer_expires_at <= now() then
    raise exception 'Tawaran slot sudah berakhir atau tidak tersedia. Periksa status antrean terbaru.';
  end if;

  select * into _event from public.events where id = _booking.event_id for update;
  if not found then raise exception 'Jadwal tidak ditemukan'; end if;

  if _payment_method = 'qris' then
    update public.bookings
      set status = 'awaiting_payment', payment_method = 'qris',
          amount = _event.price, payment_expires_at = now() + interval '15 minutes',
          waitlist_offer_expires_at = null, updated_at = now()
      where id = _booking_id;
  else
    update public.bookings
      set status = 'pending_verification', payment_method = 'transfer',
          amount = _event.price, payment_expires_at = null,
          waitlist_offer_expires_at = null, updated_at = now()
      where id = _booking_id;
  end if;

  insert into public.notifications(user_id, kind, title, message)
    values (_uid, 'payment', 'Slot Waiting List Berhasil Diambil',
      'Slot ' || _event.title || ' berhasil diamankan. Selesaikan pembayaran agar tiket aktif.');

  return jsonb_build_object('booking_id', _booking_id, 'payment_method', _payment_method,
    'status', case when _payment_method = 'qris' then 'awaiting_payment' else 'pending_verification' end);
end;
$function$;

revoke all on function public.accept_waitlist_offer(uuid,text) from public, anon;
grant execute on function public.accept_waitlist_offer(uuid,text) to authenticated;

create or replace function public.event_quota()
returns table(event_id uuid, filled integer, waitlist integer)
language plpgsql
volatile
security definer
set search_path = public
as $function$
begin
  perform public.process_waitlist_expirations();
  return query
    select e.id,
      least(e.quota_max, e.base_filled + coalesce((
        select count(*) from public.bookings b where b.event_id = e.id
          and (b.status in ('confirmed','pending_verification','cancel_requested','swap_requested')
            or (b.status = 'awaiting_payment' and b.payment_expires_at > now())
            or (b.status = 'waiting_list' and b.waitlist_offer_expires_at > now()))
      ),0))::int,
      coalesce((select count(*) from public.bookings b where b.event_id = e.id and b.status='waiting_list'),0)::int
    from public.events e;
end;
$function$;

revoke all on function public.event_quota() from public, anon;
grant execute on function public.event_quota() to anon, authenticated;


-- Source: supabase/migrations/20261125200000_harden_waitlist_offer_acceptance.sql
create or replace function public.accept_waitlist_offer(_booking_id uuid, _payment_method text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  _uid uuid := auth.uid();
  _booking public.bookings;
  _event public.events;
begin
  if _uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  if _payment_method is null or _payment_method not in ('qris','transfer') then
    raise exception 'Pilih metode pembayaran';
  end if;

  select * into _booking from public.bookings
    where id = _booking_id and user_id = _uid for update;
  if not found then raise exception 'Booking waiting list tidak ditemukan'; end if;

  perform public.promote_waitlist_for_event(_booking.event_id);
  select * into _booking from public.bookings where id = _booking_id for update;

  if _booking.status <> 'waiting_list' or _booking.waitlist_offer_expires_at is null
     or _booking.waitlist_offer_expires_at <= now() then
    raise exception 'Tawaran slot sudah berakhir atau tidak tersedia. Periksa status antrean terbaru.';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.event_id = _booking.event_id and b.user_id = _uid
      and b.id <> _booking_id
      and (b.status in ('confirmed','pending_verification','cancel_requested','swap_requested')
        or (b.status = 'awaiting_payment' and b.payment_expires_at > now()))
  ) then
    raise exception 'Kamu sudah memiliki booking aktif untuk jadwal ini';
  end if;

  select * into _event from public.events where id = _booking.event_id for update;
  if not found then raise exception 'Jadwal tidak ditemukan'; end if;
  if _event.starts_at < now() - interval '3 hours' then
    raise exception 'Jadwal ini sudah lewat';
  end if;

  if _payment_method = 'qris' then
    update public.bookings
      set status = 'awaiting_payment', payment_method = 'qris',
          amount = _event.price, payment_expires_at = now() + interval '15 minutes',
          waitlist_position = null, waitlist_offer_expires_at = null, updated_at = now()
      where id = _booking_id;
  else
    update public.bookings
      set status = 'pending_verification', payment_method = 'transfer',
          amount = _event.price, payment_expires_at = null,
          waitlist_position = null, waitlist_offer_expires_at = null, updated_at = now()
      where id = _booking_id;
  end if;

  insert into public.notifications(user_id, kind, title, message)
    values (_uid, 'payment', 'Slot Waiting List Berhasil Diambil',
      'Slot ' || _event.title || ' berhasil diamankan. Selesaikan pembayaran agar tiket aktif.');

  return jsonb_build_object('booking_id', _booking_id, 'payment_method', _payment_method,
    'status', case when _payment_method = 'qris' then 'awaiting_payment' else 'pending_verification' end);
end;
$function$;

revoke all on function public.accept_waitlist_offer(uuid,text) from public, anon;
grant execute on function public.accept_waitlist_offer(uuid,text) to authenticated;


-- Source: supabase/migrations/20261125220000_preserve_waitlist_queue_order.sql
CREATE OR REPLACE FUNCTION public.book_event(_event_id uuid, _player_name text, _whatsapp text, _level text, _payment_method text)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _evt public.events;
  _filled int;
  _row public.bookings;
  _pos int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Silakan login terlebih dahulu'; END IF;
  _player_name := btrim(coalesce(_player_name, ''));
  _whatsapp := btrim(coalesce(_whatsapp, ''));
  IF length(_player_name) < 2 OR length(_player_name) > 80 THEN RAISE EXCEPTION 'Nama tidak valid'; END IF;
  IF _whatsapp !~ '^[0-9+ -]{8,20}$' THEN RAISE EXCEPTION 'Nomor WhatsApp tidak valid'; END IF;
  IF _level NOT IN ('Beginner','Intermediate','Advance') THEN RAISE EXCEPTION 'Level tidak valid'; END IF;

  PERFORM public.process_waitlist_expirations();

  SELECT * INTO _evt FROM public.events WHERE id = _event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jadwal tidak ditemukan'; END IF;
  IF _evt.starts_at < now() - interval '3 hours' THEN RAISE EXCEPTION 'Jadwal ini sudah lewat'; END IF;

  UPDATE public.bookings SET status = 'cancelled', updated_at = now()
    WHERE event_id = _event_id AND status = 'awaiting_payment' AND payment_expires_at <= now();

  IF EXISTS (SELECT 1 FROM public.bookings WHERE event_id = _event_id AND user_id = _uid AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'Kamu sudah terdaftar di jadwal ini';
  END IF;

  SELECT _evt.base_filled + count(*) INTO _filled FROM public.bookings
    WHERE event_id = _event_id
      AND (status IN ('confirmed','pending_verification','cancel_requested','swap_requested')
           OR (status = 'awaiting_payment' AND payment_expires_at > now())
           OR (status = 'waiting_list' AND waitlist_offer_expires_at > now()));

  IF _filled >= _evt.quota_max THEN
    SELECT COALESCE(max(waitlist_position), 0) + 1 INTO _pos
      FROM public.bookings WHERE event_id = _event_id AND status = 'waiting_list';
    INSERT INTO public.bookings (event_id, user_id, player_name, whatsapp, level, payment_method, status, waitlist_position, amount)
      VALUES (_event_id, _uid, _player_name, _whatsapp, _level, NULL, 'waiting_list', _pos, 0)
      RETURNING * INTO _row;
    INSERT INTO public.notifications (user_id, kind, title, message)
      VALUES (_uid, 'waitlist', 'Masuk Waiting List #' || _pos,
        'Kuota ' || _evt.title || ' sedang penuh. Kamu antrean ke-' || _pos || '. Kami kabari kalau ada slot kosong.');
    RETURN _row;
  END IF;

  IF _payment_method NOT IN ('qris','transfer') THEN RAISE EXCEPTION 'Pilih metode pembayaran'; END IF;

  IF _payment_method = 'qris' THEN
    INSERT INTO public.bookings (event_id, user_id, player_name, whatsapp, level, payment_method, status, amount, payment_expires_at)
      VALUES (_event_id, _uid, _player_name, _whatsapp, _level, 'qris', 'awaiting_payment', _evt.price, now() + interval '15 minutes')
      RETURNING * INTO _row;
  ELSE
    INSERT INTO public.bookings (event_id, user_id, player_name, whatsapp, level, payment_method, status, amount)
      VALUES (_event_id, _uid, _player_name, _whatsapp, _level, 'transfer', 'pending_verification', _evt.price)
      RETURNING * INTO _row;
    INSERT INTO public.notifications (user_id, kind, title, message)
      VALUES (_uid, 'payment', 'Menunggu Verifikasi Pembayaran',
        'Transfer untuk booking ' || _row.code || ' lalu unggah bukti melalui halaman Tiket Saya. Tiket aktif setelah diverifikasi.');
  END IF;
  RETURN _row;
END;
$function$;

revoke all on function public.book_event(uuid,text,text,text,text) from public, anon;
grant execute on function public.book_event(uuid,text,text,text,text) to authenticated;


-- Source: supabase/migrations/20261125230000_refund_management_and_cancellation_workflow.sql
create table if not exists public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  request_id uuid references public.booking_requests(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete restrict,
  amount integer not null check (amount >= 0),
  payment_method text not null check (payment_method in ('qris','transfer')),
  status text not null default 'pending_review' check (status in ('pending_review','approved','processing','completed','rejected')),
  reason text, admin_note text, external_reference text,
  reviewed_by uuid references auth.users(id),
  processed_by uuid references auth.users(id),
  completed_by uuid references auth.users(id),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz, processed_at timestamptz, completed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists refund_requests_status_requested_idx on public.refund_requests(status, requested_at desc);
create index if not exists refund_requests_user_requested_idx on public.refund_requests(user_id, requested_at desc);
alter table public.refund_requests enable row level security;
revoke all on public.refund_requests from anon, authenticated;
grant select on public.refund_requests to authenticated;
create policy "Admins read refund requests" on public.refund_requests for select to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role));
create policy "Users read own refund requests" on public.refund_requests for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.refund_admin_actions (
  id uuid primary key default gen_random_uuid(),
  refund_id uuid not null references public.refund_requests(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null, reason text, external_reference text,
  created_at timestamptz not null default now()
);
create index if not exists refund_admin_actions_refund_created_idx on public.refund_admin_actions(refund_id, created_at desc);
alter table public.refund_admin_actions enable row level security;
revoke all on public.refund_admin_actions from anon, authenticated;
grant select on public.refund_admin_actions to authenticated;
create policy "Admins read refund action history" on public.refund_admin_actions for select to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create or replace function public.admin_review_booking(_booking_id uuid,_action text,_request_id uuid default null,_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $function$
declare
  _actor uuid := auth.uid(); _b public.bookings; _r public.booking_requests;
  _restore_status text; _message text; _refund_id uuid;
begin
  if _actor is null or not public.has_role(_actor,'admin'::public.app_role) then raise exception 'Akses Admin diperlukan'; end if;
  select * into _b from public.bookings where id=_booking_id for update;
  if not found then raise exception 'Booking tidak ditemukan'; end if;
  if _action in ('approve_transfer','reject_transfer') then
    if _b.status <> 'pending_verification' or _b.payment_method <> 'transfer' then raise exception 'Booking bukan transfer yang menunggu verifikasi'; end if;
    if _action='approve_transfer' then
      if _b.payment_proof_path is null or _b.payment_proof_uploaded_at is null then raise exception 'Pemain belum mengunggah bukti transfer'; end if;
      if not exists (select 1 from storage.objects o where o.bucket_id='booking-payment-proofs' and o.name=_b.payment_proof_path) then raise exception 'File bukti transfer tidak ditemukan di Storage'; end if;
      update public.bookings set status='confirmed',paid_at=now(),updated_at=now() where id=_booking_id returning * into _b;
      _message := 'Pembayaran transfer telah diverifikasi. E-Ticket ' || _b.code || ' aktif.';
    else
      update public.bookings set status='cancelled',updated_at=now() where id=_booking_id returning * into _b;
      _message := 'Pembayaran transfer untuk booking ' || _b.code || ' belum dapat diverifikasi. Hubungi Admin jika perlu bantuan.';
    end if;
    insert into public.notifications(user_id,kind,title,message) values (_b.user_id,'payment',case when _action='approve_transfer' then 'Pembayaran Terkonfirmasi 🎉' else 'Pembayaran Belum Terverifikasi' end,_message);
  elsif _action in ('approve_cancel','reject_cancel','approve_swap','reject_swap') then
    if _request_id is null then raise exception 'ID pengajuan wajib diisi'; end if;
    select * into _r from public.booking_requests where id=_request_id and booking_id=_booking_id and status='pending' for update;
    if not found then raise exception 'Pengajuan tidak ditemukan atau sudah diproses'; end if;
    if (_action in ('approve_cancel','reject_cancel') and _r.request_type<>'cancel') or (_action in ('approve_swap','reject_swap') and _r.request_type<>'swap') then raise exception 'Jenis tindakan tidak sesuai pengajuan'; end if;
    _restore_status := coalesce(_r.previous_booking_status,'confirmed');
    if _restore_status not in ('confirmed','pending_verification','waiting_list') then raise exception 'Status booking asal tidak valid'; end if;
    if _action='approve_cancel' then
      update public.bookings set status='cancelled',updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message := 'Pengajuan pembatalan booking ' || _b.code || ' disetujui Admin.';
      if _b.paid_at is not null and _b.amount > 0 and _b.payment_method in ('qris','transfer') then
        insert into public.refund_requests(booking_id,request_id,user_id,amount,payment_method,reason,status)
        values (_b.id,_request_id,_b.user_id,_b.amount,_b.payment_method,_r.reason,'pending_review')
        on conflict (booking_id) do nothing returning id into _refund_id;
        if _refund_id is not null then
          insert into public.notifications(user_id,kind,title,message) values (_b.user_id,'payment','Pengajuan Refund Dicatat',
            'Pembatalan booking ' || _b.code || ' disetujui. Refund sebesar Rp' || to_char(_b.amount,'FM999G999G999G990') ||
            ' masuk antrean pemeriksaan Admin. Persetujuan pembatalan bukan bukti bahwa dana sudah dikembalikan.');
        end if;
      end if;
    elsif _action='reject_cancel' then
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message := 'Pengajuan pembatalan booking ' || _b.code || ' belum disetujui. Tiket kembali ke status sebelumnya.';
    elsif _action='approve_swap' then
      if _r.replacement_name is null or _r.replacement_whatsapp is null then raise exception 'Data pemain pengganti tidak lengkap'; end if;
      update public.bookings set player_name=_r.replacement_name,whatsapp=_r.replacement_whatsapp,status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message := 'Pengajuan oper slot booking ' || _b.code || ' disetujui Admin. Data peserta telah diperbarui.';
    else
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message := 'Pengajuan oper slot booking ' || _b.code || ' ditolak. Tiket kembali ke status sebelumnya.';
    end if;
    insert into public.notifications(user_id,kind,title,message) values (_b.user_id,'request','Pembaruan Pengajuan Booking',_message);
  else raise exception 'Tindakan Admin tidak dikenal';
  end if;
  insert into public.booking_admin_actions(booking_id,request_id,actor_id,action,reason) values (_booking_id,_request_id,_actor,_action,nullif(btrim(coalesce(_reason,'')),''));
  return jsonb_build_object('booking_id',_b.id,'booking_code',_b.code,'booking_status',_b.status,'action',_action,'refund_created',_refund_id is not null,'refund_id',_refund_id);
end;
$function$;

create or replace function public.admin_update_refund_status(_refund_id uuid,_status text,_reason text default null,_external_reference text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $function$
declare
  _actor uuid := auth.uid(); _refund public.refund_requests; _old_status text;
  _clean_reason text := nullif(btrim(coalesce(_reason,'')),'');
  _clean_reference text := nullif(btrim(coalesce(_external_reference,'')),'');
  _notification text;
begin
  if _actor is null or not public.has_role(_actor,'admin'::public.app_role) then raise exception 'Akses Admin diperlukan'; end if;
  if _status not in ('approved','processing','completed','rejected') then raise exception 'Status refund tidak valid'; end if;
  select * into _refund from public.refund_requests where id=_refund_id for update;
  if not found then raise exception 'Data refund tidak ditemukan'; end if;
  _old_status := _refund.status;
  if not ((_old_status='pending_review' and _status in ('approved','rejected')) or (_old_status='approved' and _status in ('processing','rejected')) or (_old_status='processing' and _status='completed')) then
    raise exception 'Perubahan status refund tidak diizinkan: % ke %',_old_status,_status;
  end if;
  if _status='rejected' and _clean_reason is null then raise exception 'Alasan penolakan wajib diisi'; end if;
  if _status='completed' and _clean_reason is null then raise exception 'Catatan bukti pengembalian dana wajib diisi'; end if;
  update public.refund_requests set status=_status,admin_note=coalesce(_clean_reason,admin_note),
    external_reference=coalesce(_clean_reference,external_reference),
    reviewed_by=case when _old_status='pending_review' then _actor else reviewed_by end,
    reviewed_at=case when _old_status='pending_review' then now() else reviewed_at end,
    processed_by=case when _status='processing' then _actor else processed_by end,
    processed_at=case when _status='processing' then now() else processed_at end,
    completed_by=case when _status='completed' then _actor else completed_by end,
    completed_at=case when _status='completed' then now() else completed_at end,updated_at=now()
    where id=_refund_id returning * into _refund;
  insert into public.refund_admin_actions(refund_id,actor_id,action,reason,external_reference)
    values (_refund_id,_actor,_status,_clean_reason,_clean_reference);
  _notification := case
    when _status='approved' then 'Refund booking ' || (select code from public.bookings where id=_refund.booking_id) || ' disetujui dan menunggu proses pengembalian dana.'
    when _status='processing' then 'Refund sedang diproses oleh Admin.'
    when _status='completed' then 'Admin telah mencatat refund selesai. Catatan: ' || coalesce(_clean_reason,'pengembalian dana dikonfirmasi') || '.'
    else 'Pengajuan refund belum dapat disetujui. Catatan Admin: ' || coalesce(_clean_reason,'silakan hubungi Admin') || '.'
  end;
  insert into public.notifications(user_id,kind,title,message) values (_refund.user_id,'payment',
    case when _status='completed' then 'Refund Selesai' when _status='rejected' then 'Refund Tidak Disetujui' else 'Pembaruan Status Refund' end,_notification);
  return jsonb_build_object('refund_id',_refund.id,'previous_status',_old_status,'status',_refund.status);
end;
$function$;
revoke all on function public.admin_update_refund_status(uuid,text,text,text) from public, anon;
grant execute on function public.admin_update_refund_status(uuid,text,text,text) to authenticated;
revoke all on function public.admin_review_booking(uuid,text,uuid,text) from public, anon;
grant execute on function public.admin_review_booking(uuid,text,uuid,text) to authenticated;


-- Source: supabase/migrations/20261125231000_refund_indexes_and_rls_policy.sql
create index if not exists refund_requests_request_id_idx on public.refund_requests(request_id);
create index if not exists refund_requests_reviewed_by_idx on public.refund_requests(reviewed_by);
create index if not exists refund_requests_processed_by_idx on public.refund_requests(processed_by);
create index if not exists refund_requests_completed_by_idx on public.refund_requests(completed_by);
create index if not exists refund_admin_actions_actor_id_idx on public.refund_admin_actions(actor_id);
drop policy if exists "Admins read refund requests" on public.refund_requests;
drop policy if exists "Users read own refund requests" on public.refund_requests;
create policy "Users and admins read refund requests" on public.refund_requests for select to authenticated
using ((select auth.uid()) = user_id or public.has_role((select auth.uid()), 'admin'::public.app_role));


-- Source: supabase/migrations/20261125232000_harden_refund_admin_function_search_path.sql
alter function public.admin_review_booking(uuid,text,uuid,text) set search_path = '';
alter function public.admin_update_refund_status(uuid,text,text,text) set search_path = '';


-- Postconditions for the mobile API schema.
do $guard$
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='bookings' and column_name='payment_expires_at')
     or not exists (select 1 from information_schema.columns where table_schema='public' and table_name='bookings' and column_name='payment_proof_uploaded_at')
     or to_regprocedure('public.submit_booking_transfer_proof(uuid,text)') is null
     or to_regprocedure('public.accept_waitlist_offer(uuid,text)') is null
     or to_regclass('public.refund_requests') is null then
     raise exception 'STOP: missing required mobile schema';
  end if;
end
$guard$;
commit;
