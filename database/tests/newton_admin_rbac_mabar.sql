begin;
select set_config('rbac.owner',(select user_id::text from newton_admin_access.owner_account),true);
select set_config('rbac.mabar',(select id::text from auth.users u where email_confirmed_at is not null and exists(select 1 from public.user_roles where user_id=u.id and role='user') and not exists(select 1 from public.user_roles where user_id=u.id and role='admin') limit 1),true);
select set_config('request.jwt.claim.sub',current_setting('rbac.owner'),true);
set local role authenticated;
select public.admin_set_scoped_role(current_setting('rbac.mabar')::uuid,'mabar','RBAC positive test');
select set_config('request.jwt.claim.sub',current_setting('rbac.mabar'),true);
select set_config('rbac.event',public.admin_scoped_mabar_schedule(null,jsonb_build_object('title','RBAC match rollback','event_type','Fun Mabar','starts_at',now()+interval '1 day','time_slots','19-21','courts',jsonb_build_array('Lapangan 1'),'venue','Test','address','Test','maps_url','','price',1000,'quota_max',12))::text,true);
reset role;
insert into public.bookings(event_id,user_id,player_name,whatsapp,level,status,payment_method,amount,paid_at) select current_setting('rbac.event')::uuid,id,'Pemain Uji','081234567890','Beginner','confirmed','qris',1000,now() from auth.users where id<>current_setting('rbac.mabar')::uuid limit 4;
set local role authenticated;
do $$declare ids uuid[]; b uuid; test_plan uuid; payload jsonb;begin
 select array_agg((x->>'id')::uuid) into ids from jsonb_array_elements(public.admin_scoped_mabar_roster(current_setting('rbac.event')::uuid)) x;
 if cardinality(ids)<>4 then raise exception 'Need four players';end if;
 foreach b in array ids loop
 if public.admin_scoped_mabar_attendance(b,true)<>'changed' then raise exception 'Check-in failure';end if;
 end loop;
 if public.admin_scoped_mabar_attendance(ids[1],true)<>'unchanged' then raise exception 'Check-in idempotence failure';end if;
 payload:=jsonb_build_array(jsonb_build_object('court','Lapangan 1','team_a',jsonb_build_array(ids[1],ids[2]),'team_b',jsonb_build_array(ids[3],ids[4])));
 test_plan:=public.admin_scoped_mabar_match_plan(current_setting('rbac.event')::uuid,payload,'Uji match');
 if (select count(*) from public.event_match_players p join public.event_matches m on m.id=p.match_id where m.plan_id=test_plan)<>4 then raise exception 'Match save failure';end if;
 begin perform public.admin_scoped_mabar_attendance(ids[1],false);raise exception 'UNEXPECTED';exception when others then if sqlerrm='UNEXPECTED' then raise;end if;end;
end$$;
reset role;rollback;
select 'Mabar check-in and matchmaking passed (rolled back)' as result;
