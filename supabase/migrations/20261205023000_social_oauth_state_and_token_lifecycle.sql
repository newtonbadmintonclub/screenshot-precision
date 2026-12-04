alter table public.social_platform_connections
  add column if not exists refresh_token_expires_at timestamptz,
  add column if not exists token_type text;

create table if not exists public.social_oauth_states (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('instagram','tiktok')),
  user_id uuid not null references auth.users(id) on delete cascade,
  state_hash text not null unique,
  redirect_uri text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists social_oauth_states_expiry_idx
  on public.social_oauth_states (expires_at) where consumed_at is null;

alter table public.social_oauth_states enable row level security;
revoke all on public.social_oauth_states from anon, authenticated;
grant all on public.social_oauth_states to service_role;

comment on table public.social_oauth_states is
  'Short-lived, single-use OAuth state values. Backend/service_role only.';
