-- Staging only: attach immutable QRIS proof before settlement.
create policy "Players upload own QRIS claim proof" on storage.objects for insert to authenticated
with check (bucket_id='booking-payment-proofs' and (storage.foldername(name))[1]=auth.uid()::text
and exists (select 1 from public.bookings b where b.id::text=(storage.foldername(name))[2] and b.user_id=auth.uid()
and b.status='awaiting_payment' and b.payment_method='qris' and b.payment_expires_at>now()
and b.xendit_qr_id is null and b.qr_string is null));

create or replace function public.submit_booking_transfer_proof(_booking_id uuid,_proof_path text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); b public.bookings; ts timestamptz;
begin
  if uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  select * into b from public.bookings where id=_booking_id and user_id=uid for update;
  if not found then raise exception 'Booking tidak ditemukan'; end if;
  ts := clock_timestamp();
  if not (coalesce(b.payment_method='transfer' and b.status='pending_verification',false)
       or coalesce(b.payment_method='qris' and b.status='awaiting_payment' and b.payment_expires_at>ts
          and b.payment_proof_path is null and b.xendit_qr_id is null and b.qr_string is null,false))
    then raise exception 'Booking tidak sedang menunggu bukti pembayaran'; end if;
  if _proof_path is null or _proof_path !~ ('^' || uid::text || '/' || b.id::text || '/[A-Za-z0-9._-]+$') then
    raise exception 'Lokasi file bukti pembayaran tidak valid'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='booking-payment-proofs' and o.name=_proof_path and o.owner_id=uid::text)
    then raise exception 'File bukti pembayaran tidak ditemukan atau bukan milik akun ini'; end if;
  update public.bookings set payment_proof_path=_proof_path,payment_proof_uploaded_at=ts,updated_at=ts,
    status='pending_verification' where id=b.id;
  return jsonb_build_object('booking_id',b.id,'uploaded_at',ts);
end $$;
revoke all on function public.submit_booking_transfer_proof(uuid,text) from public,anon,authenticated;
grant execute on function public.submit_booking_transfer_proof(uuid,text) to authenticated;

create or replace function public.admin_verify_gopay(
  _booking_id uuid, _transaction_id text, _gross_idr integer,
  _merchant_time timestamptz, _checked_success boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  b public.bookings;
  ref text := upper(btrim(_transaction_id));
  ts timestamptz;
begin
  if actor is null or public.has_role(actor,'admin'::public.app_role) is not true then
    raise exception 'Akses Admin diperlukan';
  end if;
  if _checked_success is not true or ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$' then
    raise exception 'Periksa status berhasil dan nomor transaksi GoPay Merchant';
  end if;
  select * into b from public.bookings where id=_booking_id for update;
  ts := clock_timestamp();
  if not found or b.user_id is null or b.user_id = actor or b.status is distinct from 'pending_verification'
     or b.payment_method is distinct from 'qris' or b.paid_at is not null
     or b.xendit_qr_id is not null or b.qr_string is not null then
    raise exception 'Booking tidak memenuhi syarat verifikasi QRIS manual';
  end if;
  if b.payment_proof_path is null or b.payment_proof_uploaded_at is null or not exists (
    select 1 from storage.objects o where o.bucket_id='booking-payment-proofs'
      and o.name=b.payment_proof_path and o.owner_id=b.user_id::text
  ) then raise exception 'Bukti QRIS Pemain wajib tersedia'; end if;
  if _gross_idr is null or _gross_idr <= 0 or b.amount is distinct from _gross_idr then
    raise exception 'Nominal bruto tidak sesuai tagihan';
  end if;
  if b.payment_expires_at is null or b.payment_proof_uploaded_at > b.payment_expires_at or _merchant_time is null
     or _merchant_time + interval '1 minute' <= b.created_at or _merchant_time > b.payment_proof_uploaded_at or _merchant_time > ts then
    raise exception 'Waktu transaksi tidak sesuai atau slot kedaluwarsa. Periksa manual sebelum tindakan lanjut';
  end if;
  begin
    insert into public.newton_gopay_receipts(booking_id, transaction_id, gross_idr, merchant_time, reviewed_by)
    values (b.id, ref, _gross_idr, _merchant_time, actor);
  exception when unique_violation then
    raise exception 'Transaksi atau booking sudah diverifikasi';
  end;
  update public.bookings set status='confirmed', paid_at=greatest(_merchant_time,b.created_at), updated_at=ts where id=b.id;
  insert into public.notifications(user_id,kind,title,message)
    values (b.user_id,'payment','Pembayaran QRIS terverifikasi','Tiket ' || b.code || ' sudah aktif.');
  return b.id;
end;
$$;
revoke all on function public.admin_verify_gopay(uuid,text,integer,timestamptz,boolean) from public, anon, authenticated;
grant execute on function public.admin_verify_gopay(uuid,text,integer,timestamptz,boolean) to authenticated;

-- For an unverified QRIS claim, allow Admin to resolve it before changes to the slot.
create function public.guard_unverified_qris_change() returns trigger language plpgsql set search_path='' as $$
begin
  if old.payment_method='qris' and old.status='pending_verification' and old.paid_at is null
    and new.status in ('cancel_requested','swap_requested') then
    raise exception 'Admin harus menyelesaikan pemeriksaan pembayaran QRIS terlebih dahulu';
  end if;
  return new;
end $$;
create trigger guard_unverified_qris_change before update on public.bookings
for each row execute function public.guard_unverified_qris_change();

create function public.admin_reject_gopay(_booking_id uuid,_reason text,_checked_no_payment boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); b public.bookings; reason text := btrim(coalesce(_reason,''));
begin
  if actor is null or public.has_role(actor,'admin'::public.app_role) is not true then
    raise exception 'Akses Admin diperlukan'; end if;
  if _checked_no_payment is not true or length(reason)<5 or length(reason)>500 then
    raise exception 'Periksa bahwa dana tidak diterima dan isi alasan penolakan'; end if;
  select * into b from public.bookings where id=_booking_id for update;
  if not found or b.user_id=actor or b.status is distinct from 'pending_verification'
    or b.payment_method is distinct from 'qris' or b.paid_at is not null
    or b.xendit_qr_id is not null or b.qr_string is not null then raise exception 'Booking tidak memenuhi syarat penolakan'; end if;
  update public.bookings set status='cancelled',updated_at=clock_timestamp() where id=b.id;
  insert into public.booking_admin_actions(booking_id,actor_id,action,reason) values(b.id,actor,'reject_qris',reason);
  insert into public.notifications(user_id,kind,title,message) values(b.user_id,'payment','Bukti QRIS belum terverifikasi','Booking '||b.code||' dibatalkan setelah pemeriksaan Admin: '||reason);
  return b.id;
end $$;
alter table public.booking_admin_actions drop constraint booking_admin_actions_action_check;
alter table public.booking_admin_actions add constraint booking_admin_actions_action_check check(action in ('approve_transfer','reject_transfer','approve_cancel','reject_cancel','approve_swap','reject_swap','reject_qris'));
revoke all on function public.admin_reject_gopay(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.admin_reject_gopay(uuid,text,boolean) to authenticated;
