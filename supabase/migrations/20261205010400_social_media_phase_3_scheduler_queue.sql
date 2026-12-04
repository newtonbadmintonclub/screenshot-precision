-- Newton BC Social Media - Phase 3 scheduler queue
-- Additive only: extends platform-specific publication metadata and adds a backend cron worker.
begin;

create extension if not exists pg_net;

alter table public.social_content_platforms
  add column if not exists scheduled_at timestamptz,
  add column if not exists next_attempt_at timestamptz,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists locked_at timestamptz,
  add column if not exists attempt_count integer not null default 0,
  add column if not exists max_attempts integer not null default 5,
  add column if not exists idempotency_key uuid,
  add column if not exists scheduled_by uuid references auth.users(id) on delete set null;

alter table public.social_content_platforms
  drop constraint if exists social_content_platforms_schedule_required;
alter table public.social_content_platforms
  add constraint social_content_platforms_schedule_required
  check (publish_status <> 'scheduled' or scheduled_at is not null);

alter table public.social_content_platforms
  drop constraint if exists social_content_platforms_attempts_valid;
alter table public.social_content_platforms
  add constraint social_content_platforms_attempts_valid
  check (attempt_count >= 0 and max_attempts between 1 and 10);

create index if not exists social_content_platforms_due_idx
  on public.social_content_platforms (scheduled_at, next_attempt_at)
  where publish_status = 'scheduled';
create index if not exists social_content_platforms_lock_idx
  on public.social_content_platforms (locked_at)
  where publish_status = 'publishing';

insert into public.social_accounts (platform, external_account_id, username, display_name, connection_status)
values
  ('instagram', 'newton-bc-instagram-pending', '', 'Instagram Newton BC', 'disconnected'),
  ('tiktok', 'newton-bc-tiktok-pending', '', 'TikTok Newton BC', 'disconnected')
on conflict (platform, external_account_id) do nothing;

create or replace function public.social_claim_due_publications(p_limit integer default 10)
returns table (
  id uuid, content_id uuid, account_id uuid, platform text,
  scheduled_at timestamptz, caption text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service_role required';
  end if;

  return query
  with due as (
    select p.id
    from public.social_content_platforms p
    where p.publish_status = 'scheduled'
      and p.scheduled_at <= now()
      and (p.next_attempt_at is null or p.next_attempt_at <= now())
      and (p.locked_at is null or p.locked_at < now() - interval '10 minutes')
      and p.attempt_count < p.max_attempts
    order by p.scheduled_at asc
    for update skip locked
    limit least(greatest(coalesce(p_limit, 10), 1), 25)
  )
  update public.social_content_platforms p
  set publish_status = 'publishing',
      locked_at = now(),
      last_attempt_at = now(),
      updated_at = now()
  from due
  where p.id = due.id
  returning p.id, p.content_id, p.account_id,
    (select a.platform from public.social_accounts a where a.id = p.account_id),
    p.scheduled_at, p.caption;
end;
$$;

revoke all on function public.social_claim_due_publications(integer) from public, anon, authenticated;
grant execute on function public.social_claim_due_publications(integer) to service_role;

select cron.unschedule(jobid)
from cron.job
where jobname = 'social-media-scheduler-every-minute';

select cron.schedule(
  'social-media-scheduler-every-minute',
  '* * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'newton_social_project_url')
        || '/functions/v1/social-media-scheduler',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'newton_social_anon_key'),
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'newton_social_anon_key')
      ),
      body := jsonb_build_object('source', 'pg_cron', 'requested_at', now())
    ) as request_id;
  $job$
);

commit;
