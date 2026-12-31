begin;
-- Synthetic/rollback only: choose an existing verified staging player, never persist access changes.
select set_config('newton.test.owner',(select user_id::text from newton_admin_access.owner_account),true);
select set_config('newton.test.player',(select u.id::text from auth.users u join public.user_roles r on r.user_id=u.id and r.role='user' where u.email_confirmed_at is not null and not exists(select 1 from public.user_roles a where a.user_id=u.id and a.role='admin') limit 1),true);
select set_config('newton.test.email',(select email from auth.users where id=nullif(current_setting('newton.test.player'),'')::uuid),true);
select set_config('request.jwt.claim.sub',current_setting('newton.test.owner'),true);
set local role authenticated;
do $$
declare owner_id uuid:=current_setting('newton.test.owner')::uuid; target_id uuid:=nullif(current_setting('newton.test.player'),'')::uuid; result text; audit_count int; data jsonb;
begin
  if target_id is null then raise exception 'Verified staging player required';end if;
  if public.admin_access_level()<>'superadmin' then raise exception 'Owner access failed';end if;
  data:=public.admin_lookup_role_account(current_setting('newton.test.email'));
  if data->>'id' is distinct from target_id::text or data->>'role' is distinct from 'player' or (data->>'confirmed')::boolean is not true then raise exception 'Exact verified player lookup failed';end if;
  data:=public.admin_list_role_accounts(0);
  if not exists(select 1 from jsonb_array_elements(data->'items') x where x->>'id'=owner_id::text and x->>'role'='superadmin') then raise exception 'Owner list failed';end if;
  if has_table_privilege('authenticated','public.user_roles','INSERT') or has_table_privilege('authenticated','public.user_roles','DELETE')
    or has_table_privilege('authenticated','public.user_roles','TRUNCATE') or has_table_privilege('authenticated','newton_admin_access.role_audit','SELECT')
    or has_function_privilege('anon','public.admin_set_role_account(uuid,boolean,text)','EXECUTE')
    or has_function_privilege('anon','public.admin_list_role_accounts(integer)','EXECUTE') then raise exception 'Unsafe privileges';end if;
  begin perform public.admin_set_role_account(owner_id,false,'test owner protection');raise exception 'Owner can be demoted';exception when insufficient_privilege then null;end;
  audit_count:=jsonb_array_length(public.admin_list_role_audit());
  result:=public.admin_set_role_account(target_id,true,'staging test rollback');
  if result<>'changed' then raise exception 'Grant failed';end if;
  result:=public.admin_set_role_account(target_id,true,'staging test repeat');
  if result<>'unchanged' then raise exception 'Idempotency failed';end if;
  if jsonb_array_length(public.admin_list_role_audit())<>audit_count+1 then raise exception 'Audit mismatch';end if;
  perform set_config('request.jwt.claim.sub',target_id::text,true);
  if public.admin_access_level()<>'admin' then raise exception 'New admin failed';end if;
  begin perform public.admin_list_role_accounts(0);raise exception 'Admin could list roles';exception when insufficient_privilege then null;end;
  begin perform public.admin_lookup_role_account('newtonbadmintonclub@gmail.com');raise exception 'Admin could search';exception when insufficient_privilege then null;end;
  begin perform public.admin_list_role_audit();raise exception 'Admin could see role audit';exception when insufficient_privilege then null;end;
  begin perform public.admin_set_role_account(target_id,false,'test admin blocked');raise exception 'Admin could change roles';exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  result:=public.admin_set_role_account(target_id,false,'staging test revoke');
  if result<>'changed' then raise exception 'Revoke failed';end if;
  perform set_config('request.jwt.claim.sub',target_id::text,true);
  if public.admin_access_level()<>'player' then raise exception 'Revocation failed';end if;
  begin perform public.admin_list_role_accounts(0);raise exception 'Player could list roles';exception when insufficient_privilege then null;end;
  begin perform public.admin_set_role_account(target_id,true,'test player blocked');raise exception 'Player escalated';exception when insufficient_privilege then null;end;
end $$;
select 'PASS: owner, admin and player boundaries; grant/revoke, audit, owner protection and idempotency' as result;
rollback;