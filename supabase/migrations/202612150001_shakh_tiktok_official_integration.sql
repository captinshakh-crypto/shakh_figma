-- Additive SHAKH Store TikTok integration storage.
-- Existing marketplace, wallet, order and merchant tables are not altered.
create table if not exists public.platform_integrations (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  integration_key text not null,
  encrypted_access_token text not null,
  encrypted_refresh_token text not null,
  access_token_expires_at timestamptz not null,
  refresh_token_expires_at timestamptz not null,
  open_id text not null,
  display_name text,
  avatar_url text,
  scopes text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint platform_integrations_provider_key_unique unique (provider, integration_key)
);

alter table public.platform_integrations enable row level security;

revoke all on public.platform_integrations from anon, authenticated;
grant select, insert, update, delete on public.platform_integrations to authenticated;

drop policy if exists platform_integrations_super_admin_only on public.platform_integrations;
create policy platform_integrations_super_admin_only
on public.platform_integrations
for all
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'super_admin'
      and p.is_active = true
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'super_admin'
      and p.is_active = true
  )
);

-- Videos used for the official Shakh Store TikTok composer. Only active
-- super-admins may upload or remove files. Public read is necessary because
-- TikTok's servers fetch the verified daim-post.online media proxy URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tiktok-media',
  'tiktok-media',
  true,
  104857600,
  array['video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists tiktok_media_super_admin_upload on storage.objects;
create policy tiktok_media_super_admin_upload
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'tiktok-media'
  and (storage.foldername(name))[1] = 'official'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'super_admin'
      and p.is_active = true
  )
);

drop policy if exists tiktok_media_super_admin_delete on storage.objects;
create policy tiktok_media_super_admin_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'tiktok-media'
  and (storage.foldername(name))[1] = 'official'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'super_admin'
      and p.is_active = true
  )
);
