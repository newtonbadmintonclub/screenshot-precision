-- ADM-03C.4: production candidate; apply staging first. No destructive data edits.
-- Deploy separately from ADM-03C RBAC; old events remain active until reviewed.
begin;
set local statement_timeout = '60s';
set local lock_timeout = '5s';
do $preflight$
declare n integer; fk text;
begin
 select count(*) into n from information_schema.columns where table_schema='public' and table_name='events' and column_name in ('status','updated_at','deleted_at','deleted_by','cancelled_at','cancelled_by','cancellation_reason','archived_at','archived_by','completed_at','previous_status');
 if n=0 then
  if exists(select 1 from (values
    ('book_event','1e704757ef35c04896576115e0872596'),
    ('accept_waitlist_offer','be4a88078ba543032c079326d433124c'),
    ('promote_waitlist_for_event','faa6d3c359a5e74e68f61a0b36643567'),
    ('admin_verify_gopay','bf42c07aafeac9e33b86952810b7d693'),
    ('admin_record_gopay_exception','3db13b8d8e89aff8f4e438b780f4a174'),
    ('admin_update_refund_status','0ad9a747f8c9970671ab173762bf8934')
  ) expected(name,digest) where (select count(*) from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='public' and p.proname=expected.name and md5(pg_get_functiondef(p.oid))=expected.digest)<>1) then raise exception 'STOP: production RPC drift; re-audit'; end if;
  alter table public.events add column status text default 'active'::text not null,
   add column updated_at timestamp with time zone default now() not null,
   add column deleted_at timestamp with time zone,
   add column deleted_by uuid,
   add column cancelled_at timestamp with time zone,
   add column cancelled_by uuid,
   add column cancellation_reason text,
   add column archived_at timestamp with time zone,
   add column archived_by uuid,
   add column completed_at timestamp with time zone,
   add column previous_status text;
  alter table public.events add constraint events_lifecycle_status_check check(status in ('active','completed','cancelled','archived'));
 elsif n=11 then
  if not exists(select 1 from pg_constraint where conrelid='public.events'::regclass and conname='events_lifecycle_status_check' and convalidated) then raise exception 'Existing lifecycle constraint missing'; end if;
 else raise exception 'Partial lifecycle schema: stop'; end if;
 select confdeltype::text into fk from pg_constraint where conrelid='public.bookings'::regclass and conname='bookings_event_id_fkey' and confrelid='public.events'::regclass;
 if fk='c' then
  alter table public.bookings drop constraint bookings_event_id_fkey;
  alter table public.bookings add constraint bookings_event_id_fkey foreign key(event_id) references public.events(id) on delete restrict;
 elsif fk is distinct from 'r' then raise exception 'Unexpected booking FK: stop'; end if;
end $preflight$;
create table if not exists public.event_lifecycle_logs (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete restrict,
 actor_id uuid, action text not null, old_status text, new_status text, reason text,
 metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
alter table public.event_lifecycle_logs enable row level security;
revoke all on public.event_lifecycle_logs from public,anon,authenticated;
grant select on public.event_lifecycle_logs to authenticated;
drop policy if exists "Admins read event lifecycle logs" on public.event_lifecycle_logs;
create policy "Admins read event lifecycle logs" on public.event_lifecycle_logs for select to authenticated using(public.has_role((select auth.uid()),'admin'::public.app_role));
drop policy if exists "Admins delete events without bookings" on public.events;
-- RLS remains in force; lifecycle fields only writable via validated RPC.
revoke insert,update,delete,truncate on public.events from public,anon,authenticated;
grant insert(title,event_type,starts_at,time_slots,courts,venue,address,maps_url,price,quota_max,base_filled,is_featured,image_url,image_path), update(title,event_type,starts_at,time_slots,courts,venue,address,maps_url,price,quota_max,base_filled,is_featured,image_url,image_path) on public.events to authenticated;
CREATE OR REPLACE FUNCTION public.book_event(_event_id uuid, _player_name text, _whatsapp text, _level text, _payment_method text)
 RETURNS bookings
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
  IF _evt.status <> 'active' OR _evt.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Jadwal mabar sudah tidak aktif.'; END IF;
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
        'Transfer untuk booking ' || _row.code || ' lalu unggah bukti melalui halaman Mabar Saya. Pendaftaran terkonfirmasi setelah diverifikasi.');
  END IF;
  RETURN _row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accept_waitlist_offer(_booking_id uuid, _payment_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  select * into _event from public.events where id = _booking.event_id for update;
  if not found or _event.status <> 'active' or _event.deleted_at is not null then raise exception 'Jadwal mabar sudah tidak aktif.'; end if;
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
      'Slot ' || _event.title || ' berhasil diamankan. Selesaikan pembayaran agar pendaftaran terkonfirmasi.');

  return jsonb_build_object('booking_id', _booking_id, 'payment_method', _payment_method,
    'status', case when _payment_method = 'qris' then 'awaiting_payment' else 'pending_verification' end);
end;
$function$;

CREATE OR REPLACE FUNCTION public.promote_waitlist_for_event(_event_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  _event public.events;
  _booking public.bookings;
  _filled integer;
  _slots integer;
  _promoted integer := 0;
begin
  select * into _event from public.events where id = _event_id for update;
  if not found then return 0; end if;
  if _event.status <> 'active' or _event.deleted_at is not null then return 0; end if;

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

CREATE OR REPLACE FUNCTION public.cancel_event(_event_id uuid, _reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    _actor uuid := auth.uid();
    _event public.events;
    _booking public.bookings;
    _refund_id uuid;
    _cancelled_count integer := 0;
    _refund_count integer := 0;
    _refund_total bigint := 0;
    _notification_count integer := 0;
    _manual_review_count integer := 0;
    _message text;
BEGIN

    -- 1. Validasi Admin
    IF _actor IS NULL OR NOT COALESCE(
        public.has_role(
            _actor,
            'admin'::public.app_role
        ), false
    ) THEN
        RAISE EXCEPTION 'Akses Admin diperlukan.';
    END IF;

    -- 2. Validasi alasan pembatalan
    _reason := btrim(coalesce(_reason, ''));

    IF length(_reason) < 3
       OR length(_reason) > 500 THEN
        RAISE EXCEPTION
            'Alasan pembatalan wajib 3-500 karakter.';
    END IF;

    -- 3. Kunci jadwal
    SELECT * INTO _event
    FROM public.events
    WHERE id = _event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Jadwal tidak ditemukan.';
    END IF;

    IF _event.status <> 'active'
       OR _event.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION
            'Hanya jadwal aktif yang dapat dibatalkan.';
    END IF;

    -- 4. Batalkan jadwal terlebih dahulu
    -- agar waiting list tidak dipromosikan
    UPDATE public.events
    SET status = 'cancelled',
        cancelled_at = now(),
        cancelled_by = _actor,
        cancellation_reason = _reason,
        updated_at = now()
    WHERE id = _event_id;

    -- 5. Proses seluruh booking terkait
    FOR _booking IN
        SELECT *
        FROM public.bookings
        WHERE event_id = _event_id
          AND status <> 'cancelled'
        ORDER BY id
        FOR UPDATE
    LOOP

        _refund_id := NULL;

        -- Pembayaran yang sudah terverifikasi
        IF _booking.paid_at IS NOT NULL
           AND _booking.amount > 0
           AND _booking.payment_method IN (
               'qris', 'transfer'
           )
        THEN

            INSERT INTO public.refund_requests (
                booking_id,
                request_id,
                user_id,
                amount,
                payment_method,
                reason,
                status
            )
            VALUES (
                _booking.id,
                NULL,
                _booking.user_id,
                _booking.amount,
                _booking.payment_method,
                'Jadwal dibatalkan Admin: ' || _reason,
                'pending_review'
            )
            ON CONFLICT (booking_id) DO NOTHING
            RETURNING id INTO _refund_id;

            IF _refund_id IS NOT NULL THEN
                _refund_count := _refund_count + 1;
                _refund_total :=
                    _refund_total + _booking.amount;
            END IF;

            _message :=
                'Jadwal ' || _event.title ||
                ' dibatalkan. Periksa status refund ' ||
                'melalui menu Mabar Saya atau hubungi Admin.';

        -- Pembayaran belum terverifikasi
        ELSIF _booking.status IN (
                'pending_verification',
                'confirmed',
                'cancel_requested',
                'swap_requested'
              )
              OR _booking.payment_proof_path IS NOT NULL
              OR _booking.xendit_qr_id IS NOT NULL
        THEN

            _manual_review_count :=
                _manual_review_count + 1;

            _message :=
                'Jadwal ' || _event.title ||
                ' dibatalkan. Jika sudah membayar, ' ||
                'hubungi Admin untuk verifikasi ' ||
                'dan proses pengembalian dana.';

        ELSE

            _message :=
                'Jadwal ' || _event.title ||
                ' dibatalkan. Booking Anda ' ||
                'tidak lagi aktif.';

        END IF;

        -- 6. Tutup pengajuan booking yang tertunda
        UPDATE public.booking_requests
        SET status = 'rejected'
        WHERE booking_id = _booking.id
          AND status = 'pending';

        -- 7. Batalkan booking
        -- Bukti pembayaran tetap disimpan
        UPDATE public.bookings
        SET status = 'cancelled',
            waitlist_position = NULL,
            waitlist_offer_expires_at = NULL,
            updated_at = now()
        WHERE id = _booking.id;

        _cancelled_count := _cancelled_count + 1;

        -- 8. Notifikasi Pemain
        IF _booking.user_id IS NOT NULL THEN

            INSERT INTO public.notifications (
                user_id,
                kind,
                title,
                message
            )
            VALUES (
                _booking.user_id,
                'request',
                'Jadwal Mabar Dibatalkan',
                _message ||
                ' Alasan: ' || _reason
            );

            _notification_count :=
                _notification_count + 1;

        END IF;

    END LOOP;

    -- 9. Audit Log
    INSERT INTO public.event_lifecycle_logs (
        event_id,
        actor_id,
        action,
        old_status,
        new_status,
        reason,
        metadata
    )
    VALUES (
        _event_id,
        _actor,
        'cancel',
        'active',
        'cancelled',
        _reason,
        jsonb_build_object(
            'cancelled_bookings', _cancelled_count,
            'refund_requests', _refund_count,
            'refund_total', _refund_total,
            'manual_review', _manual_review_count,
            'external_slots_manual_review', _event.base_filled,
            'notifications', _notification_count
        )
    );

    -- 10. Response untuk Dashboard Admin
    RETURN jsonb_build_object(
        'success', true,
        'event_id', _event_id,
        'status', 'cancelled',
        'cancelled_bookings', _cancelled_count,
        'refund_requests', _refund_count,
        'refund_total', _refund_total,
        'manual_review', _manual_review_count,
            'external_slots_manual_review', _event.base_filled,
        'notifications', _notification_count
    );

END;
$function$;

CREATE OR REPLACE FUNCTION public.manage_event_lifecycle(_event_id uuid, _action text, _reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    _actor uuid := auth.uid();
    _event public.events;
    _old_status text;
    _new_status text;
    _booking_count integer;
BEGIN

    -- Validasi Admin
    IF _actor IS NULL OR NOT COALESCE(
        public.has_role(
            _actor,
            'admin'::public.app_role
        ), false
    ) THEN
        RAISE EXCEPTION 'Akses Admin diperlukan.';
    END IF;

    SELECT * INTO _event
    FROM public.events
    WHERE id = _event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Jadwal tidak ditemukan.';
    END IF;

    _old_status := _event.status;

    SELECT count(*) INTO _booking_count
    FROM public.bookings
    WHERE event_id = _event_id;

    IF length(coalesce(_reason, '')) > 500 THEN RAISE EXCEPTION 'Alasan maksimal 500 karakter.'; END IF;

    -- SOFT DELETE
    IF _action = 'soft_delete' THEN

        IF _event.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Jadwal sudah berada di Sampah.';
        END IF;

        IF _event.status = 'active'
           AND (_booking_count > 0 OR _event.base_filled > 0) THEN
            RAISE EXCEPTION
                'Batalkan jadwal terlebih dahulu.';
        END IF;

        UPDATE public.events
        SET deleted_at = now(),
            deleted_by = _actor,
            updated_at = now()
        WHERE id = _event_id;

    -- RESTORE
    ELSIF _action = 'restore' THEN

        IF _event.deleted_at IS NULL THEN
            RAISE EXCEPTION 'Jadwal tidak berada di Sampah.';
        END IF;

        UPDATE public.events
        SET deleted_at = NULL,
            deleted_by = NULL,
            updated_at = now()
        WHERE id = _event_id;

    -- ARCHIVE
    ELSIF _action = 'archive' THEN

        IF _event.deleted_at IS NOT NULL
           OR _event.status NOT IN (
               'completed', 'cancelled'
           ) THEN
            RAISE EXCEPTION
                'Hanya jadwal selesai atau dibatalkan yang dapat diarsipkan.';
        END IF;

        UPDATE public.events
        SET previous_status = status,
            status = 'archived',
            archived_at = now(),
            archived_by = _actor,
            updated_at = now()
        WHERE id = _event_id;

    -- UNARCHIVE
    ELSIF _action = 'unarchive' THEN

        IF _event.status <> 'archived'
           OR _event.deleted_at IS NOT NULL
           OR _event.previous_status IS NULL
           OR _event.previous_status NOT IN (
               'completed', 'cancelled'
           ) THEN
            RAISE EXCEPTION
                'Jadwal tidak dapat dikeluarkan dari arsip.';
        END IF;

        UPDATE public.events
        SET status = previous_status,
            previous_status = NULL,
            archived_at = NULL,
            archived_by = NULL,
            updated_at = now()
        WHERE id = _event_id;

    -- COMPLETE
    ELSIF _action = 'complete' THEN

        IF _event.status <> 'active'
           OR _event.deleted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Jadwal tidak aktif.';
        END IF;

        IF _event.starts_at > now() THEN
            RAISE EXCEPTION 'Jadwal belum dimulai.';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.bookings
            WHERE event_id = _event_id
            AND status IN (
                'awaiting_payment',
                'pending_verification',
                'waiting_list',
                'cancel_requested',
                'swap_requested'
            )
        ) THEN
            RAISE EXCEPTION
                'Selesaikan booking yang masih tertunda.';
        END IF;

        UPDATE public.events
        SET status = 'completed',
            completed_at = now(),
            updated_at = now()
        WHERE id = _event_id;

    ELSE
        RAISE EXCEPTION 'Tindakan tidak dikenali.';
    END IF;

    SELECT status INTO _new_status
    FROM public.events
    WHERE id = _event_id;

    -- Catat tindakan Admin
    INSERT INTO public.event_lifecycle_logs (
        event_id,
        actor_id,
        action,
        old_status,
        new_status,
        reason,
        metadata
    )
    VALUES (
        _event_id,
        _actor,
        _action,
        _old_status,
        _new_status,
        _reason,
        jsonb_build_object(
            'booking_count', _booking_count
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'event_id', _event_id,
        'action', _action,
        'previous_status', _old_status,
        'status', _new_status
    );

END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_booking_event_lifecycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
    _event_status text;
    _deleted_at timestamptz;
BEGIN
    -- Izinkan proses pembatalan booking yang sudah ada.
    IF TG_OP = 'UPDATE' THEN
        IF NEW.event_id = OLD.event_id
           AND NEW.status = 'cancelled'
        THEN
            RETURN NEW;
        END IF;
    END IF;

    -- Kunci jadwal untuk mencegah konflik transaksi.
    SELECT status, deleted_at
    INTO _event_status, _deleted_at
    FROM public.events
    WHERE id = NEW.event_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Jadwal mabar tidak ditemukan.';
    END IF;

    IF _event_status <> 'active'
       OR _deleted_at IS NOT NULL
    THEN
        RAISE EXCEPTION
            'Jadwal mabar sudah tidak aktif.';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.touch_event_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    IF (OLD.deleted_at IS NOT NULL OR OLD.status <> 'active')
       AND ROW(NEW.title,NEW.event_type,NEW.starts_at,NEW.time_slots,NEW.courts,NEW.venue,NEW.address,NEW.maps_url,NEW.price,NEW.quota_max,NEW.base_filled,NEW.is_featured,NEW.image_url,NEW.image_path)
       IS DISTINCT FROM ROW(OLD.title,OLD.event_type,OLD.starts_at,OLD.time_slots,OLD.courts,OLD.venue,OLD.address,OLD.maps_url,OLD.price,OLD.quota_max,OLD.base_filled,OLD.is_featured,OLD.image_url,OLD.image_path)
    THEN RAISE EXCEPTION 'Jadwal tidak aktif tidak dapat diubah.'; END IF;
    NEW.updated_at := now();
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_event_hard_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    RAISE EXCEPTION
        'Penghapusan permanen tidak diizinkan. Gunakan Soft Delete.';
END;
$function$;

CREATE OR REPLACE TRIGGER bookings_event_lifecycle_guard BEFORE INSERT OR UPDATE OF event_id, status ON public.bookings FOR EACH ROW EXECUTE FUNCTION guard_booking_event_lifecycle();
CREATE OR REPLACE TRIGGER events_prevent_hard_delete BEFORE DELETE ON public.events FOR EACH ROW EXECUTE FUNCTION prevent_event_hard_delete();
CREATE OR REPLACE TRIGGER events_touch_updated_at BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION touch_event_updated_at();
revoke all on function public.guard_booking_event_lifecycle(),public.touch_event_updated_at(),public.prevent_event_hard_delete(),public.promote_waitlist_for_event(uuid),public.cancel_event(uuid,text),public.manage_event_lifecycle(uuid,text,text) from public,anon,authenticated;
grant execute on function public.cancel_event(uuid,text),public.manage_event_lifecycle(uuid,text,text) to authenticated;
commit;
