-- Staging only. Roll back fixture and generated notices.
begin;
select set_config('uat.owner',(select user_id::text from newton_admin_access.owner_account),true);
do $$
declare e uuid; a uuid; b uuid; players uuid[];
begin
 if public.get_newton_qris_mode()<>'simulation' then raise exception 'Staging only';end if;
 players:=array(select u.id from auth.users u where u.email_confirmed_at is not null and not public.has_role(u.id,'admin'::public.app_role) and not exists(select 1 from nbc_mobile.devices d where d.player=u.id) order by u.id limit 2);
 if cardinality(players)<>2 then raise exception 'Need two staging users';end if;
 insert into public.events(title,starts_at,time_slots,price,quota_max) values('[ADM03C6] quota read-only',now()+interval '2 days','19-21',1000,1) returning id into e;
 perform set_config('request.jwt.claim.sub',players[1]::text,true);
 select id into a from public.book_event(e,'Pemain Uji','0800000000','Beginner','qris');
 perform set_config('request.jwt.claim.sub',players[2]::text,true);
 select id into b from public.book_event(e,'Pemain Uji','0800000000','Beginner','qris');
 update public.bookings set payment_expires_at=now()-interval '1 minute' where id=a;
 perform set_config('uat.event',e::text,true);perform set_config('uat.a',a::text,true);perform set_config('uat.b',b::text,true);
end$$;
set local role anon;
do $$declare q record;begin
 select * into q from public.event_quota() where event_id=current_setting('uat.event')::uuid;
 if q.filled<>0 or q.waitlist<>1 then raise exception 'Incorrect quota %',q;end if;
 perform id,title,status,deleted_at from public.events where id=current_setting('uat.event')::uuid;
 begin perform cancellation_reason from public.events limit 1;raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
 begin perform cancelled_by from public.events limit 1;raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
 begin perform public.process_waitlist_expirations();raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if not exists(select 1 from public.bookings where id=current_setting('uat.a')::uuid and status='awaiting_payment') or not exists(select 1 from public.bookings where id=current_setting('uat.b')::uuid and status='waiting_list' and waitlist_offer_expires_at is null) then raise exception 'Public quota read mutated bookings';end if;
 perform public.process_waitlist_expirations();
 if not exists(select 1 from public.bookings where id=current_setting('uat.a')::uuid and status='cancelled') or not exists(select 1 from public.bookings where id=current_setting('uat.b')::uuid and status='waiting_list' and waitlist_offer_expires_at>now()) then raise exception 'Internal expiry did not release slot';end if;
 perform set_config('request.jwt.claim.sub',current_setting('uat.owner'),true);
 perform public.cancel_event(current_setting('uat.event')::uuid,'UAT internal reason');
end$$;
set local role authenticated;
do $$begin
 if exists(select 1 from public.event_quota() where event_id=current_setting('uat.event')::uuid) then raise exception 'Cancelled event included';end if;
 begin perform deleted_by from public.events limit 1;raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.event_lifecycle_logs where event_id=current_setting('uat.event')::uuid and reason='UAT internal reason') then raise exception 'Admin audit unavailable';end if;
end$$;
reset role;
rollback;
select 'PASS: public quota read-only, expiry, hidden lifecycle fields, admin audit, cancelled event excluded' as result;