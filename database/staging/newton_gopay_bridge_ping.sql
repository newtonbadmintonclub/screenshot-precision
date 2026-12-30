-- Connection check only: no hints, payments, rosters, or notifications are written.
begin;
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