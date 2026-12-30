begin;
do $test$
declare
  admin_id uuid := (select user_id from public.user_roles where role='admin' limit 1);
  players uuid[] := array(select id from auth.users where not public.has_role(id,'admin') limit 2);
  ev uuid; a public.bookings; b public.bookings; path text; t timestamptz:=now();
begin
  if array_length(players,1)<2 then raise exception 'Test needs two staging players'; end if;
  if has_function_privilege('anon','public.newton_session_roster(uuid)','execute')
    or has_function_privilege('authenticated','public.newton_mabar_confirmation_text(uuid)','execute') then raise exception 'Unexpected public access'; end if;
  insert into public.events(title,starts_at,time_slots,price,quota_max)
    select 'Mabar Uji Konfirmasi',now()+interval '2 days',time_slots,20000,12 from public.events limit 1 returning id into ev;
  perform set_config('request.jwt.claim.sub',players[1]::text,true);
  a:=public.book_event(ev,'Pemain Uji Satu','0800000000','Beginner','qris');
  if exists(select 1 from public.newton_session_roster(ev)) then raise exception 'Unpaid may see roster'; end if;
  path:=players[1]::text||'/'||a.id::text||'/synthetic.png';
  insert into storage.objects(bucket_id,name,owner_id) values('booking-payment-proofs',path,players[1]::text);
  perform public.submit_booking_transfer_proof(a.id,path);
  perform set_config('request.jwt.claim.sub',players[2]::text,true);
  b:=public.book_event(ev,'Pemain Uji Dua','0800000001','Beginner','transfer');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if exists(select 1 from public.newton_session_roster(ev)) then raise exception 'Pending entries on roster'; end if;
  perform public.admin_verify_gopay(a.id,'TEST-MABAR-CONFIRMATION',20000,t,true);
  if (select count(*) from public.newton_session_roster(ev))<>1 then raise exception 'Confirmed missing or pending visible'; end if;
  if not exists(select 1 from public.notifications where user_id=players[1] and message like '%berhasil join Mabar%' and message like '%Mabar Uji Konfirmasi%' and message like '%'||a.code||'%') then raise exception 'Missing confirmation details'; end if;
  perform set_config('request.jwt.claim.sub',players[2]::text,true);
  if exists(select 1 from public.newton_session_roster(ev)) then raise exception 'Unconfirmed user sees names'; end if;
  perform set_config('request.jwt.claim.sub',players[1]::text,true);
  if not exists(select 1 from public.newton_session_roster(ev) where display_name='Pemain Uji Satu' and is_me) then raise exception 'Missing player name'; end if;
  if (select count(*) from public.mobile_session_players(ev))<>1 then raise exception 'Legacy API failed'; end if;
  update public.bookings set status='cancelled' where id=a.id;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  if exists(select 1 from public.newton_session_roster(ev)) then raise exception 'Cancelled row still on roster'; end if;
end $test$;
select 'confirmation, roster and privacy passed' as result;
rollback;
