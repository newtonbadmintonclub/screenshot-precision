begin;
select set_config('uat.owner',(select user_id::text from newton_admin_access.owner_account),true);
with p as (select u.id,row_number() over(order by u.id) n from auth.users u where u.email_confirmed_at is not null and exists(select 1 from public.user_roles r where r.user_id=u.id and r.role='user') and not exists(select 1 from public.user_roles r where r.user_id=u.id and r.role='admin'))
select set_config('uat.p'||n,id::text,true) from p;
with e as (insert into public.events(title,starts_at,time_slots,price,quota_max) values('[ADM03C5] role regression',now()+interval '2 days','19-21',1000,4) returning id) select set_config('uat.event',id::text,true) from e;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('uat.owner'),true);
do $$begin
 if public.admin_access_level()<>'superadmin' then raise exception 'owner';end if;
 perform public.admin_set_role_account(current_setting('uat.p1')::uuid,true,'UAT temporary admin');
 perform public.admin_set_scoped_role(current_setting('uat.p2')::uuid,'finance','UAT temporary finance');
 perform public.admin_set_scoped_role(current_setting('uat.p3')::uuid,'mabar','UAT temporary mabar');
 perform public.admin_set_scoped_role(current_setting('uat.p4')::uuid,'membership','UAT temporary membership');
end$$;
do $$declare e uuid:=current_setting('uat.event')::uuid; n int; roles text[]:=array['admin','finance','mabar','membership'];begin
 for n in 1..4 loop
   perform set_config('request.jwt.claim.sub',current_setting('uat.p'||n),true);
   if public.admin_access_level()<>roles[n] then raise exception 'Role mismatch %',roles[n];end if;
   begin update public.events set status='cancelled' where id=e;raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
   begin delete from public.events where id=e;raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
   begin perform public.confirm_qris_payment('fake','fake',1000);raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
   if n=1 then
     perform public.cancel_event(e,'UAT test cancellation');
     perform public.manage_event_lifecycle(e,'archive',null);
     begin update public.events set title='invalid edit' where id=e;raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Jadwal tidak aktif%' then raise;end if;end;
     begin perform public.admin_set_role_account(current_setting('uat.p4')::uuid,true,'UAT privilege escalation');raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
   else
     begin perform public.cancel_event(e,'UAT forbidden');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Akses Admin%' then raise;end if;end;
     begin perform public.manage_event_lifecycle(e,'restore',null);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Akses Admin%' then raise;end if;end;
   end if;
 end loop;
 perform set_config('request.jwt.claim.sub',current_setting('uat.owner'),true);
 perform public.admin_set_scoped_role(current_setting('uat.p4')::uuid,'player','UAT revoke membership');
 perform set_config('request.jwt.claim.sub',current_setting('uat.p4'),true);
 if public.admin_access_level()<>'player' then raise exception 'Player role mismatch';end if;
 begin perform public.cancel_event(e,'UAT forbidden');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Akses Admin%' then raise;end if;end;
 begin perform public.manage_event_lifecycle(e,'restore',null);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'Akses Admin%' then raise;end if;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.cancel_event(current_setting('uat.event')::uuid,'UAT anon');raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
 begin perform public.confirm_qris_payment('fake','fake',1000);raise exception 'UNEXPECTED';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role service_role;
do $$begin
 begin perform public.confirm_qris_payment('uat-invalid-qr','uat-invalid-ref',1000);raise exception 'UNEXPECTED';exception when others then if sqlerrm not like 'booking not found%' then raise;end if;end;
end$$;
reset role;
rollback;
select 'PASS: SuperAdmin, Admin, Finance, Mabar, Membership, Pemain, anon and invalid legacy callback (rolled back)' as result;