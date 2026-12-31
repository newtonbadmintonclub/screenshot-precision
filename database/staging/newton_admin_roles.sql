-- ADM-03: incremental owner/admin control. Run only in the approved environment.
-- Preserve legacy admin/user roles; scoped operational roles are not enabled.
begin;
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
commit;
