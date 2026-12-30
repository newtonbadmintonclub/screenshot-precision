-- Staging: mismatched payment is fully refunded rather than partially settling a ticket.
alter table public.newton_gopay_exceptions drop constraint newton_gopay_exceptions_category_check;
alter table public.newton_gopay_exceptions add constraint newton_gopay_exceptions_category_check check(category in ('late_or_cancelled','duplicate','amount_mismatch'));
create or replace function public.admin_record_gopay_exception(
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
  elsif b.status='pending_verification' and b.paid_at is null and b.amount<>_gross_idr
    and b.payment_proof_uploaded_at is not null and _merchant_time<=b.payment_proof_uploaded_at
    and exists(select 1 from storage.objects o where o.bucket_id='booking-payment-proofs' and o.name=b.payment_proof_path and o.owner_id=b.user_id::text)
    then category:='amount_mismatch';
  else raise exception 'Booking masih dapat diverifikasi melalui alur biasa atau perlu pemeriksaan lain'; end if;
  insert into public.newton_gopay_exceptions(booking_id,user_id,transaction_id,gross_idr,merchant_time,category,matching_note,recorded_by)
    values(b.id,b.user_id,ref,_gross_idr,_merchant_time,category,note,actor) returning id into item;
  insert into public.newton_gopay_exception_actions(exception_id,action,actor_id,note) values(item,'recorded',actor,note);
  if category='amount_mismatch' then
    update public.bookings set status='cancelled',updated_at=clock_timestamp() where id=b.id;
  end if;
  insert into public.notifications(user_id,kind,title,message)
    values(b.user_id,'payment','Pembayaran QRIS perlu pengembalian','Admin mencatat pembayaran QRIS Rp'||_gross_idr||' untuk booking '||b.code||'. Dana belum dikembalikan. '||
      case when category='amount_mismatch' then 'Nominal tidak sesuai tagihan; booking dibatalkan. Daftar ulang setelah pemeriksaan Admin.' else 'Status tiket tidak berubah.' end);
  return item;
end $$;
revoke all on function public.admin_record_gopay_exception(uuid,text,integer,timestamptz,text,boolean) from public,anon,authenticated;
grant execute on function public.admin_record_gopay_exception(uuid,text,integer,timestamptz,text,boolean) to authenticated;

