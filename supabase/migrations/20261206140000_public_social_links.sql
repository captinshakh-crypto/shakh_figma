-- Allow public visitors to read only the dedicated social-links setting.
-- All writes remain governed by the existing Super Admin-only platform_settings policy.
create policy "public_read_social_links"
on public.platform_settings
for select
to anon, authenticated
using (key = 'social_links');
