create table if not exists public.hero_advertisements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  subtitle text,
  image_path text not null,
  image_alt text,
  cta_label text not null default 'بینینی زیاتر',
  cta_url text not null default '/shop',
  is_active boolean not null default false,
  sort_order integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hero_advertisements_date_window_check
    check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint hero_advertisements_cta_url_check
    check (cta_url ~ '^(https://|http://|/[^/])')
);

create index if not exists hero_advertisements_public_order_idx
  on public.hero_advertisements (sort_order asc, created_at desc)
  where is_active = true;

alter table public.hero_advertisements enable row level security;

drop policy if exists hero_advertisements_public_active_read on public.hero_advertisements;
create policy hero_advertisements_public_active_read
  on public.hero_advertisements for select
  to anon, authenticated
  using (
    is_active = true
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

drop policy if exists hero_advertisements_admin_read on public.hero_advertisements;
create policy hero_advertisements_admin_read
  on public.hero_advertisements for select
  to authenticated
  using (public.is_super_admin());

drop policy if exists hero_advertisements_admin_insert on public.hero_advertisements;
create policy hero_advertisements_admin_insert
  on public.hero_advertisements for insert
  to authenticated
  with check (public.is_super_admin());

drop policy if exists hero_advertisements_admin_update on public.hero_advertisements;
create policy hero_advertisements_admin_update
  on public.hero_advertisements for update
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists hero_advertisements_admin_delete on public.hero_advertisements;
create policy hero_advertisements_admin_delete
  on public.hero_advertisements for delete
  to authenticated
  using (public.is_super_admin());

grant select on public.hero_advertisements to anon, authenticated;
grant insert, update, delete on public.hero_advertisements to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hero-ad-images',
  'hero-ad-images',
  true,
  8388608,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = 8388608,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists hero_ad_images_public_read on storage.objects;
create policy hero_ad_images_public_read
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'hero-ad-images');

drop policy if exists hero_ad_images_admin_insert on storage.objects;
create policy hero_ad_images_admin_insert
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'hero-ad-images' and public.is_super_admin());

drop policy if exists hero_ad_images_admin_update on storage.objects;
create policy hero_ad_images_admin_update
  on storage.objects for update
  to authenticated
  using (bucket_id = 'hero-ad-images' and public.is_super_admin())
  with check (bucket_id = 'hero-ad-images' and public.is_super_admin());

drop policy if exists hero_ad_images_admin_delete on storage.objects;
create policy hero_ad_images_admin_delete
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'hero-ad-images' and public.is_super_admin());
