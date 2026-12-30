-- Transactional staging fixture; all changes roll back.
begin;
do $fixture$
declare a uuid; p uuid[]; ev uuid; u uuid; t timestamptz:=now();
begin
  select user_id into a from public.user_roles where role='admin' limit 1;
  p:=array(select id from auth.users where not public.has_role(id,'admin') limit 2);
  if a is null or cardinality(p)<2 then raise exception 'Staging fixtures missing'; end if;
  perform set_config('newton.notice.admin',a::text,true);
  perform set_config('newton.notice.player',p[1]::text,true);
  perform set_config('newton.notice.time',t::text,true);
  insert into public.events(title,starts_at,time_slots,price,quota_max)
    select 'Uji notifikasi sintetis',t+interval '2 days',time_slots,123457,12 from public.events limit 1 returning id into ev;
  foreach u in array p loop
    perform set_config('request.jwt.claim.sub',u::text,true);
    perform public.book_event(ev,'Pemain Uji','0800000000','Beginner','qris');
  end loop;
  if (select count(*) from public.bookings where event_id=ev and payment_provider='gopay_manual' and amount=123457)<>2 then raise exception 'Fixture invalid';end if;
  perform set_config('newton.notice.event',ev::text,true);
  perform set_config('request.jwt.claim.sub',a::text,true);
end $fixture$;
set local role authenticated;
do $check$
declare r jsonb; t timestamptz:=current_setting('newton.notice.time')::timestamptz;
begin
  r:=public.admin_suggest_gopay_matches(123457,t,null);
  if r->>'state'<>'ambiguous' or (r->>'candidateCount')::int<>2 or r->>'requiresMerchantReview'<>'true' then raise exception 'Ambiguity failed: %',r; end if;
  r:=public.admin_suggest_gopay_matches(123458,t,null);
  if r->>'state'<>'unmatched' then raise exception 'Mismatch accepted'; end if;
  begin
    perform public.admin_suggest_gopay_matches(0,t,null);
    raise exception 'Invalid amount accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.admin_suggest_gopay_matches(123457,t+interval '1 day',null);
    raise exception 'Future timestamp accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.admin_suggest_gopay_matches(123457,t,'invalid ref?');
    raise exception 'Invalid ref accepted';
  exception when invalid_parameter_value then null; end;
  perform set_config('request.jwt.claim.sub',current_setting('newton.notice.player'),true);
  begin
    perform public.admin_suggest_gopay_matches(123457,t,null);
    raise exception 'Player allowed';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',current_setting('newton.notice.admin'),true);
end $check$;
reset role;
do $verify$
declare ev uuid:=current_setting('newton.notice.event')::uuid;
begin
  if has_function_privilege('anon','public.admin_suggest_gopay_matches(integer,timestamptz,text)','execute') then raise exception 'Anon grant'; end if;
  if (select count(*) from public.bookings where event_id=ev and status='awaiting_payment' and paid_at is null)<>2 then raise exception 'Unexpected payment mutation'; end if;
  if exists(select 1 from public.newton_gopay_receipts r join public.bookings b on b.id=r.booking_id where b.event_id=ev) then raise exception 'Unexpected ledger mutation'; end if;
  -- Remove one candidate from the notice window by changing only a synthetic amount.
  update public.bookings set amount=123459 where event_id=ev and user_id=current_setting('newton.notice.player')::uuid;
end $verify$;
set local role authenticated;
do $single$
declare r jsonb;
begin
  r:=public.admin_suggest_gopay_matches(123457,current_setting('newton.notice.time')::timestamptz,null);
  if r->>'state'<>'candidate_requires_review' or (r->>'candidateCount')::int<>1 or r->>'requiresMerchantReview'<>'true' then raise exception 'Single candidate not review-only';end if;
end $single$;
reset role;
do $duplicate_fixture$
declare ref text:='TEST-NOTICE-'||upper(gen_random_uuid()::text);
begin
  insert into public.newton_gopay_receipts(booking_id,transaction_id,gross_idr,merchant_time,reviewed_by)
  select id,ref,amount,now(),current_setting('newton.notice.admin')::uuid
    from public.bookings where event_id=current_setting('newton.notice.event')::uuid
    and user_id=current_setting('newton.notice.player')::uuid;
  perform set_config('newton.notice.reference',ref,true);
end $duplicate_fixture$;
set local role authenticated;
do $duplicate$
declare r jsonb;
begin
  r:=public.admin_suggest_gopay_matches(123459,current_setting('newton.notice.time')::timestamptz,' '||lower(current_setting('newton.notice.reference'))||' ');
  if r->>'state'<>'reference_already_recorded' or (r->>'candidateCount')::int<>0 then raise exception 'Existing ref accepted';end if;
end $duplicate$;
reset role;
select 'PASS: ambiguity, no match, invalid input, member denial, anon ACL, no payment mutation, single review-only, duplicate reference' result;
rollback;
