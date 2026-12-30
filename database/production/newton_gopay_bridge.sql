-- Production: scoped bridge hints and candidate search. No booking or payment writes.
begin;
create schema newton_bridge;
revoke all on schema newton_bridge from public,anon,authenticated;
create table newton_bridge.devices(
 id uuid primary key default gen_random_uuid(),
 token_hash bytea not null unique,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days',
 revoked_at timestamptz,
 last_seen_at timestamptz
);
alter table newton_bridge.devices enable row level security;
revoke all on newton_bridge.devices from public,anon,authenticated;
create table public.newton_bridge_signals(
 id uuid primary key default gen_random_uuid(),
 device_id uuid not null references newton_bridge.devices(id),
 event_key text not null check(event_key ~ '^[a-f0-9]{64}$'),
 gross_idr integer not null check(gross_idr>0),
 notice_at timestamptz not null,
 received_at timestamptz not null default now(),
 unique(device_id,event_key)
);
alter table public.newton_bridge_signals enable row level security;
revoke all on public.newton_bridge_signals from public,anon,authenticated;
grant select on public.newton_bridge_signals to authenticated;
create policy "Admin read recent bridge hints" on public.newton_bridge_signals for select to authenticated
using (public.has_role((select auth.uid()),'admin'::public.app_role) and received_at>=now()-interval '7 days');
create index bridge_signal_received_idx on public.newton_bridge_signals(received_at);
create index bridge_signal_rate_idx on public.newton_bridge_signals(device_id,received_at);
create function public.admin_create_bridge_device() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); token text; item uuid; expiry timestamptz;
begin
 if actor is null or not coalesce(public.has_role(actor,'admin'::public.app_role),false) then raise exception 'Akses Admin diperlukan' using errcode='42501';end if;
 perform pg_advisory_xact_lock(739021);
 if (select count(*) from newton_bridge.devices where revoked_at is null and expires_at>now())>=3 then raise exception 'Batas 3 perangkat aktif';end if;
 token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into newton_bridge.devices(token_hash,created_by) values(pg_catalog.sha256(convert_to(token,'UTF8')),actor) returning id,expires_at into item,expiry;
 return jsonb_build_object('id',item,'token',token,'expiresAt',expiry);
end $$;
create function public.admin_list_bridge_devices() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.has_role(auth.uid(),'admin'::public.app_role),false) then raise exception 'Akses Admin diperlukan' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc) from
 (select id,created_at,expires_at,revoked_at,last_seen_at from newton_bridge.devices order by created_at desc limit 30) d),'[]'::jsonb);
end $$;
create function public.admin_revoke_bridge_device(_device_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.has_role(auth.uid(),'admin'::public.app_role),false) then raise exception 'Akses Admin diperlukan' using errcode='42501';end if;
 update newton_bridge.devices set revoked_at=now() where id=_device_id and revoked_at is null;
 return found;
end $$;
-- Service role only. Edge independently validates structure; token is hashed in DB.
create function public.record_gopay_bridge_hint(_token text,_event_key text,_gross_idr integer,_notice_at timestamptz) returns text
language plpgsql security definer set search_path='' as $$
declare d newton_bridge.devices; previous public.newton_bridge_signals;
begin
 if _token is null or _token !~ '^[a-f0-9]{64}$' then return 'unauthorized';end if;
 if _event_key is null or _event_key !~ '^[a-f0-9]{64}$' or _gross_idr is null or _gross_idr<=0
 or _notice_at is null or _notice_at>now()+interval '2 minutes' or _notice_at<now()-interval '24 hours' then return 'invalid';end if;
 select * into d from newton_bridge.devices where token_hash=pg_catalog.sha256(convert_to(_token,'UTF8'))
 and revoked_at is null and expires_at>now() for update;
 if not found then return 'unauthorized';end if;
 select * into previous from public.newton_bridge_signals where device_id=d.id and event_key=_event_key;
 if found then
  if previous.gross_idr=_gross_idr and previous.notice_at=_notice_at then return 'duplicate';else return 'conflict';end if;
 end if;
 if (select count(*) from public.newton_bridge_signals where device_id=d.id and received_at>=now()-interval '1 hour')>=120 then return 'rate_limited';end if;
 insert into public.newton_bridge_signals(device_id,event_key,gross_idr,notice_at) values(d.id,_event_key,_gross_idr,_notice_at);
 update newton_bridge.devices set last_seen_at=now() where id=d.id;
 -- Old signals are invisible after 7 days and pruned on next successful ingest.
 delete from public.newton_bridge_signals where received_at<now()-interval '7 days';
 return 'accepted';
end $$;
revoke all on function public.admin_create_bridge_device(),public.admin_list_bridge_devices(),public.admin_revoke_bridge_device(uuid),public.record_gopay_bridge_hint(text,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.admin_create_bridge_device(),public.admin_list_bridge_devices(),public.admin_revoke_bridge_device(uuid) to authenticated;
grant execute on function public.record_gopay_bridge_hint(text,text,integer,timestamptz) to service_role;
-- A local notification is NOT authoritative merchant evidence.
create function public.admin_suggest_gopay_matches(
  _gross_idr integer, _notice_at timestamptz, _transaction_id text default null
) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  actor uuid:=auth.uid();
  ref text:=nullif(upper(btrim(_transaction_id)),'');
  matches jsonb;
  n integer;
begin
  if actor is null or public.has_role(actor,'admin'::public.app_role) is not true then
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
end $$;
revoke all on function public.admin_suggest_gopay_matches(integer,timestamptz,text) from public,anon,authenticated;
grant execute on function public.admin_suggest_gopay_matches(integer,timestamptz,text) to authenticated;
create function public.record_gopay_bridge_ping(_token text) returns text
language plpgsql security definer set search_path='' as $$
declare d newton_bridge.devices;
begin
 if _token is null or _token !~ '^[a-f0-9]{64}$' then return 'unauthorized';end if;
 select * into d from newton_bridge.devices where token_hash=pg_catalog.sha256(convert_to(_token,'UTF8'))
 and revoked_at is null and expires_at>now() for update;
 if not found then return 'unauthorized';end if;
 if d.last_seen_at is null or d.last_seen_at<now()-interval '30 seconds' then
  update newton_bridge.devices set last_seen_at=now() where id=d.id;
 end if;
 return 'connected';
end $$;
revoke all on function public.record_gopay_bridge_ping(text) from public,anon,authenticated;
grant execute on function public.record_gopay_bridge_ping(text) to service_role;
commit;
