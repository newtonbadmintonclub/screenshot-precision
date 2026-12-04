-- Scheduler queue claim authorization hotfix.
-- Access is enforced by EXECUTE grants: service_role only.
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
