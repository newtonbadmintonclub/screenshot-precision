-- DRAFT ONLY. Production blocked on lifecycle migration and approval.
-- Never execute before production preflight and staged rehearsal.
begin;
set local statement_timeout = '60s';
set local lock_timeout='5s';
do $$
begin
 if to_regnamespace('newton_admin_access') is not null then raise exception 'RBAC schema already exists; re-audit';end if;
 if (select count(*) from information_schema.columns where table_schema='public' and table_name='events' and column_name in ('status','updated_at','deleted_at','deleted_by','cancelled_at','cancelled_by','cancellation_reason','archived_at','archived_by','completed_at','previous_status'))<>11 then raise exception 'STOP: lifecycle columns missing';end if;
 if not exists(select 1 from pg_constraint where conrelid='public.bookings'::regclass and confrelid='public.events'::regclass and contype='f' and confdeltype='r') then raise exception 'STOP: booking foreign key is not RESTRICT';end if;
 if (select count(distinct t.tgname) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('events','bookings') and not t.tgisinternal and t.tgenabled<>'D' and t.tgname in ('bookings_event_lifecycle_guard','events_prevent_hard_delete','events_touch_updated_at'))<>3 then raise exception 'STOP: lifecycle triggers missing';end if;
 if (select count(distinct proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname in ('cancel_event','manage_event_lifecycle'))<>2 then raise exception 'STOP: lifecycle RPCs missing';end if;
 if exists(select 1 from (values ('admin_list_bridge_devices','23145ed4d8e0b9222ee78e9f3b01b958'),
('admin_record_gopay_exception','3db13b8d8e89aff8f4e438b780f4a174'),
('admin_reject_gopay','f631b35b8783f0490e30416bb13b0b7c'),
('admin_review_booking','c5d44be49d4886214936f94a0147269d'),
('admin_suggest_gopay_matches','e750e63e5533730623525a67de5551fa'),
('admin_update_gopay_exception','6f7c3af57db3464807c326ee6f60159a'),
('admin_update_refund_status','0ad9a747f8c9970671ab173762bf8934'),
('admin_verify_gopay','bf42c07aafeac9e33b86952810b7d693')) expected(name,digest)
 where (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=expected.name and md5(pg_get_functiondef(p.oid))=expected.digest)<>1) then raise exception 'STOP: finance RPC drift, re-audit before application';end if;
end $$;
-- ADM-03: incremental owner/admin control. Run only in the approved environment.
-- Preserve legacy admin/user roles; scoped operational roles are not enabled.

create schema newton_admin_access;
revoke all on schema newton_admin_access from public, anon, authenticated;
grant usage on schema newton_admin_access to authenticated;

create table newton_admin_access.owner_account(
  singleton boolean primary key default true check(singleton),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create table newton_admin_access.role_audit(
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  subject_id uuid not null,
  previous_role text not null check(previous_role in ('admin','player')),
  new_role text not null check(new_role in ('admin','player') and new_role<>previous_role),
  reason text not null check(char_length(reason) between 5 and 300),
  created_at timestamptz not null default clock_timestamp()
);
alter table newton_admin_access.owner_account enable row level security;
alter table newton_admin_access.role_audit enable row level security;
revoke all on all tables in schema newton_admin_access from public, anon, authenticated;
-- Bootstrap only a unique, verified, existing club administrator. No UUID from client.
do $$
declare candidate uuid; matches int;
begin
  select count(*) into matches from auth.users u join public.user_roles r on r.user_id=u.id and r.role='admin'
  where lower(u.email)='newtonbadmintonclub@gmail.com' and u.email_confirmed_at is not null;
  if matches<>1 then raise exception 'Bootstrap dibatalkan: akun pemilik terverifikasi harus tepat satu'; end if;
  select u.id into candidate from auth.users u join public.user_roles r on r.user_id=u.id and r.role='admin'
  where lower(u.email)='newtonbadmintonclub@gmail.com' and u.email_confirmed_at is not null;
  insert into newton_admin_access.owner_account(user_id) values(candidate);
end $$;

-- Existing clients can still read their own roles; no direct client writes or truncate.
revoke all on public.user_roles from public, anon, authenticated;
grant select on public.user_roles to authenticated;

create function newton_admin_access.current_level() returns text
language sql stable security definer set search_path='' as $$
  select case
    when auth.uid() is null then 'player'
    when exists(select 1 from newton_admin_access.owner_account o join auth.users u on u.id=o.user_id
      join public.user_roles r on r.user_id=o.user_id and r.role='admin'
      where o.user_id=auth.uid() and u.email_confirmed_at is not null) then 'superadmin'
    when exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin') then 'admin'
    else 'player' end
$$;

create function newton_admin_access.require_owner() returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
  if newton_admin_access.current_level()<>'superadmin' then raise exception 'Akses SuperAdmin diperlukan' using errcode='42501'; end if;
  return auth.uid();
end $$;

create function newton_admin_access.list_accounts(_offset integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform newton_admin_access.require_owner();
  if _offset is null or _offset<0 or _offset>1000000 then raise exception 'Halaman tidak valid'; end if;
  select jsonb_build_object('count',(select count(*) from public.user_roles where role='admin'),'items',coalesce(jsonb_agg(to_jsonb(x) order by x.role desc,x.email,x.id),'[]'::jsonb))
  into result from (
    select u.id,u.email,u.email_confirmed_at is not null as confirmed,
      case when exists(select 1 from newton_admin_access.owner_account o where o.user_id=u.id) then 'superadmin' else 'admin' end as role
    from auth.users u join public.user_roles r on r.user_id=u.id and r.role='admin'
    order by role desc,u.email,u.id offset _offset limit 30
  ) x;
  return result;
end $$;

create function newton_admin_access.lookup_account(_email text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; matches int;
begin
  perform newton_admin_access.require_owner();
  if _email is null or char_length(btrim(_email)) not between 3 and 254 or position('@' in _email)=0 then raise exception 'Email tidak valid';end if;
  select count(*) into matches from auth.users u where lower(u.email)=lower(btrim(_email));
  if matches<>1 then return null;end if;
  select jsonb_build_object('id',u.id,'email',u.email,'confirmed',u.email_confirmed_at is not null,
    'role',case when exists(select 1 from newton_admin_access.owner_account o where o.user_id=u.id) then 'superadmin'
      when exists(select 1 from public.user_roles r where r.user_id=u.id and r.role='admin') then 'admin' else 'player' end)
  into result from auth.users u where lower(u.email)=lower(btrim(_email));
  return result;
end $$;

create function newton_admin_access.set_account(_user_id uuid,_grant_admin boolean,_reason text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; owner_id uuid; target_verified boolean; was_admin boolean; note text:=btrim(coalesce(_reason,''));
begin
  actor:=newton_admin_access.require_owner();
  select user_id into owner_id from newton_admin_access.owner_account where singleton for update;
  if actor is distinct from owner_id or _user_id is null or _user_id=owner_id or _grant_admin is null then
    raise exception 'Akun pemilik tidak dapat diubah melalui panel' using errcode='42501';
  end if;
  if char_length(note) not between 5 and 300 then raise exception 'Catatan perubahan wajib 5–300 karakter';end if;
  select email_confirmed_at is not null into target_verified from auth.users where id=_user_id for update;
  if not found then raise exception 'Akun tidak ditemukan';end if;
  if _grant_admin and (target_verified is not true or not exists(select 1 from public.user_roles where user_id=_user_id and role='user')) then
    raise exception 'Hanya akun Pemain terdaftar dengan email terverifikasi dapat diberikan akses Admin';
  end if;
  select exists(select 1 from public.user_roles where user_id=_user_id and role='admin') into was_admin;
  if was_admin=_grant_admin then return 'unchanged';end if;
  if _grant_admin then
    insert into public.user_roles(user_id,role) values(_user_id,'admin');
  else
    delete from public.user_roles where user_id=_user_id and role='admin';
  end if;
  insert into newton_admin_access.role_audit(actor_id,subject_id,previous_role,new_role,reason)
  values(actor,_user_id,case when was_admin then 'admin' else 'player' end,case when _grant_admin then 'admin' else 'player' end,note);
  return 'changed';
end $$;

create function newton_admin_access.list_audit() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform newton_admin_access.require_owner();
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc),'[]'::jsonb) into result
    from (select a.id,a.subject_id,u.email as subject_email,a.previous_role,a.new_role,a.reason,a.created_at
      from newton_admin_access.role_audit a left join auth.users u on u.id=a.subject_id
      order by a.created_at desc,a.id desc limit 30) x;
  return result;
end $$;

-- Public functions are invoker wrappers. Privileged code resides outside exposed public schema.
create function public.admin_access_level() returns text language sql stable security invoker set search_path='' as $$
 select newton_admin_access.current_level()
$$;
create function public.admin_list_role_accounts(_offset integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$
 select newton_admin_access.list_accounts(_offset)
$$;
create function public.admin_lookup_role_account(_email text) returns jsonb language sql stable security invoker set search_path='' as $$
 select newton_admin_access.lookup_account(_email)
$$;
create function public.admin_set_role_account(_user_id uuid,_grant_admin boolean,_reason text) returns text language sql security invoker set search_path='' as $$
 select newton_admin_access.set_account(_user_id,_grant_admin,_reason)
$$;
create function public.admin_list_role_audit() returns jsonb language sql stable security invoker set search_path='' as $$
 select newton_admin_access.list_audit()
$$;
revoke all on all functions in schema newton_admin_access from public,anon,authenticated;
grant execute on function newton_admin_access.current_level(), newton_admin_access.list_accounts(integer),
  newton_admin_access.lookup_account(text), newton_admin_access.set_account(uuid,boolean,text), newton_admin_access.list_audit() to authenticated;
revoke all on function public.admin_access_level(),public.admin_list_role_accounts(integer),public.admin_lookup_role_account(text),
  public.admin_set_role_account(uuid,boolean,text),public.admin_list_role_audit() from public,anon,authenticated;
grant execute on function public.admin_access_level(),public.admin_list_role_accounts(integer),public.admin_lookup_role_account(text),
  public.admin_set_role_account(uuid,boolean,text),public.admin_list_role_audit() to authenticated;

-- ADM-03B, staging increment only. Depends on newton_admin_roles.sql.

create table newton_admin_access.scope_grants(
 user_id uuid primary key references auth.users(id) on delete cascade,
 scope text not null check(scope in ('finance','mabar','membership')),
 granted_by uuid not null, updated_at timestamptz not null default clock_timestamp()
);
create table newton_admin_access.scope_action_audit(
 id uuid primary key default gen_random_uuid(), actor_id uuid not null,
 action text not null,target_id uuid not null,created_at timestamptz not null default clock_timestamp()
);
alter table newton_admin_access.scope_grants enable row level security;
alter table newton_admin_access.scope_action_audit enable row level security;
revoke all on newton_admin_access.scope_grants,newton_admin_access.scope_action_audit from public,anon,authenticated;
alter table newton_admin_access.role_audit drop constraint role_audit_check,drop constraint role_audit_previous_role_check;
alter table newton_admin_access.role_audit add constraint role_audit_previous_role_check check(previous_role in ('admin','player','finance','mabar','membership')),
 add constraint role_audit_check check(new_role in ('admin','player','finance','mabar','membership') and new_role<>previous_role);
create or replace function newton_admin_access.current_level() returns text
language sql stable security definer set search_path='' as $$
select case when auth.uid() is null then 'player'
 when exists(select 1 from newton_admin_access.owner_account o join auth.users u on u.id=o.user_id join public.user_roles r on r.user_id=o.user_id and r.role='admin' where o.user_id=auth.uid() and u.email_confirmed_at is not null) then 'superadmin'
 when exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin') then 'admin'
 else coalesce((select g.scope from newton_admin_access.scope_grants g join auth.users u on u.id=g.user_id join public.user_roles r on r.user_id=g.user_id and r.role='user' where g.user_id=auth.uid() and u.email_confirmed_at is not null),'player') end
$$;
create function newton_admin_access.has_scope(_scope text) returns boolean
language sql stable security definer set search_path='' as $$
 select _scope in ('finance','mabar','membership') and newton_admin_access.current_level()=_scope
$$;
create function newton_admin_access.require_scope(_scope text) returns uuid
language plpgsql stable security definer set search_path='' as $$
begin if newton_admin_access.has_scope(_scope) is not true then raise exception 'Akses modul tidak diizinkan' using errcode='42501';end if;return auth.uid();end $$;

-- Enforce mutual exclusivity even for a legacy promotion via ADM-03A.
create function newton_admin_access.prevent_scope_admin_overlap() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.role='admin' then
  perform 1 from auth.users where id=new.user_id for update;
  if exists(select 1 from newton_admin_access.scope_grants where user_id=new.user_id) then raise exception 'Cabut role khusus sebelum memberikan Admin penuh';end if;
 end if;
 return new;
end $$;
create trigger prevent_scope_admin_overlap before insert or update of role,user_id on public.user_roles for each row execute function newton_admin_access.prevent_scope_admin_overlap();
create or replace function newton_admin_access.list_accounts(_offset integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform newton_admin_access.require_owner();
 if _offset is null or _offset<0 or _offset>1000000 then raise exception 'Halaman tidak valid';end if;
 with staff as (
 select u.id,u.email,u.email_confirmed_at is not null as confirmed,
 case when exists(select 1 from newton_admin_access.owner_account o where o.user_id=u.id) then 'superadmin'
 when exists(select 1 from public.user_roles r where r.user_id=u.id and r.role='admin') then 'admin' else g.scope end as role
 from auth.users u left join newton_admin_access.scope_grants g on g.user_id=u.id
 where g.user_id is not null or exists(select 1 from public.user_roles r where r.user_id=u.id and r.role='admin')
 )
 select jsonb_build_object('count',(select count(*) from staff),'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.role desc,x.email,x.id) from (select * from staff order by role desc,email,id offset _offset limit 30)x),'[]'::jsonb)) into result;
 return result;
end $$;
create or replace function newton_admin_access.lookup_account(_email text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; matches int;
begin
 perform newton_admin_access.require_owner();
 if _email is null or char_length(btrim(_email)) not between 3 and 254 or position('@' in _email)=0 then raise exception 'Email tidak valid';end if;
 select count(*) into matches from auth.users u where lower(u.email)=lower(btrim(_email));
 if matches<>1 then return null;end if;
 select jsonb_build_object('id',u.id,'email',u.email,'confirmed',u.email_confirmed_at is not null,'role',
 case when exists(select 1 from newton_admin_access.owner_account o where o.user_id=u.id) then 'superadmin'
 when exists(select 1 from public.user_roles r where r.user_id=u.id and r.role='admin') then 'admin'
 else coalesce((select scope from newton_admin_access.scope_grants where user_id=u.id),'player') end)
 into result from auth.users u where lower(u.email)=lower(btrim(_email));return result;
end $$;
create function newton_admin_access.set_scope(_user_id uuid,_scope text,_reason text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; owner_id uuid; verified boolean; previous text; note text:=btrim(coalesce(_reason,''));
begin
 actor:=newton_admin_access.require_owner();
 select user_id into owner_id from newton_admin_access.owner_account where singleton for update;
 if actor is distinct from owner_id or _user_id is null or _user_id=owner_id then raise exception 'Akun pemilik dilindungi' using errcode='42501';end if;
 if _scope is null or _scope not in ('finance','mabar','membership','player') or char_length(note) not between 5 and 300 then raise exception 'Role atau alasan tidak valid';end if;
 select email_confirmed_at is not null into verified from auth.users where id=_user_id for update;
 if not found then raise exception 'Akun tidak ditemukan';end if;
 if exists(select 1 from public.user_roles where user_id=_user_id and role='admin') then raise exception 'Cabut akses Admin penuh terlebih dahulu';end if;
 if _scope<>'player' and (verified is not true or not exists(select 1 from public.user_roles where user_id=_user_id and role='user')) then raise exception 'Akun Pemain terverifikasi diperlukan';end if;
 select coalesce((select scope from newton_admin_access.scope_grants where user_id=_user_id),'player') into previous;
 if previous=_scope then return 'unchanged';end if;
 if _scope='player' then delete from newton_admin_access.scope_grants where user_id=_user_id;
 else insert into newton_admin_access.scope_grants(user_id,scope,granted_by) values(_user_id,_scope,actor)
 on conflict(user_id) do update set scope=excluded.scope,granted_by=excluded.granted_by,updated_at=clock_timestamp();end if;
 insert into newton_admin_access.role_audit(actor_id,subject_id,previous_role,new_role,reason) values(actor,_user_id,previous,_scope,note);
 return 'changed';
end $$;
create function public.admin_set_scoped_role(_user_id uuid,_scope text,_reason text) returns text
language sql security invoker set search_path='' as $$select newton_admin_access.set_scope(_user_id,_scope,_reason)$$;

-- Finance reads only records needed for payment processing; legacy Admin rules unchanged.
create policy "Scoped Finance reads payment bookings" on public.bookings for select to authenticated
 using ((select newton_admin_access.has_scope('finance')) and status<>'waiting_list' and (payment_method in ('qris','transfer') or paid_at is not null));
create policy "Scoped Finance reads payment proofs" on storage.objects for select to authenticated
 using (bucket_id='booking-payment-proofs' and (select newton_admin_access.has_scope('finance')) and exists(select 1 from public.bookings b where b.payment_proof_path=name));
create policy "Scoped Finance reads payment action history" on public.booking_admin_actions for select to authenticated
 using ((select newton_admin_access.has_scope('finance')) and action in ('approve_transfer','reject_transfer','verify_qris','reject_qris'));
create policy "Scoped Finance reads refund requests" on public.refund_requests for select to authenticated using ((select newton_admin_access.has_scope('finance')));
create policy "Scoped Finance reads refund history" on public.refund_admin_actions for select to authenticated using ((select newton_admin_access.has_scope('finance')));
create policy "Scoped Finance reads GoPay receipts" on public.newton_gopay_receipts for select to authenticated using ((select newton_admin_access.has_scope('finance')));
create policy "Scoped Finance reads GoPay exceptions" on public.newton_gopay_exceptions for select to authenticated using ((select newton_admin_access.has_scope('finance')));
create policy "Scoped Finance reads GoPay exception actions" on public.newton_gopay_exception_actions for select to authenticated using ((select newton_admin_access.has_scope('finance')));
create policy "Scoped Finance reads recent Bridge hints" on public.newton_bridge_signals for select to authenticated using ((select newton_admin_access.has_scope('finance')) and received_at>=now()-interval '7 days');
-- Scoped Mabar can read only event match/attendance rows, never full bookings. Writes use constrained RPCs.
create policy "Scoped Mabar reads attendance" on public.event_attendance for select to authenticated using ((select newton_admin_access.has_scope('mabar')));
create policy "Scoped Mabar reads match plans" on public.event_match_plans for select to authenticated using ((select newton_admin_access.has_scope('mabar')));
create policy "Scoped Mabar reads matches" on public.event_matches for select to authenticated using ((select newton_admin_access.has_scope('mabar')));
create policy "Scoped Mabar reads match players" on public.event_match_players for select to authenticated using ((select newton_admin_access.has_scope('mabar')));

create function newton_admin_access.mabar_roster(_event_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform newton_admin_access.require_scope('mabar');
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at,x.id) from (
 select id,code,player_name,level,status,created_at,waitlist_position,waitlist_offer_expires_at
 from public.bookings where event_id=_event_id and status in ('confirmed','waiting_list') order by created_at,id limit 1000)x),'[]'::jsonb);
end $$;

create function newton_admin_access.mabar_schedule(_event_id uuid,_payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; existing public.events; result uuid; t text; typ text; starts timestamptz; slots text; venue_name text; addr text; maps text; ct text[]; quota int; cost int;
begin
 actor:=newton_admin_access.require_scope('mabar');
 if jsonb_typeof(_payload) is distinct from 'object' or (select array_agg(k order by k) from jsonb_object_keys(_payload) k) is distinct from array['address','courts','event_type','maps_url','price','quota_max','starts_at','time_slots','title','venue'] then raise exception 'Field jadwal tidak valid';end if;
 t:=btrim(_payload->>'title');typ:=_payload->>'event_type';starts:=(_payload->>'starts_at')::timestamptz;slots:=btrim(_payload->>'time_slots');venue_name:=btrim(_payload->>'venue');addr:=btrim(_payload->>'address');maps:=btrim(_payload->>'maps_url');quota:=(_payload->>'quota_max')::int;cost:=(_payload->>'price')::int;
 if jsonb_typeof(_payload->'courts') is distinct from 'array' then raise exception 'Lapangan tidak valid';end if;
 select array_agg(btrim(value)) into ct from jsonb_array_elements_text(_payload->'courts');
 if t is null or char_length(t) not between 3 and 150 or typ is null or typ not in ('Fun Mabar','Mini Tournament','Sparring','Latihan Rutin')
 or starts is null or starts<=now() or slots is null or char_length(slots) not between 1 and 100
 or venue_name is null or char_length(venue_name) not between 1 and 150 or addr is null or char_length(addr)>300 or maps is null or char_length(maps)>500 or (maps<>'' and maps not like 'https://%')
 or quota is null or quota not between 1 and 500 or cost is null or cost not between 0 and 10000000
 or ct is null or cardinality(ct) not between 1 and 20 or exists(select 1 from unnest(ct) x where x is null or char_length(x) not between 1 and 80)
 then raise exception 'Detail jadwal tidak valid';end if;
 if _event_id is null then
 insert into public.events(title,event_type,starts_at,time_slots,courts,venue,address,maps_url,price,quota_max,base_filled,is_featured,status)
 values(t,typ,starts,slots,ct,venue_name,addr,maps,cost,quota,0,false,'active') returning id into result;
 else
 select * into existing from public.events where id=_event_id for update;
 if not found or existing.status<>'active' or existing.starts_at<=now() or existing.base_filled<>0 or exists(select 1 from public.bookings where event_id=_event_id) then
 raise exception 'Jadwal sudah memiliki pendaftaran atau tidak aktif; hubungi Admin penuh';end if;
 update public.events set title=t,event_type=typ,starts_at=starts,time_slots=slots,courts=ct,venue=venue_name,address=addr,maps_url=maps,price=cost,quota_max=quota where id=_event_id returning id into result;
 end if;
 insert into newton_admin_access.scope_action_audit(actor_id,action,target_id) values(actor,'mabar_schedule',result);return result;
end $$;

create function newton_admin_access.mabar_attendance(_booking_id uuid,_present boolean) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; b public.bookings; event_status text; affected int;
begin
 actor:=newton_admin_access.require_scope('mabar');
 if _present is null then raise exception 'Kehadiran diperlukan';end if;
 select * into b from public.bookings where id=_booking_id for update;
 if not found or b.status<>'confirmed' or b.user_id=actor then raise exception 'Booking bukan Pemain terkonfirmasi atau merupakan booking sendiri';end if;
 select status into event_status from public.events where id=b.event_id for update;
 if event_status is distinct from 'active' then raise exception 'Jadwal tidak aktif';end if;
 if _present then
 insert into public.event_attendance(event_id,booking_id,status,checked_in_at,checked_in_by)
 values(b.event_id,b.id,'checked_in',clock_timestamp(),actor)
 on conflict(booking_id) do update set status='checked_in',checked_in_at=excluded.checked_in_at,checked_in_by=actor
 where event_attendance.status='no_show';
 else delete from public.event_attendance where booking_id=b.id and event_id=b.event_id and status='checked_in';end if;
 get diagnostics affected=row_count;
 if affected=0 then return 'unchanged';end if;
 insert into newton_admin_access.scope_action_audit(actor_id,action,target_id) values(actor,case when _present then 'mabar_checkin' else 'mabar_undo_checkin' end,b.id);return 'changed';
end $$;

create function newton_admin_access.mabar_match_plan(_event_id uuid,_matches jsonb,_title text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid; e public.events; plan_id uuid; match_id uuid; m jsonb; player_id uuid; team_name text; slot int; match_no int:=0; court_name text; seen uuid[]:=array[]::uuid[];
begin
 actor:=newton_admin_access.require_scope('mabar');
 select * into e from public.events where id=_event_id for update;
 if not found or e.status<>'active' then raise exception 'Jadwal tidak aktif';end if;
 if jsonb_typeof(_matches) is distinct from 'array' or jsonb_array_length(_matches) not between 1 and 125 or _title is null or char_length(btrim(_title)) not between 1 and 150 then raise exception 'Susunan pertandingan tidak valid';end if;
 insert into public.event_match_plans(event_id,title,created_by) values(_event_id,btrim(_title),actor) returning id into plan_id;
 for m in select value from jsonb_array_elements(_matches) loop
 match_no:=match_no+1;court_name:=btrim(m->>'court');
 if court_name is null or not(court_name=any(e.courts)) then raise exception 'Lapangan tidak terdaftar';end if;
 insert into public.event_matches(plan_id,event_id,match_no,court) values(plan_id,_event_id,match_no,court_name) returning id into match_id;
 foreach team_name in array array['A','B'] loop
  if jsonb_typeof(m->(case when team_name='A' then 'team_a' else 'team_b' end)) is distinct from 'array' or jsonb_array_length(m->(case when team_name='A' then 'team_a' else 'team_b' end))<>2 then raise exception 'Setiap regu wajib dua Pemain';end if;
  slot:=0;
  for player_id in select value::uuid from jsonb_array_elements_text(m->(case when team_name='A' then 'team_a' else 'team_b' end)) loop
   slot:=slot+1;
   if player_id is null or player_id=any(seen) or not exists(select 1 from public.bookings b join public.event_attendance a on a.booking_id=b.id and a.event_id=b.event_id where b.id=player_id and b.event_id=_event_id and b.status='confirmed' and a.status='checked_in') then raise exception 'Pemain duplikat atau belum hadir';end if;
   seen:=array_append(seen,player_id);
   insert into public.event_match_players(match_id,event_id,booking_id,team,position) values(match_id,_event_id,player_id,team_name,slot);
  end loop;
 end loop;
 end loop;
 insert into newton_admin_access.scope_action_audit(actor_id,action,target_id) values(actor,'mabar_match_plan',plan_id);return plan_id;
end $$;

create function newton_admin_access.member_list(_search text,_offset integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; term text:=lower(btrim(coalesce(_search,'')));
begin
 perform newton_admin_access.require_scope('membership');
 if _offset is null or _offset<0 or _offset>1000000 or char_length(term)>100 then raise exception 'Pencarian tidak valid';end if;
 with members as (select p.id,p.full_name,p.whatsapp,p.level,p.created_at,p.updated_at
 from public.profiles p join auth.users u on u.id=p.id and u.email_confirmed_at is not null
 where not exists(select 1 from public.user_roles r where r.user_id=p.id and r.role='admin')
 and not exists(select 1 from newton_admin_access.scope_grants g where g.user_id=p.id)
 and (term='' or position(term in lower(p.full_name))>0 or position(term in p.whatsapp)>0))
 select jsonb_build_object('count',(select count(*) from members),'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.full_name,x.id) from (select * from members order by full_name,id offset _offset limit 30)x),'[]'::jsonb)) into result;return result;
end $$;
create function newton_admin_access.member_update(_user_id uuid,_name text,_whatsapp text,_level text) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid; verified boolean; n text:=btrim(coalesce(_name,'')); w text:=btrim(coalesce(_whatsapp,''));
begin
 actor:=newton_admin_access.require_scope('membership');
 if char_length(n) not between 2 and 100 or w !~ '^\+?[0-9]{8,15}$' or _level is null or _level not in ('Beginner','Intermediate','Advance') then raise exception 'Nama, nomor WhatsApp, atau level tidak valid';end if;
 select email_confirmed_at is not null into verified from auth.users where id=_user_id for update;
 if not found or verified is not true or exists(select 1 from public.user_roles r where r.user_id=_user_id and r.role='admin') or exists(select 1 from newton_admin_access.scope_grants g where g.user_id=_user_id) then raise exception 'Akun bukan profil Pemain terverifikasi';end if;
 update public.profiles set full_name=n,whatsapp=w,level=_level,updated_at=clock_timestamp() where id=_user_id;
 if not found then raise exception 'Profil tidak ditemukan';end if;
 insert into newton_admin_access.scope_action_audit(actor_id,action,target_id) values(actor,'membership_update',_user_id);return 'changed';
end $$;

create function newton_admin_access.finance_summary(_from date,_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare start_at timestamptz; end_at timestamptz;
begin
 perform newton_admin_access.require_scope('finance');
 if _from is null or _to is null or _to<_from or _to-_from>366 then raise exception 'Periode tidak valid';end if;
 start_at:=_from::timestamp at time zone 'Asia/Jakarta';end_at:=(_to+1)::timestamp at time zone 'Asia/Jakarta';
 return jsonb_build_object(
 'paid_bookings',(select coalesce(sum(amount),0) from public.bookings where paid_at>=start_at and paid_at<end_at),
 'qris_receipts',(select coalesce(sum(gross_idr),0) from public.newton_gopay_receipts where merchant_time>=start_at and merchant_time<end_at),
 'exception_received',(select coalesce(sum(gross_idr),0) from public.newton_gopay_exceptions where merchant_time>=start_at and merchant_time<end_at),
 'booking_refunds',(select coalesce(sum(amount),0) from public.refund_requests where status='completed' and completed_at>=start_at and completed_at<end_at),
 'exception_refunds',(select coalesce(sum(gross_idr),0) from public.newton_gopay_exceptions where status='refunded' and refunded_at>=start_at and refunded_at<end_at));
end $$;

create function public.admin_scoped_mabar_roster(_event_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select newton_admin_access.mabar_roster(_event_id)$$;
create function public.admin_scoped_mabar_schedule(_event_id uuid,_payload jsonb) returns uuid language sql security invoker set search_path='' as $$select newton_admin_access.mabar_schedule(_event_id,_payload)$$;
create function public.admin_scoped_mabar_attendance(_booking_id uuid,_present boolean) returns text language sql security invoker set search_path='' as $$select newton_admin_access.mabar_attendance(_booking_id,_present)$$;
create function public.admin_scoped_mabar_match_plan(_event_id uuid,_matches jsonb,_title text) returns uuid language sql security invoker set search_path='' as $$select newton_admin_access.mabar_match_plan(_event_id,_matches,_title)$$;
create function public.admin_scoped_member_list(_search text,_offset integer) returns jsonb language sql stable security invoker set search_path='' as $$select newton_admin_access.member_list(_search,_offset)$$;
create function public.admin_scoped_member_update(_user_id uuid,_name text,_whatsapp text,_level text) returns text language sql security invoker set search_path='' as $$select newton_admin_access.member_update(_user_id,_name,_whatsapp,_level)$$;
create function public.admin_scoped_finance_summary(_from date,_to date) returns jsonb language sql stable security invoker set search_path='' as $$select newton_admin_access.finance_summary(_from,_to)$$;
revoke all on function newton_admin_access.has_scope(text),newton_admin_access.require_scope(text),newton_admin_access.prevent_scope_admin_overlap(),newton_admin_access.set_scope(uuid,text,text),newton_admin_access.mabar_roster(uuid),newton_admin_access.mabar_schedule(uuid,jsonb),newton_admin_access.mabar_attendance(uuid,boolean),newton_admin_access.mabar_match_plan(uuid,jsonb,text),newton_admin_access.member_list(text,integer),newton_admin_access.member_update(uuid,text,text,text),newton_admin_access.finance_summary(date,date) from public,anon,authenticated;
grant execute on function newton_admin_access.has_scope(text),newton_admin_access.set_scope(uuid,text,text),newton_admin_access.mabar_roster(uuid),newton_admin_access.mabar_schedule(uuid,jsonb),newton_admin_access.mabar_attendance(uuid,boolean),newton_admin_access.mabar_match_plan(uuid,jsonb,text),newton_admin_access.member_list(text,integer),newton_admin_access.member_update(uuid,text,text,text),newton_admin_access.finance_summary(date,date) to authenticated;
revoke all on function public.admin_set_scoped_role(uuid,text,text),public.admin_scoped_mabar_roster(uuid),public.admin_scoped_mabar_schedule(uuid,jsonb),public.admin_scoped_mabar_attendance(uuid,boolean),public.admin_scoped_mabar_match_plan(uuid,jsonb,text),public.admin_scoped_member_list(text,integer),public.admin_scoped_member_update(uuid,text,text,text),public.admin_scoped_finance_summary(date,date) from public,anon,authenticated;
grant execute on function public.admin_set_scoped_role(uuid,text,text),public.admin_scoped_mabar_roster(uuid),public.admin_scoped_mabar_schedule(uuid,jsonb),public.admin_scoped_mabar_attendance(uuid,boolean),public.admin_scoped_mabar_match_plan(uuid,jsonb,text),public.admin_scoped_member_list(text,integer),public.admin_scoped_member_update(uuid,text,text,text),public.admin_scoped_finance_summary(date,date) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_bridge_devices()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not (coalesce(public.has_role(auth.uid(),'admin'::public.app_role),false) or newton_admin_access.has_scope('finance')) then raise exception 'Akses Admin diperlukan' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc) from
 (select id,created_at,expires_at,revoked_at,last_seen_at from newton_bridge.devices order by created_at desc limit 30) d),'[]'::jsonb);
end $function$;
CREATE OR REPLACE FUNCTION public.admin_record_gopay_exception(_booking_id uuid, _transaction_id text, _gross_idr integer, _merchant_time timestamp with time zone, _matching_note text, _checked_success boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); b public.bookings; category text; ref text:=upper(btrim(_transaction_id)); note text:=btrim(coalesce(_matching_note,'')); item uuid;
begin
  if actor is null or (public.has_role(actor,'admin'::public.app_role) is true or newton_admin_access.has_scope('finance')) is not true then raise exception 'Akses Admin diperlukan'; end if;
  if _checked_success is not true or ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$'
     or _gross_idr is null or _gross_idr<=0 or _merchant_time is null or _merchant_time>clock_timestamp()
     or length(note) not between 5 and 500 then raise exception 'Rincian transaksi dan bukti pencocokan wajib diisi'; end if;
  select * into b from public.bookings where id=_booking_id for update;
  if not found or b.user_id is null or b.user_id=actor or b.payment_provider is distinct from 'gopay_manual'
    or b.xendit_qr_id is not null or b.qr_string is not null then raise exception 'Booking bukan QRIS manual yang valid'; end if;
  if _merchant_time+interval '1 minute'<=b.created_at then raise exception 'Waktu transaksi mendahului booking'; end if;
  if b.paid_at is not null and exists(select 1 from public.newton_gopay_receipts r where r.booking_id=b.id) then category:='duplicate';
  elsif b.paid_at is null and (b.status='cancelled' or (b.status='awaiting_payment' and b.payment_expires_at<=clock_timestamp())) then category:='late_or_cancelled';
  elsif b.status='pending_verification' and b.paid_at is null and b.amount<>_gross_idr
    and b.payment_proof_uploaded_at is not null and _merchant_time<=b.payment_proof_uploaded_at
    and exists(select 1 from storage.objects o where o.bucket_id='booking-payment-proofs' and o.name=b.payment_proof_path and o.owner_id=b.user_id::text)
    then category:='amount_mismatch';
  else raise exception 'Booking masih dapat diverifikasi melalui alur biasa atau perlu pemeriksaan lain'; end if;
  insert into public.newton_gopay_exceptions(booking_id,user_id,transaction_id,gross_idr,merchant_time,category,matching_note,recorded_by)
    values(b.id,b.user_id,ref,_gross_idr,_merchant_time,category,note,actor) returning id into item;
  insert into public.newton_gopay_exception_actions(exception_id,action,actor_id,note) values(item,'recorded',actor,note);
  if category='amount_mismatch' then
    update public.bookings set status='cancelled',updated_at=clock_timestamp() where id=b.id;
  end if;
  insert into public.notifications(user_id,kind,title,message)
    values(b.user_id,'payment','Pembayaran QRIS perlu pengembalian','Admin mencatat pembayaran QRIS Rp'||_gross_idr||' untuk booking '||b.code||'. Dana belum dikembalikan. '||
      case when category='amount_mismatch' then 'Nominal tidak sesuai tagihan; booking dibatalkan. Daftar ulang setelah pemeriksaan Admin.' else 'Status tiket tidak berubah.' end);
  return item;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_reject_gopay(_booking_id uuid, _reason text, _checked_no_payment boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := auth.uid(); b public.bookings; reason text := btrim(coalesce(_reason,''));
begin
  if actor is null or (public.has_role(actor,'admin'::public.app_role) is true or newton_admin_access.has_scope('finance')) is not true then
    raise exception 'Akses Admin diperlukan'; end if;
  if _checked_no_payment is not true or length(reason)<5 or length(reason)>500 then
    raise exception 'Periksa bahwa dana tidak diterima dan isi alasan penolakan'; end if;
  select * into b from public.bookings where id=_booking_id for update;
  if not found or b.user_id=actor or b.status is distinct from 'pending_verification'
    or b.payment_provider is distinct from 'gopay_manual' or b.paid_at is not null
    or b.xendit_qr_id is not null or b.qr_string is not null then raise exception 'Booking tidak memenuhi syarat penolakan'; end if;
  update public.bookings set status='cancelled',updated_at=clock_timestamp() where id=b.id;
  insert into public.booking_admin_actions(booking_id,actor_id,action,reason) values(b.id,actor,'reject_qris',reason);
  insert into public.notifications(user_id,kind,title,message) values(b.user_id,'payment','Bukti QRIS belum terverifikasi','Booking '||b.code||' dibatalkan setelah pemeriksaan Admin: '||reason);
  return b.id;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_review_booking(_booking_id uuid, _action text, _request_id uuid DEFAULT NULL::uuid, _reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  _actor uuid := auth.uid();
  _b public.bookings;
  _r public.booking_requests;
  _restore_status text;
  _message text;
  _refund_id uuid;
begin
  if _actor is null or (public.has_role(_actor,'admin'::public.app_role) or (newton_admin_access.has_scope('finance') and _action in ('approve_transfer','reject_transfer'))) is not true then
    raise exception 'Akses Admin diperlukan';
  end if;
  select * into _b from public.bookings where id=_booking_id for update;
  if not found then raise exception 'Booking tidak ditemukan'; end if;
  if newton_admin_access.has_scope('finance') and _b.user_id = _actor then raise exception 'Tidak dapat memverifikasi transaksi sendiri'; end if;

  if _action in ('approve_transfer','reject_transfer') then
    if _b.status <> 'pending_verification' or _b.payment_method <> 'transfer' then
      raise exception 'Booking bukan transfer yang menunggu verifikasi';
    end if;
    if _action='approve_transfer' then
      if _b.payment_proof_path is null or _b.payment_proof_uploaded_at is null then
        raise exception 'Pemain belum mengunggah bukti transfer';
      end if;
      if not exists (
        select 1 from storage.objects o
        where o.bucket_id='booking-payment-proofs' and o.name=_b.payment_proof_path
      ) then raise exception 'File bukti transfer tidak ditemukan di Storage'; end if;
      update public.bookings set status='confirmed',paid_at=now(),updated_at=now()
        where id=_booking_id returning * into _b;
      _message := public.newton_mabar_confirmation_text(_b.id);
    else
      update public.bookings set status='cancelled',updated_at=now()
        where id=_booking_id returning * into _b;
      _message := 'Pembayaran transfer untuk booking ' || _b.code || ' belum dapat diverifikasi. Hubungi Admin jika perlu bantuan.';
    end if;
    insert into public.notifications(user_id,kind,title,message)
      values (_b.user_id,'payment',
        case when _action='approve_transfer' then 'Pembayaran Terkonfirmasi 🎉' else 'Pembayaran Belum Terverifikasi' end,
        _message);
  elsif _action in ('approve_cancel','reject_cancel','approve_swap','reject_swap') then
    if _request_id is null then raise exception 'ID pengajuan wajib diisi'; end if;
    select * into _r from public.booking_requests
      where id=_request_id and booking_id=_booking_id and status='pending' for update;
    if not found then raise exception 'Pengajuan tidak ditemukan atau sudah diproses'; end if;
    if (_action in ('approve_cancel','reject_cancel') and _r.request_type<>'cancel')
       or (_action in ('approve_swap','reject_swap') and _r.request_type<>'swap') then
      raise exception 'Jenis tindakan tidak sesuai pengajuan';
    end if;
    _restore_status := coalesce(_r.previous_booking_status,'confirmed');
    if _restore_status not in ('confirmed','pending_verification','waiting_list') then
      raise exception 'Status booking asal tidak valid';
    end if;
    if _action='approve_cancel' then
      update public.bookings set status='cancelled',updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message := 'Pengajuan pembatalan booking ' || _b.code || ' disetujui Admin.';
      if _b.paid_at is not null and _b.amount > 0 and _b.payment_method in ('qris','transfer') then
        insert into public.refund_requests(
          booking_id,request_id,user_id,amount,payment_method,reason,status
        ) values (
          _b.id,_request_id,_b.user_id,_b.amount,_b.payment_method,_r.reason,'pending_review'
        )
        on conflict (booking_id) do nothing
        returning id into _refund_id;
        if _refund_id is not null then
          insert into public.notifications(user_id,kind,title,message)
          values (_b.user_id,'payment','Pengajuan Refund Dicatat',
            'Pembatalan booking ' || _b.code || ' disetujui. Refund sebesar Rp' ||
            to_char(_b.amount,'FM999G999G999G990') ||
            ' masuk antrean pemeriksaan Admin. Persetujuan pembatalan bukan bukti bahwa dana sudah dikembalikan.');
        end if;
      end if;
    elsif _action='reject_cancel' then
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message := 'Pengajuan pembatalan booking ' || _b.code || ' belum disetujui. Tiket kembali ke status sebelumnya.';
    elsif _action='approve_swap' then
      if _r.replacement_name is null or _r.replacement_whatsapp is null then
        raise exception 'Data pemain pengganti tidak lengkap';
      end if;
      update public.bookings set player_name=_r.replacement_name,whatsapp=_r.replacement_whatsapp,
        status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='approved' where id=_request_id;
      _message := 'Pengajuan oper slot booking ' || _b.code || ' disetujui Admin. Data peserta telah diperbarui.';
    else
      update public.bookings set status=_restore_status,updated_at=now() where id=_booking_id returning * into _b;
      update public.booking_requests set status='rejected' where id=_request_id;
      _message := 'Pengajuan oper slot booking ' || _b.code || ' ditolak. Tiket kembali ke status sebelumnya.';
    end if;
    insert into public.notifications(user_id,kind,title,message)
      values (_b.user_id,'request','Pembaruan Pengajuan Booking',_message);
  else
    raise exception 'Tindakan Admin tidak dikenal';
  end if;

  insert into public.booking_admin_actions(booking_id,request_id,actor_id,action,reason)
    values (_booking_id,_request_id,_actor,_action,nullif(btrim(coalesce(_reason,'')),''));
  return jsonb_build_object(
    'booking_id',_b.id,'booking_code',_b.code,'booking_status',_b.status,
    'action',_action,'refund_created',_refund_id is not null,'refund_id',_refund_id
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_suggest_gopay_matches(_gross_idr integer, _notice_at timestamp with time zone, _transaction_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  actor uuid:=auth.uid();
  ref text:=nullif(upper(btrim(_transaction_id)),'');
  matches jsonb;
  n integer;
begin
  if actor is null or (public.has_role(actor,'admin'::public.app_role) is true or newton_admin_access.has_scope('finance')) is not true then
    raise exception 'Akses Admin diperlukan' using errcode='42501';
  end if;
  if _gross_idr is null or _gross_idr<=0 or _notice_at is null
    or _notice_at>now()+interval '2 minutes' or _notice_at<now()-interval '24 hours'
    or (ref is not null and ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$') then
    raise exception 'Nominal, waktu notifikasi, atau referensi tidak valid' using errcode='22023';
  end if;
  if ref is not null and (
    exists(select 1 from public.newton_gopay_receipts r where r.transaction_id=ref)
    or exists(select 1 from public.newton_gopay_exceptions e where e.transaction_id=ref)
  ) then
    return jsonb_build_object('state','reference_already_recorded','candidateCount',0,'candidates','[]'::jsonb,'requiresMerchantReview',true);
  end if;
  -- Window is deliberately broad: notification delivery can be delayed.
  -- Include open claims even without uploaded proof to avoid false uniqueness.
  with candidates as (
    select b.id,b.code,b.status,b.created_at,b.payment_expires_at,
      (b.payment_proof_path is not null and b.payment_proof_uploaded_at is not null) as proof_submitted
    from public.bookings b
    where b.user_id is not null and b.user_id<>actor
      and b.payment_provider='gopay_manual' and b.payment_method='qris'
      and b.xendit_qr_id is null and b.qr_string is null and b.paid_at is null
      and b.status in ('awaiting_payment','pending_verification')
      and b.amount=_gross_idr and b.created_at<=_notice_at+interval '2 minutes'
      and b.payment_expires_at>=_notice_at-interval '30 minutes'
  ), preview as (
    select * from candidates order by created_at,id limit 20
  )
  select (select count(*) from candidates),
    coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at,p.id) from preview p),'[]'::jsonb)
  into n,matches;
  return jsonb_build_object('state',case when n=0 then 'unmatched' when n=1 then 'candidate_requires_review' else 'ambiguous' end,
    'candidateCount',n,'candidates',matches,'requiresMerchantReview',true);
end $function$;
CREATE OR REPLACE FUNCTION public.admin_update_gopay_exception(_exception_id uuid, _status text, _note text, _refund_reference text DEFAULT NULL::text, _checked_refunded boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); item public.newton_gopay_exceptions; note text:=btrim(coalesce(_note,'')); ref text:=upper(btrim(_refund_reference));
begin
  if actor is null or (public.has_role(actor,'admin'::public.app_role) is true or newton_admin_access.has_scope('finance')) is not true then raise exception 'Akses Admin diperlukan'; end if;
  if length(note) not between 5 and 500 then raise exception 'Catatan pemeriksaan wajib diisi'; end if;
  select * into item from public.newton_gopay_exceptions where id=_exception_id for update;
  if not found or item.user_id=actor then raise exception 'Rekonsiliasi tidak ditemukan'; end if;
  if item.status='pending_review' and _status='processing' then
    update public.newton_gopay_exceptions set status='processing',updated_at=clock_timestamp() where id=item.id;
  elsif item.status='processing' and _status='refunded' then
    if _checked_refunded is not true or ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$' then raise exception 'Konfirmasi refund selesai dan referensi pengembalian wajib diisi'; end if;
    insert into public.newton_gopay_refund_keys(refund_reference,booking_id) values(ref,item.booking_id);
    update public.newton_gopay_exceptions set status='refunded',refund_reference=ref,refund_note=note,refunded_at=clock_timestamp(),refunded_by=actor,updated_at=clock_timestamp() where id=item.id;
  else raise exception 'Perubahan status rekonsiliasi tidak diizinkan'; end if;
  insert into public.newton_gopay_exception_actions(exception_id,action,actor_id,note) values(item.id,_status,actor,note);
  insert into public.notifications(user_id,kind,title,message)
    values(item.user_id,'payment',case when _status='refunded' then 'Refund QRIS tercatat selesai' else 'Refund QRIS sedang diproses' end,
    case when _status='refunded' then 'Admin mengonfirmasi pengembalian Rp'||item.gross_idr||' melalui GoPay Merchant. Periksa riwayat pembayaran.' else 'Admin sedang menyiapkan refund. Dana belum dikembalikan.' end);
  return item.id;
exception when unique_violation then raise exception 'Referensi refund sudah digunakan';
end $function$;
CREATE OR REPLACE FUNCTION public.admin_update_refund_status(_refund_id uuid, _status text, _reason text DEFAULT NULL::text, _external_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  _actor uuid := auth.uid();
  _refund public.refund_requests;
  _old_status text;
  _clean_reason text := nullif(btrim(coalesce(_reason,'')),'');
  _clean_reference text := nullif(btrim(coalesce(_external_reference,'')),'');
  _notification text;
begin
  if _actor is null or (public.has_role(_actor,'admin'::public.app_role) or newton_admin_access.has_scope('finance')) is not true then
    raise exception 'Akses Admin diperlukan';
  end if;
  if _status not in ('approved','processing','completed','rejected') then
    raise exception 'Status refund tidak valid';
  end if;
  select * into _refund from public.refund_requests where id=_refund_id for update;
  if not found then raise exception 'Data refund tidak ditemukan'; end if;
  if newton_admin_access.has_scope('finance') and _refund.user_id = _actor then raise exception 'Tidak dapat memproses refund sendiri'; end if;
  _old_status := _refund.status;

  if not (
    (_old_status='pending_review' and _status in ('approved','rejected')) or
    (_old_status='approved' and _status in ('processing','rejected')) or
    (_old_status='processing' and _status='completed')
  ) then
    raise exception 'Perubahan status refund tidak diizinkan: % ke %',_old_status,_status;
  end if;
  if _status='rejected' and _clean_reason is null then
    raise exception 'Alasan penolakan wajib diisi';
  end if;
  if _status='completed' and _clean_reason is null then
    raise exception 'Catatan bukti pengembalian dana wajib diisi';
  end if;

  update public.refund_requests set
    status=_status,
    admin_note=coalesce(_clean_reason,admin_note),
    external_reference=coalesce(_clean_reference,external_reference),
    reviewed_by=case when _old_status='pending_review' then _actor else reviewed_by end,
    reviewed_at=case when _old_status='pending_review' then now() else reviewed_at end,
    processed_by=case when _status='processing' then _actor else processed_by end,
    processed_at=case when _status='processing' then now() else processed_at end,
    completed_by=case when _status='completed' then _actor else completed_by end,
    completed_at=case when _status='completed' then now() else completed_at end,
    updated_at=now()
  where id=_refund_id returning * into _refund;

  insert into public.refund_admin_actions(refund_id,actor_id,action,reason,external_reference)
    values (_refund_id,_actor,_status,_clean_reason,_clean_reference);

  _notification := case
    when _status='approved' then 'Refund booking ' || (select code from public.bookings where id=_refund.booking_id) || ' disetujui dan menunggu proses pengembalian dana.'
    when _status='processing' then 'Refund sedang diproses oleh Admin.'
    when _status='completed' then 'Admin telah mencatat refund selesai. Catatan: ' || coalesce(_clean_reason,'pengembalian dana dikonfirmasi') || '.'
    else 'Pengajuan refund belum dapat disetujui. Catatan Admin: ' || coalesce(_clean_reason,'silakan hubungi Admin') || '.'
  end;
  insert into public.notifications(user_id,kind,title,message)
    values (_refund.user_id,'payment',
      case when _status='completed' then 'Refund Selesai' when _status='rejected' then 'Refund Tidak Disetujui' else 'Pembaruan Status Refund' end,
      _notification);

  return jsonb_build_object('refund_id',_refund.id,'previous_status',_old_status,'status',_refund.status);
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_verify_gopay(_booking_id uuid, _transaction_id text, _gross_idr integer, _merchant_time timestamp with time zone, _checked_success boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  b public.bookings;
  ref text := upper(btrim(_transaction_id));
  ts timestamptz;
begin
  if actor is null or (public.has_role(actor,'admin'::public.app_role) is true or newton_admin_access.has_scope('finance')) is not true then
    raise exception 'Akses Admin diperlukan';
  end if;
  if _checked_success is not true or ref is null or ref !~ '^[A-Z0-9][A-Z0-9._/-]{5,127}$' then
    raise exception 'Periksa status berhasil dan nomor transaksi GoPay Merchant';
  end if;
  select * into b from public.bookings where id=_booking_id for update;
  ts := clock_timestamp();
  if not found or b.user_id is null or b.user_id = actor or b.status is distinct from 'pending_verification'
     or b.payment_provider is distinct from 'gopay_manual' or b.paid_at is not null
     or b.xendit_qr_id is not null or b.qr_string is not null then
    raise exception 'Booking tidak memenuhi syarat verifikasi QRIS manual';
  end if;
  if b.payment_proof_path is null or b.payment_proof_uploaded_at is null or not exists (
    select 1 from storage.objects o where o.bucket_id='booking-payment-proofs'
      and o.name=b.payment_proof_path and o.owner_id=b.user_id::text
  ) then raise exception 'Bukti QRIS Pemain wajib tersedia'; end if;
  if _gross_idr is null or _gross_idr <= 0 or b.amount is distinct from _gross_idr then
    raise exception 'Nominal bruto tidak sesuai tagihan';
  end if;
  if b.payment_expires_at is null or b.payment_proof_uploaded_at > b.payment_expires_at or _merchant_time is null
     or _merchant_time + interval '1 minute' <= b.created_at or _merchant_time > b.payment_proof_uploaded_at or _merchant_time > ts then
    raise exception 'Waktu transaksi tidak sesuai atau slot kedaluwarsa. Periksa manual sebelum tindakan lanjut';
  end if;
  begin
    insert into public.newton_gopay_receipts(booking_id, transaction_id, gross_idr, merchant_time, reviewed_by)
    values (b.id, ref, _gross_idr, _merchant_time, actor);
  exception when unique_violation then
    raise exception 'Transaksi atau booking sudah diverifikasi';
  end;
  update public.bookings set status='confirmed', paid_at=greatest(_merchant_time,b.created_at), updated_at=ts where id=b.id;
  insert into public.notifications(user_id,kind,title,message)
    values (b.user_id,'payment','Pembayaran QRIS terverifikasi',public.newton_mabar_confirmation_text(b.id));
  return b.id;
end;
$function$;
commit;

