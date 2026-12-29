-- Run on the club project only. No direct grants on attendance or assignments.
create or replace function public.my_player_activity()
returns jsonb language sql stable security definer set search_path = ''
as $$
with mine as (
 select b.id, b.event_id, e.title, e.starts_at
 from public.bookings b join public.events e on e.id=b.event_id
 where b.user_id = auth.uid()
), visits as (
 select m.event_id,m.title,max(a.checked_in_at) as stamp
 from mine m join public.event_attendance a on a.event_id=m.event_id and a.booking_id=m.id
 where a.status='checked_in' and a.checked_in_at is not null
 group by m.event_id,m.title
), games as (
 select distinct on (g.id) g.id,g.match_no,g.court,g.status,g.scheduled_at,
 m.title,m.starts_at,m.id as own_id,p.team
 from mine m join public.event_match_players p on p.booking_id=m.id and p.event_id=m.event_id
 join public.event_matches g on g.id=p.match_id and g.event_id=m.event_id
 where g.plan_id=(select l.id from public.event_match_plans l where l.event_id=m.event_id
                   order by l.created_at desc,l.id desc limit 1)
 order by g.id,m.id
), upcoming as (
 select * from games where starts_at >= date_trunc('day',now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta'
 order by starts_at,match_no limit 50
)
select jsonb_build_object(
 'total',(select count(*) from visits),
 'visits',coalesce((select jsonb_agg(jsonb_build_object('id',event_id,'title',title,'at',stamp) order by stamp desc)
 from (select * from visits order by stamp desc limit 10) v),'[]'::jsonb),
 'games',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'title',g.title,'number',g.match_no,
 'court',g.court,'status',g.status,'scheduled',g.scheduled_at,'start',g.starts_at,
 'players',(select jsonb_agg(jsonb_build_object('partner',q.team=g.team,
 'initials',upper(left(trim(b.player_name),1))||'.') order by q.team,q.position)
 from public.event_match_players q join public.bookings b on b.id=q.booking_id and b.event_id=q.event_id
 where q.match_id=g.id and q.booking_id<>g.own_id)
 ) order by g.starts_at,g.match_no) from upcoming g),'[]'::jsonb))
$$;
revoke all on function public.my_player_activity() from public,anon;
grant execute on function public.my_player_activity() to authenticated;
