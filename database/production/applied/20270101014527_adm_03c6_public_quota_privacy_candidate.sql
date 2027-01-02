-- ADM-03C.6 — Read-only public quota + protected lifecycle metadata.
-- Requires ADM-03C.4 before running. Never apply to production without release approval.
begin;
set local statement_timeout = '60s';
set local lock_timeout='5s';
do $$
begin
 if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='events' and column_name='deleted_at')
 or to_regclass('cron.job') is null then raise exception 'STOP: lifecycle/cron prerequisites missing';end if;
 if md5(pg_get_functiondef('public.event_quota()'::regprocedure))<>'ec5bf79d16fdb728480a67ad25bf71c3'
 or md5(pg_get_functiondef('public.process_waitlist_expirations()'::regprocedure))<>'b78f46e8dc5a70b1d6f881b27bd60b1b'
 then raise exception 'STOP: quota/expiration function drift';end if;
 -- Production may already have the identical minute scheduler. Preserve it.
 if (select count(*) from cron.job where jobname='newton-waitlist-expiry')>1
 or exists(select 1 from cron.job where jobname='newton-waitlist-expiry' and (schedule<>'* * * * *' or btrim(command)<>'select public.process_waitlist_expirations();' or active is not true or username<>'postgres'))
 then raise exception 'STOP: existing expiry cron configuration differs';end if;
end $$;

-- Public reads no longer invoke booking updates, locks or notification generation.
create or replace function public.event_quota()
returns table(event_id uuid,filled integer,waitlist integer)
language sql stable security definer set search_path=''
as $$
 select e.id,
 least(e.quota_max,e.base_filled+coalesce((
   select count(*) from public.bookings b where b.event_id=e.id
     and (b.status in ('confirmed','pending_verification','cancel_requested','swap_requested')
       or (b.status='awaiting_payment' and b.payment_expires_at>now())
       or (b.status='waiting_list' and b.waitlist_offer_expires_at>now()))
 ),0))::int,
 coalesce((select count(*) from public.bookings b where b.event_id=e.id and b.status='waiting_list'
 and (b.waitlist_offer_expires_at is null or b.waitlist_offer_expires_at>now())),0)::int
 from public.events e where e.status='active' and e.deleted_at is null;
$$;
revoke all on function public.event_quota() from public,anon,authenticated;
grant execute on function public.event_quota() to anon,authenticated,service_role;

-- Internal expiry processor locks the event before its bookings and skips
-- concurrently locked sessions. Booking RPC still processes expirations.
create or replace function public.process_waitlist_expirations()
returns integer language plpgsql security definer set search_path=''
as $$
declare _event_id uuid; _processed integer:=0;
begin
 for _event_id in
  select e.id from public.events e
  where e.status='active' and e.deleted_at is null and exists(
    select 1 from public.bookings b where b.event_id=e.id and
    ((b.status='awaiting_payment' and b.payment_expires_at<=now())
       or (b.status='waiting_list' and b.waitlist_offer_expires_at<=now()))
  )
  order by e.id for update of e skip locked
 loop
  update public.bookings set status='cancelled',updated_at=now()
   where event_id=_event_id and status='awaiting_payment' and payment_expires_at<=now();
  _processed:=_processed+public.promote_waitlist_for_event(_event_id);
 end loop;
 return _processed;
end $$;
revoke all on function public.process_waitlist_expirations() from public,anon,authenticated;
grant execute on function public.process_waitlist_expirations() to service_role;
select cron.schedule('newton-waitlist-expiry','* * * * *','select public.process_waitlist_expirations();') where not exists(select 1 from cron.job where jobname='newton-waitlist-expiry');

-- Keep public/client schedule fields available, but actor UUIDs and private
-- cancellation text live behind the admin-only lifecycle audit table.
revoke select on public.events from public,anon,authenticated;
revoke select(deleted_by,cancelled_by,archived_by,cancellation_reason) on public.events from public,anon,authenticated;
grant select(id,title,event_type,starts_at,time_slots,courts,venue,address,maps_url,price,quota_max,base_filled,is_featured,created_at,image_url,image_path,status,updated_at,deleted_at,cancelled_at,archived_at,completed_at,previous_status) on public.events to anon,authenticated;
commit;
