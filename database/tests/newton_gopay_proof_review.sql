begin;
do $test$
declare
  admin_id uuid := (select user_id from public.user_roles where role='admin' limit 1);
  players uuid[] := array(select id from auth.users where not public.has_role(id,'admin') limit 2);
  ev uuid;
  a uuid; b uuid; c uuid; t timestamptz := now(); path text;
  item record;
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
end $test$;
select 'passed' result;
rollback;