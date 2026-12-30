begin;
do $setup$
declare a uuid; p uuid;
begin
 select user_id into a from public.user_roles where role='admin' limit 1;
 select id into p from auth.users where not public.has_role(id,'admin') limit 1;
 if a is null or p is null then raise exception 'Fixtures missing';end if;
 perform set_config('newton.bridge.admin',a::text,true);
 perform set_config('newton.bridge.player',p::text,true);
 perform set_config('request.jwt.claim.sub',a::text,true);
 if has_function_privilege('anon','public.record_gopay_bridge_hint(text,text,integer,timestamptz)','execute') or has_function_privilege('authenticated','public.record_gopay_bridge_hint(text,text,integer,timestamptz)','execute') or has_table_privilege('authenticated','newton_bridge.devices','select') then raise exception 'ACL failed';end if;
end $setup$;
set local role authenticated;
do $pair$
declare r jsonb;
begin
 r:=public.admin_create_bridge_device();
 perform set_config('newton.bridge.token',r->>'token',true);
 perform set_config('newton.bridge.device',r->>'id',true);
 if (public.admin_list_bridge_devices()::text) like '%'||(r->>'token')||'%' then raise exception 'Token leaked';end if;
end $pair$;
reset role;
set local role service_role;
do $ingest$
declare token text:=current_setting('newton.bridge.token'); t timestamptz:=now(); k text:=repeat('a',64);
begin
 if public.record_gopay_bridge_hint(repeat('0',64),k,1000,t)<>'unauthorized' then raise exception 'Unknown token accepted';end if;
 if public.record_gopay_bridge_hint(token,k,1000,t)<>'accepted' then raise exception 'Ingest failed';end if;
 if public.record_gopay_bridge_hint(token,k,1000,t)<>'duplicate' then raise exception 'Replay failed';end if;
 if public.record_gopay_bridge_hint(token,k,1001,t)<>'conflict' then raise exception 'Conflicting replay accepted';end if;
 if public.record_gopay_bridge_hint(token,repeat('b',64),0,t)<>'invalid' then raise exception 'Invalid amount accepted';end if;
 if public.record_gopay_bridge_hint(token,repeat('b',64),1000,t-interval '2 days')<>'invalid' then raise exception 'Old signal accepted';end if;
end $ingest$;
reset role;
set local role authenticated;
do $access$
begin
 if (select count(*) from public.newton_bridge_signals where device_id=current_setting('newton.bridge.device')::uuid)<>1 then raise exception 'Dedup failed';end if;
 perform set_config('request.jwt.claim.sub',current_setting('newton.bridge.player'),true);
 if exists(select 1 from public.newton_bridge_signals where device_id=current_setting('newton.bridge.device')::uuid) then raise exception 'Player read signal';end if;
 begin
 perform public.admin_create_bridge_device();raise exception 'Player paired';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',current_setting('newton.bridge.admin'),true);
 if not public.admin_revoke_bridge_device(current_setting('newton.bridge.device')::uuid) then raise exception 'Revoke failed';end if;
end $access$;
reset role;
set local role service_role;
do $revoked$
begin
 if public.record_gopay_bridge_hint(current_setting('newton.bridge.token'),repeat('c',64),1000,now())<>'unauthorized' then raise exception 'Revoked token accepted';end if;
end $revoked$;
reset role;
select 'PASS: pairing, role ACL, minimal hint, replay, conflict, invalid, stale, restricted read, revoke' result;
rollback;
