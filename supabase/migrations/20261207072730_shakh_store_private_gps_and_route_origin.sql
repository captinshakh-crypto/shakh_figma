-- Private GPS location for the Super Admin-owned SHAKH STORE.
-- Access is through admin-only write/read RPCs and the participant-scoped active-order route RPC.

create table public.shakh_store_locations (
  singleton boolean primary key default true check (singleton = true),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision check (accuracy_m is null or accuracy_m between 0 and 100000),
  updated_by uuid references public.profiles(id) on delete set null,
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shakh_store_locations enable row level security;
revoke all on table public.shakh_store_locations from public, anon, authenticated;

create or replace function public.admin_get_shakh_store_location()
returns table (
  latitude double precision,
  longitude double precision,
  accuracy_m double precision,
  captured_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Super Admin only';
  end if;

  return query
  select l.latitude,l.longitude,l.accuracy_m,l.captured_at,l.updated_at
  from public.shakh_store_locations l
  where l.singleton = true;
end;
$function$;

revoke all on function public.admin_get_shakh_store_location() from public, anon;
grant execute on function public.admin_get_shakh_store_location() to authenticated;

create or replace function public.admin_save_shakh_store_location(
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_m double precision default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_existing public.shakh_store_locations%rowtype;
  v_has_existing boolean := false;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Super Admin only';
  end if;

  if p_latitude is null or p_longitude is null
    or p_latitude not between -90 and 90
    or p_longitude not between -180 and 180 then
    raise exception 'Valid GPS coordinates are required';
  end if;

  if p_accuracy_m is not null and (p_accuracy_m < 0 or p_accuracy_m > 100000) then
    raise exception 'GPS accuracy is invalid';
  end if;

  select * into v_existing
  from public.shakh_store_locations l
  where l.singleton = true
  for update;
  v_has_existing := found;

  if v_has_existing and exists (
    select 1 from public.service_zones z where z.merchant_id is null
  ) then
    if abs(v_existing.latitude - p_latitude) > 0.0003
      or abs(v_existing.longitude - p_longitude) > 0.0003 then
      raise exception 'SHAKH STORE GPS is locked because delivery zones exist. Contact support to relocate the store and zones safely.';
    end if;
  end if;

  if exists (
    select 1 from public.service_zones z
    where z.merchant_id is null
      and z.zone_type = 'circle'
      and (
        abs(coalesce(z.circle_center_latitude, 999) - p_latitude) > 0.0003
        or abs(coalesce(z.circle_center_longitude, 999) - p_longitude) > 0.0003
      )
  ) then
    raise exception 'GPS must match the existing SHAKH STORE circular delivery-zone center. Contact support before changing its location.';
  end if;

  if exists (
    select 1 from public.service_zones z
    where z.merchant_id is null and z.zone_type = 'polygon'
  ) and not exists (
    select 1 from public.service_zones z
    where z.merchant_id is null
      and z.zone_type = 'polygon'
      and public.service_zone_contains_point(z.boundary_geojson, p_longitude, p_latitude)
  ) then
    raise exception 'SHAKH STORE GPS must be inside an existing global delivery polygon.';
  end if;

  insert into public.shakh_store_locations (
    singleton,latitude,longitude,accuracy_m,updated_by,captured_at,updated_at
  )
  values (
    true,p_latitude,p_longitude,p_accuracy_m,auth.uid(),now(),now()
  )
  on conflict (singleton) do update
    set latitude = excluded.latitude,
        longitude = excluded.longitude,
        accuracy_m = excluded.accuracy_m,
        updated_by = excluded.updated_by,
        captured_at = excluded.captured_at,
        updated_at = now();
end;
$function$;

revoke all on function public.admin_save_shakh_store_location(double precision,double precision,double precision) from public, anon;
grant execute on function public.admin_save_shakh_store_location(double precision,double precision,double precision) to authenticated;

create or replace function public.get_order_route_map(p_order_id uuid)
returns table (
  order_id uuid,
  order_status text,
  shop_name text,
  shop_address text,
  shop_latitude double precision,
  shop_longitude double precision,
  customer_address text,
  customer_latitude double precision,
  customer_longitude double precision
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.is_active = true
  ) then
    raise exception 'An active account is required';
  end if;

  if not exists (
    select 1
    from public.orders o
    where o.id = p_order_id
      and o.status in ('assigned','picked_up')
      and (
        o.customer_id = v_user_id
        or o.captain_user_id = v_user_id
        or exists (
          select 1 from public.profiles p
          where p.id = v_user_id and p.role = 'super_admin'
        )
        or exists (
          select 1 from public.merchant_profiles mp
          where mp.id = o.merchant_id
            and mp.user_id = v_user_id
            and mp.approval_status = 'approved'
        )
      )
  ) then
    raise exception 'Active delivery route is unavailable for this account';
  end if;

  return query
  select
    o.id,
    o.status,
    case when o.merchant_id is null then 'SHAKH STORE'
      else coalesce(mp.business_name,'دوکان') end,
    mp.address,
    coalesce(msl.shop_latitude,ssl.latitude),
    coalesce(msl.shop_longitude,ssl.longitude),
    o.delivery_address,
    o.delivery_latitude,
    o.delivery_longitude
  from public.orders o
  left join public.merchant_profiles mp on mp.id = o.merchant_id
  left join public.merchant_shop_locations msl on msl.merchant_id = o.merchant_id
  left join public.shakh_store_locations ssl on ssl.singleton = true and o.merchant_id is null
  where o.id = p_order_id
    and o.status in ('assigned','picked_up');
end;
$function$;

revoke all on function public.get_order_route_map(uuid) from public, anon;
grant execute on function public.get_order_route_map(uuid) to authenticated;
