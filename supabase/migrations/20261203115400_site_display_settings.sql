-- Persist the global homepage Hero visibility switch.
-- Safe to run when the table was provisioned manually before migration tracking.
create table if not exists public.site_display_settings (
  id text primary key check (id = 'global'),
  hero_enabled boolean not null default true,
  updated_by uuid null references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.site_display_settings enable row level security;

drop policy if exists site_display_settings_public_read on public.site_display_settings;
create policy site_display_settings_public_read
  on public.site_display_settings for select
  to anon, authenticated
  using (id = 'global');

drop policy if exists site_display_settings_admin_write on public.site_display_settings;
create policy site_display_settings_admin_write
  on public.site_display_settings for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant select on public.site_display_settings to anon, authenticated;
grant insert, update, delete on public.site_display_settings to authenticated;

insert into public.site_display_settings (id, hero_enabled)
values ('global', true)
on conflict (id) do nothing;
