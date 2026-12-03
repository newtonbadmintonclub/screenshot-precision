-- Attendance-gated mabar matchmaking and persistent match schedules.
alter table public.bookings
  add constraint bookings_id_event_id_key unique (id, event_id);

create table if not exists public.event_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  booking_id uuid not null unique,
  status text not null default 'checked_in' check (status in ('checked_in','no_show')),
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_attendance_booking_event_fkey
    foreign key (booking_id, event_id) references public.bookings(id, event_id) on delete cascade,
  constraint event_attendance_checkin_state check (
    (status = 'checked_in' and checked_in_at is not null)
    or (status = 'no_show' and checked_in_at is null)
  )
);

create index if not exists event_attendance_event_status_idx
  on public.event_attendance(event_id, status, checked_in_at);

create table if not exists public.event_match_plans (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null default 'Susunan Pertandingan',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists event_match_plans_event_created_idx
  on public.event_match_plans(event_id, created_at desc);

create table if not exists public.event_matches (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.event_match_plans(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  match_no integer not null check (match_no > 0),
  court text not null,
  scheduled_at timestamptz,
  status text not null default 'planned' check (status in ('planned','in_progress','completed','cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (id, event_id),
  unique (plan_id, match_no)
);

create index if not exists event_matches_plan_order_idx
  on public.event_matches(plan_id, match_no);

create table if not exists public.event_match_players (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null,
  event_id uuid not null,
  booking_id uuid not null,
  team text not null check (team in ('A','B')),
  position integer not null check (position in (1,2)),
  created_at timestamptz not null default now(),
  constraint event_match_players_match_event_fkey
    foreign key (match_id, event_id) references public.event_matches(id, event_id) on delete cascade,
  constraint event_match_players_booking_event_fkey
    foreign key (booking_id, event_id) references public.bookings(id, event_id) on delete cascade,
  unique (match_id, booking_id),
  unique (match_id, team, position)
);

create index if not exists event_match_players_booking_idx
  on public.event_match_players(booking_id);

alter table public.event_attendance enable row level security;
alter table public.event_match_plans enable row level security;
alter table public.event_matches enable row level security;
alter table public.event_match_players enable row level security;

create policy "Admins manage event attendance"
  on public.event_attendance for all to authenticated
  using (has_role((select auth.uid()), 'admin'::app_role))
  with check (has_role((select auth.uid()), 'admin'::app_role));

create policy "Admins manage event match plans"
  on public.event_match_plans for all to authenticated
  using (has_role((select auth.uid()), 'admin'::app_role))
  with check (has_role((select auth.uid()), 'admin'::app_role));

create policy "Admins manage event matches"
  on public.event_matches for all to authenticated
  using (has_role((select auth.uid()), 'admin'::app_role))
  with check (has_role((select auth.uid()), 'admin'::app_role));

create policy "Admins manage event match players"
  on public.event_match_players for all to authenticated
  using (has_role((select auth.uid()), 'admin'::app_role))
  with check (has_role((select auth.uid()), 'admin'::app_role));

create or replace function public.prevent_uncheckin_with_match_assignment()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if exists (
    select 1 from public.event_match_players mp
    where mp.booking_id = old.booking_id and mp.event_id = old.event_id
  ) then
    raise exception 'Check-in tidak dapat dibatalkan karena pemain sudah masuk ke jadwal pertandingan.';
  end if;
  return old;
end;
$function$;

create trigger event_attendance_prevent_uncheckin
before delete on public.event_attendance
for each row execute function public.prevent_uncheckin_with_match_assignment();

create or replace function public.ensure_match_player_checked_in()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if not exists (
    select 1 from public.event_attendance a
    where a.event_id = new.event_id
      and a.booking_id = new.booking_id
      and a.status = 'checked_in'
  ) then
    raise exception 'Pemain harus check-in sebelum dimasukkan ke pertandingan.';
  end if;
  return new;
end;
$function$;

create trigger event_match_players_require_checkin
before insert or update of event_id, booking_id
on public.event_match_players
for each row execute function public.ensure_match_player_checked_in();

create or replace function public.admin_save_event_match_plan(
  _event_id uuid,
  _matches jsonb,
  _title text default 'Susunan Pertandingan'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $function$
declare
  v_plan_id uuid;
  v_match jsonb;
  v_match_id uuid;
  v_player_id uuid;
  v_position integer;
  v_match_no integer := 0;
  v_court text;
  v_team text;
begin
  if not has_role((select auth.uid()), 'admin'::app_role) then
    raise exception 'Hanya Admin yang dapat menyimpan jadwal pertandingan.';
  end if;
  if jsonb_typeof(_matches) <> 'array' or jsonb_array_length(_matches) = 0 then
    raise exception 'Minimal satu pertandingan harus disusun.';
  end if;

  insert into public.event_match_plans(event_id, title, created_by)
  values (_event_id, coalesce(nullif(trim(_title), ''), 'Susunan Pertandingan'), auth.uid())
  returning id into v_plan_id;

  for v_match in select value from jsonb_array_elements(_matches)
  loop
    v_match_no := v_match_no + 1;
    v_court := nullif(trim(v_match->>'court'), '');
    if v_court is null then raise exception 'Lapangan pertandingan wajib diisi.'; end if;

    insert into public.event_matches(plan_id, event_id, match_no, court)
    values (v_plan_id, _event_id, v_match_no, v_court)
    returning id into v_match_id;

    foreach v_team in array array['A','B']
    loop
      v_position := 0;
      for v_player_id in
        select value::uuid
        from jsonb_array_elements_text(coalesce(v_match -> (case when v_team = 'A' then 'team_a' else 'team_b' end), '[]'::jsonb))
      loop
        v_position := v_position + 1;
        if v_position > 2 then raise exception 'Setiap regu maksimal terdiri dari dua pemain.'; end if;
        insert into public.event_match_players(match_id, event_id, booking_id, team, position)
        values (v_match_id, _event_id, v_player_id, v_team, v_position);
      end loop;
      if v_position <> 2 then raise exception 'Setiap pertandingan wajib memiliki dua pemain pada masing-masing regu.'; end if;
    end loop;
  end loop;

  return v_plan_id;
end;
$function$;

revoke all on function public.admin_save_event_match_plan(uuid, jsonb, text) from public, anon;
grant execute on function public.admin_save_event_match_plan(uuid, jsonb, text) to authenticated;

grant select, insert, update, delete on public.event_attendance to authenticated;
grant select, insert, update, delete on public.event_match_plans to authenticated;
grant select, insert, update, delete on public.event_matches to authenticated;
grant select, insert, update, delete on public.event_match_players to authenticated;
