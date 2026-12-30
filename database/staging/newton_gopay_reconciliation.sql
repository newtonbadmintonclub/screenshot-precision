-- Staging only. Independent ledger for verified funds that cannot activate a ticket.
create table public.newton_gopay_transaction_keys(
  transaction_id text primary key,
  booking_id uuid not null references public.bookings(id),
  disposition text not null check(disposition in ('ticket','exception')),
  registered_at timestamptz not null default clock_timestamp()
);
alter table public.newton_gopay_transaction_keys enable row level security;
revoke all on public.newton_gopay_transaction_keys from public,anon,authenticated;
insert into public.newton_gopay_transaction_keys(transaction_id,booking_id,disposition)
select upper(btrim(transaction_id)),booking_id,'ticket' from public.newton_gopay_receipts;

create table public.newton_gopay_exceptions(
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  user_id uuid not null references auth.users(id),
  transaction_id text unique not null,
  gross_idr integer not null check(gross_idr>0),
  merchant_time timestamptz not null,
  category text not null check(category in ('late_or_cancelled','duplicate')),
  status text not null default 'pending_review' check(status in ('pending_review','processing','refunded')),
  matching_note text not null check(length(matching_note) between 5 and 500),
  recorded_by uuid not null references auth.users(id),
  recorded_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  refund_reference text unique,
  refund_note text,
  refunded_at timestamptz,
  refunded_by uuid references auth.users(id),
  check((status='refunded')=(refund_reference is not null and refunded_at is not null and refunded_by is not null))
);
alter table public.newton_gopay_exceptions enable row level security;
revoke all on public.newton_gopay_exceptions from public,anon,authenticated;
grant select on public.newton_gopay_exceptions to authenticated;
create policy "Admins read reconciled GoPay payments" on public.newton_gopay_exceptions for select to authenticated
using(public.has_role((select auth.uid()),'admin'::public.app_role));

create table public.newton_gopay_exception_actions(
  id uuid primary key default gen_random_uuid(),
  exception_id uuid not null references public.newton_gopay_exceptions(id),
  action text not null check(action in ('recorded','processing','refunded')),
  actor_id uuid not null references auth.users(id),
  note text not null,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.newton_gopay_exception_actions enable row level security;
revoke all on public.newton_gopay_exception_actions from public,anon,authenticated;
grant select on public.newton_gopay_exception_actions to authenticated;
create policy "Admins read exception audit" on public.newton_gopay_exception_actions for select to authenticated
using(public.has_role((select auth.uid()),'admin'::public.app_role));

-- The same transaction cannot enter either ledger twice, including concurrent requests.
create function public.reserve_newton_gopay_transaction() returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.transaction_id:=upper(btrim(new.transaction_id));
  insert into public.newton_gopay_transaction_keys(transaction_id,booking_id,disposition)
  values(new.transaction_id,new.booking_id,case when tg_table_name='newton_gopay_receipts' then 'ticket' else 'exception' end);
  return new;
exception when unique_violation then raise exception 'Transaksi atau booking sudah diverifikasi';
end $$;
revoke all on function public.reserve_newton_gopay_transaction() from public,anon,authenticated;
create trigger reserve_gopay_ticket_transaction before insert on public.newton_gopay_receipts
for each row execute function public.reserve_newton_gopay_transaction();
create trigger reserve_gopay_exception_transaction before insert on public.newton_gopay_exceptions
for each row execute function public.reserve_newton_gopay_transaction();

create function public.admin_record_gopay_exception(
  _booking_id uuid,_transaction_id text,_gross_idr integer,_merchant_time timestamptz,_matching_note text,_checked_success boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); b public.bookings; category text; ref text:=upper(btrim(_transaction_id)); note text:=btrim(coalesce(_matching_note,'')); item uuid;
begin
  if actor is null or public.has_role(actor,'admin'::public.app_role) is not true then raise exception 'Akses Admin diperlukan'; end if;
  if _checked_success is not true or ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$'
     or _gross_idr is null or _gross_idr<=0 or _merchant_time is null or _merchant_time>clock_timestamp()
     or length(note) not between 5 and 500 then raise exception 'Rincian transaksi dan bukti pencocokan wajib diisi'; end if;
  select * into b from public.bookings where id=_booking_id for update;
  if not found or b.user_id is null or b.user_id=actor or b.payment_method is distinct from 'qris'
    or b.xendit_qr_id is not null or b.qr_string is not null then raise exception 'Booking bukan QRIS manual yang valid'; end if;
  if _merchant_time+interval '1 minute'<=b.created_at then raise exception 'Waktu transaksi mendahului booking'; end if;
  if b.paid_at is not null and exists(select 1 from public.newton_gopay_receipts r where r.booking_id=b.id) then category:='duplicate';
  elsif b.paid_at is null and (b.status='cancelled' or (b.status='awaiting_payment' and b.payment_expires_at<=clock_timestamp())) then category:='late_or_cancelled';
  else raise exception 'Booking masih dapat diverifikasi melalui alur biasa atau perlu pemeriksaan lain'; end if;
  insert into public.newton_gopay_exceptions(booking_id,user_id,transaction_id,gross_idr,merchant_time,category,matching_note,recorded_by)
    values(b.id,b.user_id,ref,_gross_idr,_merchant_time,category,note,actor) returning id into item;
  insert into public.newton_gopay_exception_actions(exception_id,action,actor_id,note) values(item,'recorded',actor,note);
  insert into public.notifications(user_id,kind,title,message)
    values(b.user_id,'payment','Pembayaran QRIS perlu pengembalian','Admin mencatat pembayaran QRIS tambahan atau terlambat Rp'||_gross_idr||' untuk booking '||b.code||'. Dana belum dikembalikan. Status tiket tidak berubah.');
  return item;
end $$;
revoke all on function public.admin_record_gopay_exception(uuid,text,integer,timestamptz,text,boolean) from public,anon,authenticated;
grant execute on function public.admin_record_gopay_exception(uuid,text,integer,timestamptz,text,boolean) to authenticated;

-- A refund reference cannot be reused across standard or exception GoPay refunds.
create table public.newton_gopay_refund_keys(
  refund_reference text primary key,
  booking_id uuid not null references public.bookings(id),
  recorded_at timestamptz not null default clock_timestamp()
);
alter table public.newton_gopay_refund_keys enable row level security;
revoke all on public.newton_gopay_refund_keys from public,anon,authenticated;
insert into public.newton_gopay_refund_keys(refund_reference,booking_id)
select upper(btrim(f.external_reference)),f.booking_id from public.refund_requests f join public.newton_gopay_receipts r on r.booking_id=f.booking_id
where f.status='completed' and nullif(btrim(f.external_reference),'') is not null;

create function public.guard_newton_gopay_refund() returns trigger language plpgsql security definer set search_path='' as $$
declare paid public.newton_gopay_receipts; ref text;
begin
  if new.status='completed' and old.status is distinct from 'completed' then
    select * into paid from public.newton_gopay_receipts where booking_id=new.booking_id;
    if found then
      ref:=upper(btrim(new.external_reference));
      if ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$' or new.amount<>paid.gross_idr
        or not exists(select 1 from public.bookings where id=new.booking_id and status='cancelled')
      then raise exception 'Refund GoPay harus menyertakan referensi valid, nominal sesuai ledger dan booking dibatalkan'; end if;
      insert into public.newton_gopay_refund_keys(refund_reference,booking_id) values(ref,new.booking_id);
    end if;
  end if;
  return new;
exception when unique_violation then raise exception 'Referensi refund sudah digunakan';
end $$;
revoke all on function public.guard_newton_gopay_refund() from public,anon,authenticated;
create trigger guard_gopay_refund_completion before update on public.refund_requests
for each row execute function public.guard_newton_gopay_refund();

create function public.admin_update_gopay_exception(_exception_id uuid,_status text,_note text,_refund_reference text default null,_checked_refunded boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.newton_gopay_exceptions; note text:=btrim(coalesce(_note,'')); ref text:=upper(btrim(_refund_reference));
begin
  if actor is null or public.has_role(actor,'admin'::public.app_role) is not true then raise exception 'Akses Admin diperlukan'; end if;
  if length(note) not between 5 and 500 then raise exception 'Catatan pemeriksaan wajib diisi'; end if;
  select * into item from public.newton_gopay_exceptions where id=_exception_id for update;
  if not found or item.user_id=actor then raise exception 'Rekonsiliasi tidak ditemukan'; end if;
  if item.status='pending_review' and _status='processing' then
    update public.newton_gopay_exceptions set status='processing',updated_at=clock_timestamp() where id=item.id;
  elsif item.status='processing' and _status='refunded' then
    if _checked_refunded is not true or ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$' then raise exception 'Konfirmasi refund selesai dan referensi pengembalian wajib diisi'; end if;
    insert into public.newton_gopay_refund_keys(refund_reference,booking_id) values(ref,item.booking_id);
    update public.newton_gopay_exceptions set status='refunded',refund_reference=ref,refund_note=note,refunded_at=clock_timestamp(),refunded_by=actor,updated_at=clock_timestamp() where id=item.id;
  else raise exception 'Perubahan status rekonsiliasi tidak diizinkan'; end if;
  insert into public.newton_gopay_exception_actions(exception_id,action,actor_id,note) values(item.id,_status,actor,note);
  insert into public.notifications(user_id,kind,title,message)
    values(item.user_id,'payment',case when _status='refunded' then 'Refund QRIS tercatat selesai' else 'Refund QRIS sedang diproses' end,
    case when _status='refunded' then 'Admin mengonfirmasi pengembalian Rp'||item.gross_idr||' melalui GoPay Merchant. Periksa riwayat pembayaran.' else 'Admin sedang menyiapkan refund. Dana belum dikembalikan.' end);
  return item.id;
exception when unique_violation then raise exception 'Referensi refund sudah digunakan';
end $$;
revoke all on function public.admin_update_gopay_exception(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.admin_update_gopay_exception(uuid,text,text,text,boolean) to authenticated;
