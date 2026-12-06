-- Public social links are stored in the existing admin-only platform_settings table.
-- This narrowly scoped RPC exposes only validated public URLs; no settings rows are exposed.
create or replace function public.get_public_social_links()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select jsonb_strip_nulls(jsonb_build_object(
        'tiktok_url', case when value->>'tiktok_url' ~ '^https://(www\\.)?tiktok\\.com/' then value->>'tiktok_url' end,
        'facebook_url', case when value->>'facebook_url' ~ '^https://(www\\.)?facebook\\.com/' then value->>'facebook_url' end,
        'instagram_url', case when value->>'instagram_url' ~ '^https://(www\\.)?instagram\\.com/' then value->>'instagram_url' end
      ))
      from public.platform_settings
      where key = 'social_links'
      limit 1
    ),
    '{}'::jsonb
  );
$$;

revoke all on function public.get_public_social_links() from public;
grant execute on function public.get_public_social_links() to anon, authenticated;
