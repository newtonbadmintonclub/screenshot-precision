alter table public.event_matches add column score_a smallint, add column score_b smallint,
 add constraint recorded_result check (
   (score_a is null and score_b is null) or
   (status='completed' and score_a is not null and score_b is not null and
    score_a between 0 and 999 and score_b between 0 and 999 and score_a<>score_b)
 );
create function public.notify_match_change() returns trigger language plpgsql security definer set search_path='' as $$
declare game public.event_matches; heading text;
begin
 if tg_table_name='event_match_players' then
   select * into game from public.event_matches where id=new.match_id;
   insert into public.notifications(user_id,title,message)
   select user_id,'Jadwal pertandingan baru',format('Partai %s · %s. Lihat pasangan dan lawan di Akun.', game.match_no,game.court)
   from public.bookings where id=new.booking_id;
 else
   game:=new;
   heading:=case game.status when 'completed' then 'Hasil pertandingan'
    when 'in_progress' then 'Giliran kamu bermain' when 'cancelled' then 'Pertandingan dibatalkan'
    else 'Jadwal diperbarui' end;
   insert into public.notifications(user_id,title,message)
   select distinct b.user_id,heading,format('Partai %s · %s',game.match_no,game.court) ||
     case when game.score_a is not null then format(' · Regu A %s–%s Regu B',game.score_a,game.score_b) else '' end
   from public.event_match_players p join public.bookings b on b.id=p.booking_id where p.match_id=game.id;
 end if;
 return new;
end $$;
revoke all on function public.notify_match_change() from public,anon,authenticated;
create trigger match_assignment_notice after insert on public.event_match_players
for each row execute function public.notify_match_change();
create trigger match_update_notice after update on public.event_matches
for each row when ((old.status,old.court,old.scheduled_at,old.score_a,old.score_b,old.match_no)
 is distinct from (new.status,new.court,new.scheduled_at,new.score_a,new.score_b,new.match_no))
execute function public.notify_match_change();
do $$ begin
 if not exists (select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
  alter publication supabase_realtime add table public.notifications;
 end if;
end $$;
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
 select distinct on (g.id) g.id,g.score_a,g.score_b,g.match_no,g.court,g.status,g.scheduled_at,
 m.title,m.starts_at,m.id as own_id,p.team
 from mine m join public.event_match_players p on p.booking_id=m.id and p.event_id=m.event_id
 join public.event_matches g on g.id=p.match_id and g.event_id=m.event_id
 where (g.status='completed' and g.score_a is not null) or g.plan_id=(select l.id from public.event_match_plans l where l.event_id=m.event_id
                   order by l.created_at desc,l.id desc limit 1)
 order by g.id,m.id
), results as (
 select *,case when team='A' then score_a>score_b else score_b>score_a end as won
 from games where status='completed' and score_a is not null and score_b is not null
), upcoming as (
 select * from games where status<>'completed' and starts_at >= date_trunc('day',now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta'
 order by starts_at,match_no limit 50
)
select jsonb_build_object(
 'wins',(select count(*) from results where won),
 'losses',(select count(*) from results where not won),
 'results',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'start',starts_at,
 'number',match_no,'won',won,'own',case when team='A' then score_a else score_b end,
 'other',case when team='A' then score_b else score_a end) order by starts_at desc,match_no desc)
 from (select * from results order by starts_at desc,match_no desc limit 10) r),'[]'::jsonb),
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
