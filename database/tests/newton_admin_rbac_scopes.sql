begin;
select set_config('rbac.owner',(select user_id::text from newton_admin_access.owner_account),true);
with p as (select u.id,row_number() over(order by u.id) n from auth.users u where u.email_confirmed_at is not null and exists(select 1 from public.user_roles r where r.user_id=u.id and r.role='user') and not exists(select 1 from public.user_roles a where a.user_id=u.id and a.role='admin'))
select set_config('rbac.p'||n,id::text,true) from p;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('rbac.owner'),true);
do $$begin
 if public.admin_access_level()<>'superadmin' then raise exception 'Owner failed';end if;
 perform public.admin_set_scoped_role(current_setting('rbac.p1')::uuid,'finance','RBAC rollback test');
 perform public.admin_set_scoped_role(current_setting('rbac.p2')::uuid,'mabar','RBAC rollback test');
 perform public.admin_set_scoped_role(current_setting('rbac.p3')::uuid,'membership','RBAC rollback test');
 if (public.admin_list_role_accounts()->>'count')::int<4 then raise exception 'Staff list failed';end if;
 begin perform public.admin_set_role_account(current_setting('rbac.p1')::uuid,true,'RBAC overlap test');raise exception 'UNEXPECTED';exception when others then if sqlerrm='UNEXPECTED' then raise;end if;end;
end$$;
select set_config('request.jwt.claim.sub',current_setting('rbac.p1'),true);
do $$begin
 if public.admin_access_level()<>'finance' or public.has_role(auth.uid(),'admin') then raise exception 'finance scope failed';end if;
 perform public.admin_scoped_finance_summary(current_date-1,current_date);
 perform public.admin_list_bridge_devices();
 perform public.admin_suggest_gopay_matches(1000,now(),null);
 begin perform public.admin_create_bridge_device();raise exception 'UNEXPECTED';exception when others then if sqlerrm='UNEXPECTED' then raise;end if;end;
 begin perform public.admin_review_booking(gen_random_uuid(),'approve_cancel',null,null);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like '%Akses Admin%' then raise;end if;end;
 begin perform public.admin_scoped_member_list('',0);raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
 begin perform public.admin_set_scoped_role(current_setting('rbac.p2')::uuid,'finance','RBAC denial test');raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub',current_setting('rbac.p2'),true);
do $$declare event_id uuid; payload jsonb;begin
 if public.admin_access_level()<>'mabar' or public.has_role(auth.uid(),'admin') then raise exception 'mabar scope failed';end if;
 if exists(select 1 from public.bookings where user_id is distinct from auth.uid()) then raise exception 'Mabar sees payment bookings';end if;
 payload:=jsonb_build_object('title','RBAC staging rollback','event_type','Fun Mabar','starts_at',now()+interval '2 days','time_slots','19:00-21:00','courts',jsonb_build_array('1'),'venue','Test','address','Test','maps_url','','price',10000,'quota_max',12);
 event_id:=public.admin_scoped_mabar_schedule(null,payload);
 perform public.admin_scoped_mabar_schedule(event_id,payload||jsonb_build_object('title','RBAC updated staging rollback'));
 perform public.admin_scoped_mabar_roster(event_id);
 begin perform public.admin_scoped_finance_summary(current_date,current_date);raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
 begin perform public.admin_scoped_member_list('',0);raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
 begin perform public.admin_scoped_mabar_attendance(gen_random_uuid(),true);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like '%Booking bukan%' then raise;end if;end;
 begin perform public.admin_scoped_mabar_match_plan(event_id,'[]'::jsonb,'Test');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like '%Susunan pertandingan%' then raise;end if;end;
end$$;
select set_config('request.jwt.claim.sub',current_setting('rbac.p3'),true);
do $$begin
 if public.admin_access_level()<>'membership' or public.has_role(auth.uid(),'admin') then raise exception 'membership scope failed';end if;
 if exists(select 1 from public.bookings where user_id is distinct from auth.uid()) then raise exception 'Membership sees payment bookings';end if;
 perform public.admin_scoped_member_list('',0);
 perform public.admin_scoped_member_update(current_setting('rbac.p4')::uuid,'RBAC rollback test','081234567890','Intermediate');
 begin perform public.admin_scoped_member_update(current_setting('rbac.p1')::uuid,'RBAC forbidden test','081234567890','Intermediate');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like '%Akun bukan profil%' then raise;end if;end;
 begin perform public.admin_scoped_mabar_roster(gen_random_uuid());raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub',current_setting('rbac.owner'),true);
select public.admin_set_scoped_role(current_setting('rbac.p1')::uuid,'player','RBAC revoke test');
select set_config('request.jwt.claim.sub',current_setting('rbac.p1'),true);
do $$begin if public.admin_access_level()<>'player' then raise exception 'Revoke failed';end if;begin perform public.admin_scoped_finance_summary(current_date,current_date);raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;end$$;
reset role;
rollback;
select 'RBAC checks passed (rolled back)' as result;
