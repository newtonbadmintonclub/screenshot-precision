-- Newton BC mobile staging. Manual review only. No gateway credentials.
create table public.newton_gopay_receipts (
  booking_id uuid primary key references public.bookings(id),
  transaction_id text unique not null,
  gross_idr integer not null check (gross_idr > 0),
  merchant_time timestamptz not null,
  reviewed_by uuid not null,
  reviewed_at timestamptz not null default clock_timestamp()
);
alter table public.newton_gopay_receipts enable row level security;
revoke all on public.newton_gopay_receipts from public, anon, authenticated;
grant select on public.newton_gopay_receipts to authenticated;
create policy "Admin reads verified receipts" on public.newton_gopay_receipts
for select to authenticated using (public.has_role((select auth.uid()), 'admin'::public.app_role));

create function public.admin_verify_gopay(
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
  if not found or b.user_id is null or b.user_id = actor or b.status is distinct from 'awaiting_payment'
     or b.payment_method is distinct from 'qris' or b.paid_at is not null
     or b.xendit_qr_id is not null or b.qr_string is not null then
    raise exception 'Booking tidak memenuhi syarat verifikasi QRIS manual';
  end if;
  if _gross_idr is null or _gross_idr <= 0 or b.amount is distinct from _gross_idr then
    raise exception 'Nominal bruto tidak sesuai tagihan';
  end if;
  if b.payment_expires_at is null or b.payment_expires_at <= ts or _merchant_time is null
     or _merchant_time < b.created_at or _merchant_time > ts then
    raise exception 'Waktu transaksi tidak sesuai atau slot kedaluwarsa. Periksa manual sebelum tindakan lanjut';
  end if;
  begin
    insert into public.newton_gopay_receipts(booking_id, transaction_id, gross_idr, merchant_time, reviewed_by)
    values (b.id, ref, _gross_idr, _merchant_time, actor);
  exception when unique_violation then
    raise exception 'Transaksi atau booking sudah diverifikasi';
  end;
  update public.bookings set status='confirmed', paid_at=_merchant_time, updated_at=ts where id=b.id;
  insert into public.notifications(user_id,kind,title,message)
    values (b.user_id,'payment','Pembayaran QRIS terverifikasi','Tiket ' || b.code || ' sudah aktif.');
  return b.id;
end;
$$;
revoke all on function public.admin_verify_gopay(uuid,text,integer,timestamptz,boolean) from public, anon, authenticated;
grant execute on function public.admin_verify_gopay(uuid,text,integer,timestamptz,boolean) to authenticated;
