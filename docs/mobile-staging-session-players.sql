create schema if not exists mobile_private;
revoke all on schema mobile_private from public,anon;
grant usage on schema mobile_private to authenticated;
create or replace function mobile_private.session_players(p_event uuid)
returns table(initials text,skill text,is_me boolean)
language sql stable security definer set search_path='' as $$
 with active as (
 select b.user_id,b.level,b.player_name,b.created_at,b.id
 from public.bookings b where b.event_id=p_event and
 (b.status in ('confirmed','pending_verification','cancel_requested','swap_requested')
 or (b.status='awaiting_payment' and b.payment_expires_at>now())))
 select coalesce(nullif(upper(left(trim(player_name),1)),''),'P')||'.',level::text,coalesce(user_id=auth.uid(),false)
 from active where exists(select 1 from active a where a.user_id=auth.uid())
 order by created_at,id limit 200
$$;
revoke all on function mobile_private.session_players(uuid) from public,anon;
grant execute on function mobile_private.session_players(uuid) to authenticated;
create or replace function public.mobile_session_players(p_event uuid)
returns table(initials text,skill text,is_me boolean)
language sql stable security invoker set search_path='' as $$
 select * from mobile_private.session_players(p_event)
$$;
revoke all on function public.mobile_session_players(uuid) from public,anon;
grant execute on function public.mobile_session_players(uuid) to authenticated;
