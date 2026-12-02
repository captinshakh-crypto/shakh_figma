
-- Merchant sales charts and private shop GPS origins.
-- Version: 20261201125023
create table if not exists public.merchant_shop_locations (
  merchant_id uuid primary key references public.merchant_profiles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  shop_latitude double precision not null check (shop_latitude between -90 and 90),
  shop_longitude double precision not null check (shop_longitude between -180 and 180),
  shop_location_accuracy_m double precision check (
    shop_location_accuracy_m is null or shop_location_accuracy_m between 0 and 100000
  ),
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.merchant_shop_locations is
  'Private GPS coordinates for a merchant shop. Readable only by its owner and super admins; changes are validated by merchant_save_shop_location.';
alter table public.merchant_shop_locations enable row level security;
revoke all on table public.merchant_shop_locations from anon, authenticated;
grant select on table public.merchant_shop_locations to authenticated;
drop policy if exists merchant_shop_locations_owner_or_admin_read on public.merchant_shop_locations;
create policy merchant_shop_locations_owner_or_admin_read
on public.merchant_shop_locations
for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_super_admin()));

CREATE OR REPLACE FUNCTION public.merchant_save_shop_location(p_latitude double precision, p_longitude double precision, p_accuracy_m double precision DEFAULT NULL::double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_role public.app_role;
  v_merchant_id uuid;
  v_existing public.merchant_shop_locations%rowtype;
  v_has_existing boolean := false;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_latitude is null or p_longitude is null
    or p_latitude not between -90 and 90
    or p_longitude not between -180 and 180 then
    raise exception 'Valid GPS coordinates are required';
  end if;

  if p_accuracy_m is not null and (p_accuracy_m < 0 or p_accuracy_m > 100000) then
    raise exception 'GPS accuracy is invalid';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_user_id and p.is_active = true;

  if v_role not in ('supermarket','restaurant','butcher_poultry','grocery') then
    raise exception 'Only an active merchant account can save a shop location';
  end if;

  select mp.id into v_merchant_id
  from public.merchant_profiles mp
  where mp.user_id = v_user_id
    and mp.approval_status = 'approved'
    and mp.merchant_type = v_role
  order by mp.created_at asc
  limit 1;

  if v_merchant_id is null then
    raise exception 'An approved merchant account is required';
  end if;

  select * into v_existing
  from public.merchant_shop_locations l
  where l.merchant_id = v_merchant_id
  for update;
  v_has_existing := found;

  -- When a shop already has a saved position, do not silently move the
  -- origin while any delivery zone still relies on the old coordinates.
  if v_has_existing and exists (
    select 1 from public.service_zones z
    where z.merchant_id = v_merchant_id
  ) then
    if abs(v_existing.shop_latitude - p_latitude) > 0.0003
      or abs(v_existing.shop_longitude - p_longitude) > 0.0003 then
      raise exception 'Shop GPS is locked because delivery zones already exist. Contact support to relocate the shop safely.';
    end if;
  end if;

  -- Legacy circle zones may predate this GPS record. The first capture must
  -- match the stored center so historical zones are not moved unexpectedly.
  if exists (
    select 1 from public.service_zones z
    where z.merchant_id = v_merchant_id
      and z.zone_type = 'circle'
      and (
        abs(coalesce(z.circle_center_latitude, 999) - p_latitude) > 0.0003
        or abs(coalesce(z.circle_center_longitude, 999) - p_longitude) > 0.0003
      )
  ) then
    raise exception 'GPS must match the existing circular delivery zone center. If the shop has moved, contact support before changing its location.';
  end if;

  -- A legacy polygon setup is accepted only when the physical shop point is
  -- covered by at least one saved delivery polygon.
  if exists (
    select 1 from public.service_zones z
    where z.merchant_id = v_merchant_id and z.zone_type = 'polygon'
  ) and not exists (
    select 1 from public.service_zones z
    where z.merchant_id = v_merchant_id
      and z.zone_type = 'polygon'
      and public.service_zone_contains_point(z.boundary_geojson, p_longitude, p_latitude)
  ) then
    raise exception 'The GPS shop location must be inside at least one existing delivery polygon.';
  end if;

  insert into public.merchant_shop_locations (
    merchant_id, user_id, shop_latitude, shop_longitude,
    shop_location_accuracy_m, captured_at, updated_at
  )
  values (
    v_merchant_id, v_user_id, p_latitude, p_longitude,
    p_accuracy_m, now(), now()
  )
  on conflict (merchant_id) do update
    set user_id = excluded.user_id,
        shop_latitude = excluded.shop_latitude,
        shop_longitude = excluded.shop_longitude,
        shop_location_accuracy_m = excluded.shop_location_accuracy_m,
        captured_at = excluded.captured_at,
        updated_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.merchant_sales_chart(p_period text DEFAULT 'day'::text)
 RETURNS TABLE(bucket_start timestamp with time zone, orders_count bigint, delivered_count bigint, units_sold numeric, sales_iqd bigint, merchant_commission_iqd bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_merchant_id uuid;
  v_role public.app_role;
  v_interval interval;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_period not in ('hour','day','week','month','year') then
    raise exception 'invalid_period';
  end if;

  select public.current_app_role() into v_role;
  select mp.id into v_merchant_id
  from public.merchant_profiles mp
  where mp.user_id = auth.uid()
    and mp.merchant_type = v_role
    and mp.approval_status = 'approved'
  order by mp.created_at asc
  limit 1;

  if v_merchant_id is null then raise exception 'approved_merchant_required'; end if;

  v_interval := case p_period
    when 'hour' then interval '24 hours'
    when 'day' then interval '30 days'
    when 'week' then interval '12 weeks'
    when 'month' then interval '12 months'
    else interval '5 years'
  end;

  return query
  with scoped_orders as (
    select o.id, o.settled_at, o.subtotal_iqd, o.merchant_commission_iqd
    from public.orders o
    where o.merchant_id = v_merchant_id
      and o.status = 'delivered'
      and o.settled_at is not null
      and o.settled_at >= now() - v_interval
  ),
  item_totals as (
    select oi.order_id, sum(oi.quantity)::numeric as units_sold
    from public.order_items oi
    join scoped_orders so on so.id = oi.order_id
    group by oi.order_id
  )
  select
    date_trunc(p_period, so.settled_at at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad',
    count(*)::bigint,
    count(*)::bigint,
    coalesce(sum(coalesce(it.units_sold,0)),0)::numeric,
    coalesce(sum(so.subtotal_iqd),0)::bigint,
    coalesce(sum(so.merchant_commission_iqd),0)::bigint
  from scoped_orders so
  left join item_totals it on it.order_id = so.id
  group by 1
  order by 1;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_merchant_sales_summary(p_period text DEFAULT 'day'::text)
 RETURNS TABLE(merchant_id uuid, business_name text, merchant_type text, delivered_orders bigint, units_sold numeric, sales_iqd bigint, merchant_commission_iqd bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_interval interval;
begin
  if not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_period not in ('hour','day','week','month','year') then
    raise exception 'invalid_period';
  end if;

  v_interval := case p_period
    when 'hour' then interval '24 hours'
    when 'day' then interval '30 days'
    when 'week' then interval '12 weeks'
    when 'month' then interval '12 months'
    else interval '5 years'
  end;

  return query
  with scoped_orders as (
    select o.id, o.merchant_id, o.subtotal_iqd, o.merchant_commission_iqd
    from public.orders o
    where o.status = 'delivered'
      and o.settled_at is not null
      and o.settled_at >= now() - v_interval
      and o.merchant_id is not null
  ),
  item_totals as (
    select oi.order_id, sum(oi.quantity)::numeric as units_sold
    from public.order_items oi
    join scoped_orders so on so.id = oi.order_id
    group by oi.order_id
  )
  select
    mp.id,
    mp.business_name,
    mp.merchant_type::text,
    count(so.id)::bigint,
    coalesce(sum(coalesce(it.units_sold,0)),0)::numeric,
    coalesce(sum(so.subtotal_iqd),0)::bigint,
    coalesce(sum(so.merchant_commission_iqd),0)::bigint
  from public.merchant_profiles mp
  left join scoped_orders so on so.merchant_id = mp.id
  left join item_totals it on it.order_id = so.id
  where mp.approval_status = 'approved'
  group by mp.id, mp.business_name, mp.merchant_type
  order by mp.business_name;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_sales_chart(p_period text DEFAULT 'day'::text)
 RETURNS TABLE(bucket_start timestamp with time zone, orders_count bigint, delivered_count bigint, sales_iqd bigint, product_commission_iqd bigint, delivery_platform_iqd bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_interval interval;
begin
  if not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_period not in ('hour','day','week','month','year') then
    raise exception 'invalid_period';
  end if;

  v_interval := case p_period
    when 'hour' then interval '24 hours'
    when 'day' then interval '30 days'
    when 'week' then interval '12 weeks'
    when 'month' then interval '12 months'
    else interval '5 years'
  end;

  return query
  select
    date_trunc(p_period, o.settled_at at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad',
    count(*)::bigint,
    count(*) filter (where o.status = 'delivered')::bigint,
    coalesce(sum(o.subtotal_iqd),0)::bigint,
    coalesce(sum(o.merchant_commission_iqd),0)::bigint,
    coalesce(sum(o.platform_delivery_share_iqd),0)::bigint
  from public.orders o
  where o.status = 'delivered'
    and o.settled_at is not null
    and o.settled_at >= now() - v_interval
  group by 1
  order by 1;
end;
$function$;

CREATE OR REPLACE FUNCTION public.merchant_save_service_zone_circle(p_zone_id uuid DEFAULT NULL::uuid, p_name text DEFAULT NULL::text, p_description text DEFAULT NULL::text, p_delivery_fee_iqd bigint DEFAULT NULL::bigint, p_is_active boolean DEFAULT true, p_center_latitude double precision DEFAULT NULL::double precision, p_center_longitude double precision DEFAULT NULL::double precision, p_outer_radius_m integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_merchant_id uuid;
  v_user_id uuid := auth.uid();
  v_role public.app_role;
  v_shop_lat double precision;
  v_shop_lon double precision;
  v_zone_id uuid;
  v_existing public.service_zones%rowtype;
  v_ring_order integer;
  v_inner_radius_m integer;
  v_other_count integer;
  v_existing_center_lat double precision;
  v_existing_center_lon double precision;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  select public.current_app_role() into v_role;

  select mp.id into v_merchant_id
  from public.merchant_profiles mp
  where mp.user_id=v_user_id
    and mp.approval_status='approved'
    and mp.merchant_type=v_role
  order by mp.created_at asc limit 1;
  if v_merchant_id is null then raise exception 'An approved merchant account is required'; end if;

  select l.shop_latitude,l.shop_longitude into v_shop_lat,v_shop_lon
  from public.merchant_shop_locations l
  where l.merchant_id=v_merchant_id and l.user_id=v_user_id;
  if v_shop_lat is null or v_shop_lon is null then
    raise exception 'Capture and save the shop GPS location before creating delivery zones';
  end if;
  if p_center_latitude is null or p_center_longitude is null
     or abs(p_center_latitude-v_shop_lat)>0.0003
     or abs(p_center_longitude-v_shop_lon)>0.0003 then
    raise exception 'Delivery zone center must match the saved shop GPS location';
  end if;
  p_center_latitude := v_shop_lat;
  p_center_longitude := v_shop_lon;

  if nullif(trim(coalesce(p_name,'')),'') is null or length(trim(p_name))>120 then
    raise exception 'Zone name is required and must be at most 120 characters';
  end if;
  if p_description is not null and length(trim(p_description))>500 then raise exception 'Zone description is too long'; end if;
  if p_delivery_fee_iqd is null or p_delivery_fee_iqd<0 then raise exception 'Delivery fee must be zero or greater'; end if;
  if p_is_active is null then raise exception 'Zone active status is required'; end if;
  if p_outer_radius_m is null or p_outer_radius_m<1 or p_outer_radius_m>100000 then
    raise exception 'Outer radius must be between 1 and 100000 meters';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shakh-circular-delivery-zones:'||v_merchant_id::text,0)
  );

  if p_zone_id is not null then
    select * into v_existing from public.service_zones
    where id=p_zone_id and merchant_id=v_merchant_id for update;
    if not found then raise exception 'Merchant service zone not found'; end if;
    if v_existing.zone_type='circle' then v_ring_order:=v_existing.circle_ring_order; end if;
  end if;

  select count(*) into v_other_count
  from public.service_zones z
  where z.merchant_id=v_merchant_id and z.zone_type='circle' and z.id is distinct from p_zone_id;

  if v_other_count>0 then
    select z.circle_center_latitude,z.circle_center_longitude
    into v_existing_center_lat,v_existing_center_lon
    from public.service_zones z
    where z.merchant_id=v_merchant_id and z.zone_type='circle' and z.id is distinct from p_zone_id
    order by z.circle_ring_order limit 1;
    if abs(v_existing_center_lat-v_shop_lat)>0.0003
       or abs(v_existing_center_lon-v_shop_lon)>0.0003 then
      raise exception 'Existing circular zones are not centered on the saved shop GPS location';
    end if;
  end if;

  if v_ring_order is null then
    select coalesce(max(circle_ring_order),0)+1 into v_ring_order
    from public.service_zones where merchant_id=v_merchant_id and zone_type='circle';
  end if;

  select coalesce(max(circle_outer_radius_m),0)::integer into v_inner_radius_m
  from public.service_zones
  where merchant_id=v_merchant_id and zone_type='circle' and circle_ring_order<v_ring_order;

  if p_outer_radius_m<=v_inner_radius_m then
    raise exception 'The outer radius must be greater than the previous circular zone end (% meters)',v_inner_radius_m;
  end if;
  if exists(
    select 1 from public.service_zones later
    where later.merchant_id=v_merchant_id and later.zone_type='circle'
      and later.circle_ring_order>v_ring_order and later.circle_outer_radius_m<=p_outer_radius_m
  ) then raise exception 'This radius would cross the next circular zone boundary'; end if;

  if p_zone_id is null then
    insert into public.service_zones(
      merchant_id,name,description,delivery_fee_iqd,shakh_delivery_share_iqd,
      captain_delivery_share_iqd,is_active,boundary_geojson,zone_type,
      circle_center_latitude,circle_center_longitude,circle_outer_radius_m,circle_ring_order
    )
    values(
      v_merchant_id,trim(p_name),nullif(trim(coalesce(p_description,'')),''),p_delivery_fee_iqd,
      0,p_delivery_fee_iqd,p_is_active,null,'circle',
      v_shop_lat,v_shop_lon,p_outer_radius_m,v_ring_order
    ) returning id into v_zone_id;
  else
    update public.service_zones
    set name=trim(p_name),description=nullif(trim(coalesce(p_description,'')),''),
      delivery_fee_iqd=p_delivery_fee_iqd,shakh_delivery_share_iqd=0,
      captain_delivery_share_iqd=p_delivery_fee_iqd,is_active=p_is_active,
      boundary_geojson=null,zone_type='circle',circle_center_latitude=v_shop_lat,
      circle_center_longitude=v_shop_lon,circle_outer_radius_m=p_outer_radius_m,
      circle_ring_order=v_ring_order
    where id=p_zone_id and merchant_id=v_merchant_id returning id into v_zone_id;
    if v_zone_id is null then raise exception 'Merchant service zone not found'; end if;
  end if;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(v_user_id,case when p_zone_id is null then 'merchant_create_circular_service_zone' else 'merchant_update_circular_service_zone' end,
    'service_zone',v_zone_id,jsonb_build_object(
      'merchant_id',v_merchant_id,'name',trim(p_name),'zone_type','circle',
      'circle_inner_radius_m',v_inner_radius_m,'circle_outer_radius_m',p_outer_radius_m,
      'circle_ring_order',v_ring_order,'delivery_fee_iqd',p_delivery_fee_iqd,'is_active',p_is_active
    ));
  return v_zone_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.merchant_save_service_zone(p_zone_id uuid DEFAULT NULL::uuid, p_name text DEFAULT NULL::text, p_description text DEFAULT NULL::text, p_delivery_fee_iqd bigint DEFAULT NULL::bigint, p_is_active boolean DEFAULT true, p_boundary_geojson jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_merchant_id uuid;
  v_user_id uuid := auth.uid();
  v_role public.app_role;
  v_shop_lat double precision;
  v_shop_lon double precision;
  v_zone_id uuid;
  v_ring jsonb;
  v_point jsonb;
  v_count integer;
  v_first jsonb;
  v_last jsonb;
  v_x double precision;
  v_y double precision;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  select public.current_app_role() into v_role;

  select mp.id into v_merchant_id
  from public.merchant_profiles mp
  where mp.user_id=v_user_id
    and mp.approval_status='approved'
    and mp.merchant_type=v_role
  order by mp.created_at asc limit 1;
  if v_merchant_id is null then raise exception 'An approved merchant account is required'; end if;

  select l.shop_latitude,l.shop_longitude into v_shop_lat,v_shop_lon
  from public.merchant_shop_locations l
  where l.merchant_id=v_merchant_id and l.user_id=v_user_id;
  if v_shop_lat is null or v_shop_lon is null then
    raise exception 'Capture and save the shop GPS location before creating delivery zones';
  end if;

  if nullif(trim(coalesce(p_name,'')),'') is null or length(trim(p_name))>120 then
    raise exception 'Zone name is required and must be at most 120 characters';
  end if;
  if p_description is not null and length(trim(p_description))>500 then raise exception 'Zone description is too long'; end if;
  if p_delivery_fee_iqd is null or p_delivery_fee_iqd<0 then raise exception 'Delivery fee must be zero or greater'; end if;
  if p_is_active is null then raise exception 'Zone active status is required'; end if;

  if p_boundary_geojson is null
     or p_boundary_geojson->>'type'<>'Polygon'
     or pg_catalog.jsonb_typeof(p_boundary_geojson->'coordinates')<>'array'
     or pg_catalog.jsonb_array_length(p_boundary_geojson->'coordinates')<>1 then
    raise exception 'A valid polygon boundary is required';
  end if;
  v_ring:=p_boundary_geojson->'coordinates'->0;
  if pg_catalog.jsonb_typeof(v_ring)<>'array' then raise exception 'Invalid polygon coordinate ring'; end if;
  v_count:=pg_catalog.jsonb_array_length(v_ring);
  if v_count<4 or v_count>1000 then raise exception 'A boundary needs at least three points and no more than 999 vertices'; end if;
  v_first:=v_ring->0;
  v_last:=v_ring->(v_count-1);
  if pg_catalog.jsonb_typeof(v_first)<>'array' or pg_catalog.jsonb_typeof(v_last)<>'array'
     or pg_catalog.jsonb_array_length(v_first)<>2 or pg_catalog.jsonb_array_length(v_last)<>2
     or v_first->>0<>v_last->>0 or v_first->>1<>v_last->>1 then
    raise exception 'The polygon must be closed by returning to the first point';
  end if;
  for v_point in select value from pg_catalog.jsonb_array_elements(v_ring) loop
    if pg_catalog.jsonb_typeof(v_point)<>'array' or pg_catalog.jsonb_array_length(v_point)<>2
       or pg_catalog.jsonb_typeof(v_point->0)<>'number' or pg_catalog.jsonb_typeof(v_point->1)<>'number' then
      raise exception 'Invalid polygon vertex';
    end if;
    v_x:=(v_point->>0)::double precision;
    v_y:=(v_point->>1)::double precision;
    if v_x not between -180 and 180 or v_y not between -90 and 90 then raise exception 'Polygon vertex is outside valid GPS coordinates'; end if;
  end loop;

  if not public.service_zone_contains_point(p_boundary_geojson,v_shop_lon,v_shop_lat) then
    raise exception 'The delivery polygon must include the saved shop GPS location';
  end if;

  if p_zone_id is null then
    insert into public.service_zones(
      merchant_id,name,description,delivery_fee_iqd,shakh_delivery_share_iqd,
      captain_delivery_share_iqd,is_active,boundary_geojson,zone_type,
      circle_center_latitude,circle_center_longitude,circle_outer_radius_m,circle_ring_order
    )
    values(
      v_merchant_id,trim(p_name),nullif(trim(coalesce(p_description,'')),''),p_delivery_fee_iqd,
      0,p_delivery_fee_iqd,p_is_active,p_boundary_geojson,'polygon',null,null,null,null
    ) returning id into v_zone_id;
  else
    update public.service_zones
    set name=trim(p_name),description=nullif(trim(coalesce(p_description,'')),''),
      delivery_fee_iqd=p_delivery_fee_iqd,shakh_delivery_share_iqd=0,
      captain_delivery_share_iqd=p_delivery_fee_iqd,is_active=p_is_active,
      boundary_geojson=p_boundary_geojson,zone_type='polygon',
      circle_center_latitude=null,circle_center_longitude=null,circle_outer_radius_m=null,circle_ring_order=null
    where id=p_zone_id and merchant_id=v_merchant_id returning id into v_zone_id;
    if v_zone_id is null then raise exception 'Merchant service zone not found'; end if;
  end if;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(v_user_id,case when p_zone_id is null then 'merchant_create_service_zone' else 'merchant_update_service_zone' end,
    'service_zone',v_zone_id,jsonb_build_object(
      'merchant_id',v_merchant_id,'name',trim(p_name),'zone_type','polygon',
      'delivery_fee_iqd',p_delivery_fee_iqd,'is_active',p_is_active,
      'vertex_count',v_count-1
    ));
  return v_zone_id;
end;
$function$;

-- Keep the exact shop GPS writable only through the authenticated, ownership-checked RPC.
revoke all on function public.merchant_save_shop_location(double precision,double precision,double precision) from public, anon;
grant execute on function public.merchant_save_shop_location(double precision,double precision,double precision) to authenticated;
revoke all on function public.merchant_sales_chart(text) from public, anon;
grant execute on function public.merchant_sales_chart(text) to authenticated;
revoke all on function public.admin_merchant_sales_summary(text) from public, anon;
grant execute on function public.admin_merchant_sales_summary(text) to authenticated;
revoke all on function public.admin_sales_chart(text) from public, anon;
grant execute on function public.admin_sales_chart(text) to authenticated;
revoke all on function public.merchant_save_service_zone_circle(uuid,text,text,bigint,boolean,double precision,double precision,integer) from public, anon;
grant execute on function public.merchant_save_service_zone_circle(uuid,text,text,bigint,boolean,double precision,double precision,integer) to authenticated;
revoke all on function public.merchant_save_service_zone(uuid,text,text,bigint,boolean,jsonb) from public, anon;
grant execute on function public.merchant_save_service_zone(uuid,text,text,bigint,boolean,jsonb) to authenticated;
