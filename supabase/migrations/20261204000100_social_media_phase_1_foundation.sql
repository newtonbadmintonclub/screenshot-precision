-- Newton BC Social Media - Phase 1 foundation
-- Additive only: creates new Social Media tables and a private media bucket.
-- Existing operational tables, roles, policies and functions are not modified.

begin;

create table public.social_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'active', 'completed', 'archived')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('tiktok', 'instagram')),
  external_account_id text not null,
  username text not null default '',
  display_name text not null default '',
  profile_image_url text,
  account_type text,
  connection_status text not null default 'disconnected'
    check (connection_status in ('disconnected', 'connected', 'expired', 'error')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, external_account_id)
);

-- OAuth credentials are backend-only. Ciphertext is written by the server
-- after encryption; never store provider tokens in plaintext.
create table public.social_platform_connections (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique
    references public.social_accounts(id) on delete cascade,
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  encryption_version text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  connection_metadata jsonb not null default '{}',
  last_refresh_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.social_content (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.social_campaigns(id) on delete set null,
  title text not null,
  description text not null default '',
  content_type text not null default 'video'
    check (content_type in ('video', 'image', 'carousel')),
  approval_status text not null default 'draft'
    check (approval_status in ('draft', 'pending', 'approved', 'rejected')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.social_media_assets (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null
    references public.social_content(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null default 0 check (file_size >= 0),
  asset_type text not null check (asset_type in ('image', 'video', 'thumbnail')),
  alt_text text not null default '',
  sort_order integer not null default 0,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.social_content_platforms (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null
    references public.social_content(id) on delete cascade,
  account_id uuid not null
    references public.social_accounts(id) on delete restrict,
  caption text not null default '',
  hashtags text[] not null default '{}',
  platform_settings jsonb not null default '{}',
  publish_status text not null default 'draft'
    check (publish_status in (
      'draft', 'ready', 'scheduled', 'publishing',
      'published', 'failed', 'cancelled'
    )),
  external_post_id text,
  external_post_url text,
  published_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (content_id, account_id)
);

create table public.social_approvals (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null
    references public.social_content(id) on delete cascade,
  requested_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  notes text not null default '',
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.social_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index social_content_created_idx
  on public.social_content(created_at desc);
create index social_content_campaign_idx
  on public.social_content(campaign_id);
create index social_content_platforms_status_idx
  on public.social_content_platforms(publish_status);
create index social_assets_content_idx
  on public.social_media_assets(content_id, sort_order);
create index social_approvals_content_idx
  on public.social_approvals(content_id, created_at desc);
create index social_activity_created_idx
  on public.social_activity_logs(created_at desc);

alter table public.social_campaigns enable row level security;
alter table public.social_accounts enable row level security;
alter table public.social_platform_connections enable row level security;
alter table public.social_content enable row level security;
alter table public.social_media_assets enable row level security;
alter table public.social_content_platforms enable row level security;
alter table public.social_approvals enable row level security;
alter table public.social_activity_logs enable row level security;

-- Remove any default grants before assigning the intended least-privilege access.
revoke all on
  public.social_campaigns,
  public.social_accounts,
  public.social_platform_connections,
  public.social_content,
  public.social_media_assets,
  public.social_content_platforms,
  public.social_approvals,
  public.social_activity_logs
from anon, authenticated;

create policy "Social admins manage campaigns"
on public.social_campaigns for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Social admins manage accounts"
on public.social_accounts for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Social admins manage content"
on public.social_content for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Social admins manage assets"
on public.social_media_assets for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Social admins manage platform content"
on public.social_content_platforms for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Social admins manage approvals"
on public.social_approvals for all to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role));

create policy "Social admins read activity logs"
on public.social_activity_logs for select to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role));

-- The connection table intentionally has no authenticated grants or policies.
grant select, insert, update, delete on
  public.social_campaigns,
  public.social_accounts,
  public.social_content,
  public.social_media_assets,
  public.social_content_platforms,
  public.social_approvals
to authenticated;
grant select on public.social_activity_logs to authenticated;

grant all on
  public.social_campaigns,
  public.social_accounts,
  public.social_platform_connections,
  public.social_content,
  public.social_media_assets,
  public.social_content_platforms,
  public.social_approvals,
  public.social_activity_logs
to service_role;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'social-media',
  'social-media',
  false,
  104857600,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
)
on conflict (id) do nothing;

create policy "Social admins read media"
on storage.objects for select to authenticated
using (
  bucket_id = 'social-media'
  and public.has_role((select auth.uid()), 'admin'::public.app_role)
);

create policy "Social admins upload media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'social-media'
  and public.has_role((select auth.uid()), 'admin'::public.app_role)
);

create policy "Social admins update media"
on storage.objects for update to authenticated
using (
  bucket_id = 'social-media'
  and public.has_role((select auth.uid()), 'admin'::public.app_role)
)
with check (
  bucket_id = 'social-media'
  and public.has_role((select auth.uid()), 'admin'::public.app_role)
);

create policy "Social admins delete media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'social-media'
  and public.has_role((select auth.uid()), 'admin'::public.app_role)
);

commit;
