-- Replace <PROJECT_REF> with the destination project reference before applying.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create schema if not exists nbc_mobile;
revoke all on schema nbc_mobile from public,anon,authenticated;
create table nbc_mobile.devices (
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 player uuid not null references auth.users(id) on delete cascade,
 token text not null unique check(token ~ '^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{10,200}\]$')
);
alter table nbc_mobile.devices enable row level security;
revoke all on nbc_mobile.devices from public,anon,authenticated;
create function public.player_push(_action text, _token text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare sid uuid:=(auth.jwt()->>'session_id')::uuid; uid uuid:=auth.uid();
begin
 if not exists(select from auth.sessions where id=sid and user_id=uid and (not_after is null or not_after>now())) then
  raise exception 'Sesi tidak aktif';
 end if;
 if _action='enable' then
  if _token is null or _token !~ '^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{10,200}\]$' then raise exception 'Token tidak valid'; end if;
  delete from nbc_mobile.devices where session_id=sid or token=_token;
  insert into nbc_mobile.devices values(sid,uid,_token);
 elsif _action='disable' then
  delete from nbc_mobile.devices where session_id=sid;
 elsif _action is distinct from 'status' then raise exception 'Aksi tidak valid';
 end if;
 return exists(select from nbc_mobile.devices where session_id=sid and player=uid);
end $$;
revoke all on function public.player_push(text,text) from public,anon;
grant execute on function public.player_push(text,text) to authenticated;

create table nbc_mobile.reminded (
 booking_id uuid references public.bookings(id) on delete cascade, starts_at timestamptz,
 primary key (booking_id,starts_at)
);
create function nbc_mobile.remind() returns void language sql set search_path='' as $$
 with due as (
 insert into nbc_mobile.reminded
 select b.id,e.starts_at from public.bookings b join public.events e on e.id=b.event_id
 where b.status='confirmed' and e.starts_at>now() and e.starts_at<=now()+interval '1 hour'
 and not exists(select from public.event_attendance a where a.booking_id=b.id and a.status='checked_in')
 on conflict do nothing returning booking_id
 )
 insert into public.notifications(user_id,kind,title,message)
 select b.user_id,'reminder','Mabar segera dimulai',e.title||' · '||to_char(e.starts_at at time zone 'Asia/Jakarta','DD/MM HH24:MI')||' WIB'
 from due join public.bookings b on b.id=due.booking_id join public.events e on e.id=b.event_id;
$$;
select cron.schedule('nbc-mobile-reminder','*/5 * * * *','select nbc_mobile.remind()');
create table nbc_mobile.jobs (
 id uuid primary key default gen_random_uuid(), player uuid not null references auth.users(id) on delete cascade,
 turn_now boolean not null, created_at timestamptz not null default now()
);
revoke all on nbc_mobile.jobs from public,anon,authenticated;
create function public.claim_player_push(_job uuid) returns jsonb language sql security definer set search_path='' as $$
 with taken as (delete from nbc_mobile.jobs where id=_job and created_at>now()-interval '5 minutes' returning *)
 select jsonb_agg(jsonb_build_object('to',d.token,'title','Newton BC','sound','default','channelId','newton',
 'body',case when t.turn_now then 'Giliran bermain tiba. Cek lapangan di Akun.' else 'Ada kabar baru. Buka notifikasi di Akun.' end))
 from taken t join nbc_mobile.devices d on d.player=t.player join auth.sessions s on d.session_id=s.id and s.user_id=d.player
 where s.not_after is null or s.not_after>now();
$$;
revoke all on function public.claim_player_push(uuid) from public,anon,authenticated;
grant execute on function public.claim_player_push(uuid) to service_role;
create or replace function nbc_mobile.send_alert() returns trigger language plpgsql security definer set search_path='' as $$
declare job_id uuid;
begin
 if exists(select from nbc_mobile.devices where player=new.user_id) then
   delete from nbc_mobile.jobs where created_at<=now()-interval '5 minutes';
   insert into nbc_mobile.jobs(player,turn_now) values(new.user_id,new.title='Giliran kamu bermain') returning id into job_id;
   perform net.http_post(url:='https://<PROJECT_REF>.supabase.co/functions/v1/player-push',
    headers:=jsonb_build_object('Content-Type','application/json','x-job-id',job_id),body:='{}'::jsonb);
 end if;
 return new;
exception when others then
 raise warning 'Notifikasi push gagal masuk antrean: %',sqlstate;
 return new;
end $$;
create trigger player_push_after_notice after insert on public.notifications for each row execute function nbc_mobile.send_alert();
