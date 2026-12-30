-- Roster and confirmation wording; no change to payment/slot verification.
-- Names available only to Admin and confirmed players of the same session.
create or replace function public.newton_session_roster(p_event uuid)
returns table(display_name text, initials text, skill text, is_me boolean)
language sql stable security definer set search_path='' as $$
  select b.player_name,
    upper(left(split_part(btrim(b.player_name),' ',1),1) ||
      left(split_part(btrim(b.player_name),' ',2),1)),
    b.level::text, coalesce(b.user_id=auth.uid(),false)
  from public.bookings b
  where b.event_id=p_event and b.status='confirmed'
    and auth.uid() is not null
    and (public.has_role(auth.uid(),'admin'::public.app_role)
         or exists(select 1 from public.bookings own where own.event_id=p_event
             and own.user_id=auth.uid() and own.status='confirmed'))
  order by b.created_at,b.id
$$;
revoke all on function public.newton_session_roster(uuid) from public,anon,authenticated;
grant execute on function public.newton_session_roster(uuid) to authenticated;

-- Preserve old Android client contract; also repairs missing production RPC.
create or replace function public.mobile_session_players(p_event uuid)
returns table(initials text,skill text,is_me boolean)
language sql stable security definer set search_path='' as $$
  select r.initials,r.skill,r.is_me from public.newton_session_roster(p_event) r
$$;
revoke all on function public.mobile_session_players(uuid) from public,anon,authenticated;
grant execute on function public.mobile_session_players(uuid) to authenticated;

-- Used only by existing authorized payment RPCs. No client receives other booking details.
create function public.newton_mabar_confirmation_text(p_booking uuid)
returns text language sql stable set search_path='' as $$
  select concat('Halo ',b.player_name,'! Pembayaran Rp ',to_char(b.amount,'FM999G999G999G990'),
    ' terverifikasi. Kamu berhasil join Mabar Newton BC: ',e.title,
    ' | Tanggal: ',to_char(e.starts_at at time zone 'Asia/Jakarta','DD-MM-YYYY'),
    ' | Jam: ',e.time_slots,' WIB | Lokasi: ',e.venue,
    ' | Kode pendaftaran: ',b.code,
    '. Nama kamu sudah masuk daftar Pemain terkonfirmasi. Sampai jumpa di lapangan!')
  from public.bookings b join public.events e on e.id=b.event_id where b.id=p_booking
$$;
revoke all on function public.newton_mabar_confirmation_text(uuid) from public,anon,authenticated;
-- Replace just the three established success messages, retaining each environment's
-- payment logic and grants. Fail migration if the expected wording has drifted.
do $migration$
declare f text; next_f text;
begin
  f:=pg_get_functiondef('public.admin_verify_gopay(uuid,text,integer,timestamptz,boolean)'::regprocedure);
  next_f:=replace(f,$old$'Tiket ' || b.code || ' sudah aktif.'$old$,$new$public.newton_mabar_confirmation_text(b.id)$new$);
  if next_f=f then raise exception 'GoPay confirmation wording drift'; end if;
  execute next_f;
  f:=pg_get_functiondef('public.admin_review_booking(uuid,text,uuid,text)'::regprocedure);
  next_f:=replace(f,$old$'Pembayaran transfer telah diverifikasi. E-Ticket ' || _b.code || ' aktif.'$old$,$new$public.newton_mabar_confirmation_text(_b.id)$new$);
  if next_f=f then raise exception 'Transfer confirmation wording drift'; end if;
  execute next_f;
  f:=pg_get_functiondef('public.confirm_qris_payment(text,text,integer)'::regprocedure);
  next_f:=replace(f,$old$'Pembayaran QRIS diterima. E-Ticket ' || _b.code || ' untuk ' || coalesce(_title, 'mabar') || ' sudah aktif.'$old$,$new$public.newton_mabar_confirmation_text(_b.id)$new$);
  if next_f=f then raise exception 'Gateway confirmation wording drift'; end if;
  execute next_f;
end $migration$;
