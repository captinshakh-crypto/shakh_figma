-- Repair the existing advertisement whose button fields were pasted together.
update public.hero_advertisements
set cta_label = 'بینینی زیاتر',
    cta_url = 'https://www.govdeals.com/en/asset/10/33168',
    updated_at = now()
where id = '5d520b6a-dc77-406f-b93b-173fc7fbb62d'
  and cta_url = '/Shophttps://www.govdeals.com/en/asset/10/33168';

alter table public.hero_advertisements
  drop constraint if exists hero_advertisements_cta_url_check;

alter table public.hero_advertisements
  add constraint hero_advertisements_cta_url_check
  check (
    (
      cta_url ~ '^https?://[^[:space:]]+$'
      and cta_url !~ '[<>]'
    )
    or
    (
      cta_url like '/%'
      and cta_url not like '//%'
      and position('://' in cta_url) = 0
      and position(' ' in cta_url) = 0
    )
  );
