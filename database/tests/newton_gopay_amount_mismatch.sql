begin;
do $test$
declare
  admin_id uuid := (select user_id from public.user_roles where role='admin' limit 1);
  players uuid[] := array(select id from auth.users where not public.has_role(id,'admin') limit 2);
  ev uuid;
  a uuid; b uuid; c uuid; t timestamptz := now(); path text;
  item record; ex1 uuid; ex2 uuid; ex3 uuid; b2 uuid; refund_id uuid;
begin
  if has_function_privilege('anon','public.admin_verify_gopay(uuid,text,integer,timestamptz,boolean)','execute')
    or not has_function_privilege('authenticated','public.admin_verify_gopay(uuid,text,integer,timestamptz,boolean)','execute')
    or has_table_privilege('authenticated','public.newton_gopay_receipts','insert') then raise exception 'ACL'; end if;
  insert into public.events(title,starts_at,time_slots,price,quota_max)
    select 'Uji Newton', now()+interval '2 days',time_slots,20000,12 from public.events limit 1 returning id into ev;
  foreach a in array players loop
    perform set_config('request.jwt.claim.sub',a::text,true);
    perform public.book_event(ev,'Pemain Uji','0800000000','Beginner','qris');
  end loop;
  select id into a from public.bookings where event_id=ev and user_id=players[1];
  select id into b from public.bookings where event_id=ev and user_id=players[2];
  begin
    perform public.admin_verify_gopay(a,'TEST-123',20000,t,true);
    raise exception 'Player allowed';
  exception when others then if sqlerrm <> 'Akses Admin diperlukan' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  begin
    perform public.admin_verify_gopay(a,'TEST-123',20000,t,true);
    raise exception 'Approved without proof';
  exception when others then if sqlerrm not like 'Booking tidak%' then raise; end if; end;
  foreach c in array array[a,b] loop
    perform set_config('request.jwt.claim.sub',(select user_id::text from public.bookings where id=c),true);
    path := auth.uid()::text || '/' || c::text || '/synthetic.png';
    begin
      perform public.submit_booking_transfer_proof(c,path);
      raise exception 'Accepted missing file';
    exception when others then if sqlerrm not like 'File bukti%' then raise; end if; end;
    insert into storage.objects(bucket_id,name,owner_id) values('booking-payment-proofs',path,auth.uid()::text);
    perform public.submit_booking_transfer_proof(c,path);
    begin
      perform public.submit_booking_transfer_proof(c,path);
      raise exception 'Accepted duplicate proof';
    exception when others then if sqlerrm not like 'Booking tidak%' then raise; end if; end;
  end loop;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  for item in select * from (values
    ('TEST-123',19999,t,true,'Nominal%'),
    ('TEST-123',20001,t,true,'Nominal%'),
    ('TEST-123',20000,t,false,'Periksa%'),
    (null,20000,t,true,'Periksa%'),
    ('TEST-123',20000,t-interval '1 hour',true,'Waktu%'),
    ('TEST-123',20000,t+interval '1 hour',true,'Waktu%')
  ) cases(ref,amt,mt,checked,expected) loop
    begin
      perform public.admin_verify_gopay(a,item.ref,item.amt,item.mt,item.checked);
      raise exception 'Unexpected acceptance';
    exception when others then if sqlerrm not like item.expected then raise; end if; end;
  end loop;
  perform public.admin_verify_gopay(a,'TEST-123',20000,date_trunc('minute',t),true);
  begin
    perform public.admin_verify_gopay(b,' test-123 ',20000,date_trunc('minute',t),true);
    raise exception 'Duplicate accepted';
  exception when others then if sqlerrm not like 'Transaksi atau%' then raise; end if; end;
  begin
    perform public.admin_verify_gopay(a,'TEST-456',20000,t,true);
    raise exception 'Replay accepted';
  exception when others then if sqlerrm not like 'Booking tidak%' then raise; end if; end;
  update public.bookings set payment_expires_at=t-interval '1 hour' where id=b;
  begin
    perform public.admin_verify_gopay(b,'TEST-456',20000,t,true);
    raise exception 'Expired accepted';
  exception when others then if sqlerrm not like 'Waktu%' then raise; end if; end;
  if not exists(select from public.bookings where id=a and status='confirmed' and paid_at=greatest(created_at,date_trunc('minute',t)))
    or not exists(select from public.bookings where id=b and status='pending_verification')
    or (select count(*) from public.newton_gopay_receipts where booking_id in (a,b))<>1
    or not exists(select from public.notifications where user_id=players[1] and title='Pembayaran QRIS terverifikasi' and created_at>=t)
    then raise exception 'Invalid result'; end if;
  perform public.admin_reject_gopay(b,'Tidak ada pembayaran uji',true);
  if not exists(select from public.bookings where id=b and status='cancelled') then raise exception 'Reject failed'; end if;
  -- Reconciliation is independent of seat and ticket state.
  begin
    perform public.admin_record_gopay_exception(a,'TEST-123',20000,t,'Cocok bukti fiktif',true);
    raise exception 'Receipt replay via exception';
  exception when others then if sqlerrm not like 'Transaksi atau%' then raise; end if; end;
  ex1:=public.admin_record_gopay_exception(a,'DUPLICATE-001',20000,t,'Bukti kedua sudah cocok',true);
  ex2:=public.admin_record_gopay_exception(b,'LATE-001',20000,t,'Pembayaran setelah pembatalan',true);
  if not exists(select from public.newton_gopay_exceptions where id=ex1 and category='duplicate' and status='pending_review')
    or not exists(select from public.newton_gopay_exceptions where id=ex2 and category='late_or_cancelled' and status='pending_review')
    or not exists(select from public.bookings where id=b and status='cancelled' and paid_at is null)
    or not exists(select from public.bookings where id=a and status='confirmed') then raise exception 'Seat or ticket was changed'; end if;
  begin
    perform public.admin_record_gopay_exception(b,' duplicate-001 ',20000,t,'Reused data',true);
    raise exception 'Duplicate exception accepted';
  exception when others then if sqlerrm not like 'Transaksi atau%' then raise; end if; end;
  begin
    perform public.admin_update_gopay_exception(ex1,'refunded','Tidak boleh lompat status','REFUND-001',true);
    raise exception 'Skipped refund stage';
  exception when others then if sqlerrm not like 'Perubahan status%' then raise; end if; end;
  perform public.admin_update_gopay_exception(ex1,'processing','Siapkan refund fiktif');
  begin
    perform public.admin_update_gopay_exception(ex1,'refunded','Cek belum selesai','REFUND-001',false);
    raise exception 'Unconfirmed refund';
  exception when others then if sqlerrm not like 'Konfirmasi%' then raise; end if; end;
  perform public.admin_update_gopay_exception(ex1,'refunded','Refund sintetis selesai','REFUND-001',true);
  perform public.admin_update_gopay_exception(ex2,'processing','Siapkan refund terlambat');
  begin
    perform public.admin_update_gopay_exception(ex2,'refunded','Referensi duplikat',' refund-001 ',true);
    raise exception 'Duplicate refund accepted';
  exception when others then if sqlerrm not like 'Referensi refund%' then raise; end if; end;
  perform public.admin_update_gopay_exception(ex2,'refunded','Refund sintetis selesai','REFUND-002',true);
  -- New booking must not consume an exception transaction.
  perform set_config('request.jwt.claim.sub',players[2]::text,true);
  b2:=(public.book_event(ev,'Pemain Uji','0800000000','Beginner','qris')).id;
  path:=players[2]::text||'/'||b2::text||'/synthetic.png';
  insert into storage.objects(bucket_id,name,owner_id) values('booking-payment-proofs',path,players[2]::text);
  perform public.submit_booking_transfer_proof(b2,path);
  begin
    perform public.admin_update_gopay_exception(ex2,'processing','Player not authorized');
    raise exception 'Player updated refund';
  exception when others then if sqlerrm not like 'Akses Admin%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  begin
    perform public.admin_verify_gopay(b2,'LATE-001',20000,(select payment_proof_uploaded_at from public.bookings where id=b2),true);
    raise exception 'Exception replayed as settlement';
  exception when others then if sqlerrm not like 'Transaksi atau%' then raise; end if; end;
  begin
    perform public.admin_record_gopay_exception(b2,'EXACT-001',20000,(select payment_proof_uploaded_at from public.bookings where id=b2),'Bukti fiktif cocok',true);
    raise exception 'Normal payment was routed to refund';
  exception when others then if sqlerrm not like 'Booking masih%' then raise; end if; end;
  ex3:=public.admin_record_gopay_exception(b2,'MISMATCH-001',1000,(select payment_proof_uploaded_at from public.bookings where id=b2),'Nominal fiktif tidak sesuai',true);
  if not exists(select from public.newton_gopay_exceptions where id=ex3 and category='amount_mismatch' and gross_idr=1000)
    or not exists(select from public.bookings where id=b2 and status='cancelled' and paid_at is null) then raise exception 'Mismatched payment failed'; end if;
  perform public.admin_update_gopay_exception(ex3,'processing','Uji nominal salah');
  perform public.admin_update_gopay_exception(ex3,'refunded','Uji refund nominal salah','REFUND-004',true);
  -- Standard ticket refund must also enforce global reference reuse.
  update public.bookings set status='cancelled' where id=a;
  insert into public.refund_requests(booking_id,user_id,amount,payment_method,status,reason) values(a,players[1],20000,'qris','processing','Uji refund tiket') returning id into refund_id;
  begin
    perform public.admin_update_refund_status(refund_id,'completed','Refund uji','REFUND-001');
    raise exception 'Cross-ledger refund reused';
  exception when others then if sqlerrm not like 'Referensi refund%' then raise; end if; end;
  perform public.admin_update_refund_status(refund_id,'completed','Refund uji','REFUND-003');
  if (select count(*) from public.newton_gopay_exceptions where id in(ex1,ex2) and status='refunded')<>2
    or not exists(select from public.refund_requests where id=refund_id and status='completed')
    then raise exception 'Refund result incorrect'; end if;
end $test$;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where not public.has_role(id,'admin') limit 1),true) is not null;
set local role authenticated;
do $$ begin
 if exists(select 1 from public.newton_gopay_exceptions) or exists(select 1 from public.newton_gopay_exception_actions) then raise exception 'Pemain dapat membaca ledger Admin'; end if;
 if has_table_privilege('authenticated','public.newton_gopay_exceptions','insert') or has_table_privilege('authenticated','public.newton_gopay_transaction_keys','select') then raise exception 'Terlalu banyak grants'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select user_id::text from public.user_roles where role='admin' limit 1),true) is not null;
set local role authenticated;
do $$ begin
 if (select count(*) from public.newton_gopay_exceptions where transaction_id in ('DUPLICATE-001','LATE-001'))<>2 then raise exception 'Admin tidak dapat melihat rekonsiliasi'; end if;
end $$;
reset role;
select 'passed with authenticated RLS' result;
rollback;