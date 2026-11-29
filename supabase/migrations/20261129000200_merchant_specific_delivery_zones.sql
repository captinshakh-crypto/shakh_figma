-- Merchant-owned delivery zones with store-captain-only dispatch.
-- Global super-admin zones remain available for stores that have not configured their own zones.

alter table public.service_zones
  add column if not exists merchant_id uuid references public.merchant_profiles(id) on delete restrict;

alter table public.service_zones
  drop constraint if exists service_zones_name_key;

create unique index if not exists service_zones_scoped_name_uidx
  on public.service_zones ((coalesce(merchant_id, '00000000-0000-0000-0000-000000000000'::uuid)), lower(name));

drop index if exists public.service_zones_circle_ring_order_uidx;

create unique index service_zones_circle_ring_order_uidx
  on public.service_zones (
    (coalesce(merchant_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    circle_ring_order
  )
  where zone_type = 'circle';

create index if not exists service_zones_merchant_active_idx
  on public.service_zones(merchant_id, is_active, name);

create index if not exists service_zones_merchant_circle_idx
  on public.service_zones(merchant_id, circle_ring_order, circle_outer_radius_m)
  where zone_type = 'circle';

-- Merchants can read their own inactive zones as well as the active public catalog.
drop policy if exists zones_authenticated_read on public.service_zones;
create policy zones_authenticated_read
on public.service_zones
for select
to authenticated
using (
  is_active = true
  or (select public.is_super_admin())
  or exists (
    select 1
    from public.merchant_profiles mp
    where mp.id = service_zones.merchant_id
      and mp.user_id = (select auth.uid())
  )
);

-- Scope the existing super-admin zone editor to global zones only.
create or replace function public.admin_save_service_zone(
  p_zone_id uuid default null,
  p_name text default null,
  p_description text default null,
  p_delivery_fee_iqd bigint default null,
  p_shakh_share_iqd bigint default null,
  p_captain_share_iqd bigint default null,
  p_is_active boolean default true
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_zone_id uuid;
  v_action text;
begin
  if not public.is_super_admin() then raise exception 'Super admin only'; end if;
  if nullif(trim(coalesce(p_name,'')), '') is null or length(trim(p_name)) > 120 then
    raise exception 'Zone name is required and must be at most 120 characters';
  end if;
  if p_description is not null and length(trim(p_description)) > 500 then
    raise exception 'Zone description is too long';
  end if;
  if p_delivery_fee_iqd is null or p_delivery_fee_iqd < 0
     or p_shakh_share_iqd is null or p_shakh_share_iqd < 0
     or p_captain_share_iqd is null or p_captain_share_iqd < 0 then
    raise exception 'Delivery fee and shares must be zero or greater';
  end if;
  if p_shakh_share_iqd > p_delivery_fee_iqd
     or p_captain_share_iqd <> p_delivery_fee_iqd - p_shakh_share_iqd then
    raise exception 'SHAKH share plus captain share must equal the delivery fee';
  end if;
  if p_is_active is null then raise exception 'Zone active status is required'; end if;

  if p_zone_id is null then
    insert into public.service_zones(
      name, description, delivery_fee_iqd, shakh_delivery_share_iqd,
      captain_delivery_share_iqd, is_active, merchant_id
    )
    values(
      trim(p_name), nullif(trim(coalesce(p_description,'')), ''), p_delivery_fee_iqd,
      p_shakh_share_iqd, p_captain_share_iqd, p_is_active, null
    )
    returning id into v_zone_id;
    v_action := 'create_service_zone';
  else
    update public.service_zones
    set name=trim(p_name),
        description=nullif(trim(coalesce(p_description,'')), ''),
        delivery_fee_iqd=p_delivery_fee_iqd,
        shakh_delivery_share_iqd=p_shakh_share_iqd,
        captain_delivery_share_iqd=p_captain_share_iqd,
        is_active=p_is_active
    where id=p_zone_id and merchant_id is null
    returning id into v_zone_id;
    if v_zone_id is null then raise exception 'Global service zone not found'; end if;
    v_action := 'update_service_zone';
  end if;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),v_action,'service_zone',v_zone_id,jsonb_build_object(
    'name',trim(p_name),'delivery_fee_iqd',p_delivery_fee_iqd,
    'shakh_delivery_share_iqd',p_shakh_share_iqd,
    'captain_delivery_share_iqd',p_captain_share_iqd,
    'is_active',p_is_active
  ));
  return v_zone_id;
end;
$function$;

revoke all on function public.admin_save_service_zone(uuid,text,text,bigint,bigint,bigint,boolean) from public, anon;
grant execute on function public.admin_save_service_zone(uuid,text,text,bigint,bigint,bigint,boolean) to authenticated;

create or replace function public.admin_save_service_zone_circle(
  p_zone_id uuid default null,
  p_name text default null,
  p_description text default null,
  p_delivery_fee_iqd bigint default null,
  p_shakh_share_iqd bigint default null,
  p_captain_share_iqd bigint default null,
  p_is_active boolean default true,
  p_center_latitude double precision default null,
  p_center_longitude double precision default null,
  p_outer_radius_m integer default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_zone_id uuid;
  v_existing public.service_zones%rowtype;
  v_ring_order integer;
  v_inner_radius_m integer;
  v_other_count integer;
  v_existing_center_lat double precision;
  v_existing_center_lon double precision;
begin
  if not public.is_super_admin() then raise exception 'Super admin only'; end if;
  if nullif(trim(coalesce(p_name,'')),'') is null or length(trim(p_name))>120 then
    raise exception 'Zone name is required and must be at most 120 characters';
  end if;
  if p_description is not null and length(trim(p_description))>500 then raise exception 'Zone description is too long'; end if;
  if p_delivery_fee_iqd is null or p_delivery_fee_iqd<0
     or p_shakh_share_iqd is null or p_shakh_share_iqd<0
     or p_captain_share_iqd is null or p_captain_share_iqd<0 then
    raise exception 'Delivery fee and shares must be zero or greater';
  end if;
  if p_shakh_share_iqd>p_delivery_fee_iqd or p_captain_share_iqd<>p_delivery_fee_iqd-p_shakh_share_iqd then
    raise exception 'SHAKH share plus captain share must equal the delivery fee';
  end if;
  if p_is_active is null then raise exception 'Zone active status is required'; end if;
  if p_center_latitude is null or p_center_longitude is null
     or p_center_latitude not between -90 and 90 or p_center_longitude not between -180 and 180 then
    raise exception 'Select the shop center on the map';
  end if;
  if p_outer_radius_m is null or p_outer_radius_m<1 or p_outer_radius_m>100000 then
    raise exception 'Outer radius must be between 1 and 100000 meters';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shakh-circular-delivery-zones:global',0));
  if p_zone_id is not null then
    select * into v_existing from public.service_zones
    where id=p_zone_id and merchant_id is null for update;
    if not found then raise exception 'Global service zone not found'; end if;
    if v_existing.zone_type='circle' then v_ring_order:=v_existing.circle_ring_order; end if;
  end if;

  select count(*) into v_other_count
  from public.service_zones z
  where z.merchant_id is null and z.zone_type='circle' and z.id is distinct from p_zone_id;

  if v_other_count>0 then
    select z.circle_center_latitude,z.circle_center_longitude
    into v_existing_center_lat,v_existing_center_lon
    from public.service_zones z
    where z.merchant_id is null and z.zone_type='circle' and z.id is distinct from p_zone_id
    order by z.circle_ring_order limit 1;
    if abs(v_existing_center_lat-p_center_latitude)>0.0000001
       or abs(v_existing_center_lon-p_center_longitude)>0.0000001 then
      raise exception 'All global circular delivery zones must use the same shop center';
    end if;
  end if;

  if v_ring_order is null then
    select coalesce(max(circle_ring_order),0)+1 into v_ring_order
    from public.service_zones where merchant_id is null and zone_type='circle';
  end if;

  select coalesce(max(circle_outer_radius_m),0)::integer into v_inner_radius_m
  from public.service_zones
  where merchant_id is null and zone_type='circle' and circle_ring_order<v_ring_order;

  if p_outer_radius_m<=v_inner_radius_m then
    raise exception 'The outer radius must be greater than the previous circular zone end (% meters)',v_inner_radius_m;
  end if;
  if exists(
    select 1 from public.service_zones later
    where later.merchant_id is null and later.zone_type='circle'
      and later.circle_ring_order>v_ring_order and later.circle_outer_radius_m<=p_outer_radius_m
  ) then raise exception 'This radius would cross the next circular zone boundary'; end if;

  if p_zone_id is null then
    insert into public.service_zones(
      name,description,delivery_fee_iqd,shakh_delivery_share_iqd,captain_delivery_share_iqd,
      is_active,boundary_geojson,zone_type,circle_center_latitude,circle_center_longitude,
      circle_outer_radius_m,circle_ring_order,merchant_id
    )
    values(
      trim(p_name),nullif(trim(coalesce(p_description,'')),''),p_delivery_fee_iqd,
      p_shakh_share_iqd,p_captain_share_iqd,p_is_active,null,'circle',
      p_center_latitude,p_center_longitude,p_outer_radius_m,v_ring_order,null
    ) returning id into v_zone_id;
  else
    update public.service_zones
    set name=trim(p_name),description=nullif(trim(coalesce(p_description,'')),''),
      delivery_fee_iqd=p_delivery_fee_iqd,shakh_delivery_share_iqd=p_shakh_share_iqd,
      captain_delivery_share_iqd=p_captain_share_iqd,is_active=p_is_active,boundary_geojson=null,
      zone_type='circle',circle_center_latitude=p_center_latitude,circle_center_longitude=p_center_longitude,
      circle_outer_radius_m=p_outer_radius_m,circle_ring_order=v_ring_order
    where id=p_zone_id and merchant_id is null returning id into v_zone_id;
    if v_zone_id is null then raise exception 'Global service zone not found'; end if;
  end if;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),case when p_zone_id is null then 'create_circular_service_zone' else 'update_circular_service_zone' end,
    'service_zone',v_zone_id,jsonb_build_object(
      'name',trim(p_name),'zone_type','circle','circle_inner_radius_m',v_inner_radius_m,
      'circle_outer_radius_m',p_outer_radius_m,'circle_ring_order',v_ring_order,
      'delivery_fee_iqd',p_delivery_fee_iqd,'is_active',p_is_active
    ));
  return v_zone_id;
end;
$function$;

revoke all on function public.admin_save_service_zone_circle(uuid,text,text,bigint,bigint,bigint,boolean,double precision,double precision,integer) from public, anon;
grant execute on function public.admin_save_service_zone_circle(uuid,text,text,bigint,bigint,bigint,boolean,double precision,double precision,integer) to authenticated;

create or replace function public.merchant_save_service_zone(
  p_zone_id uuid default null,
  p_name text default null,
  p_description text default null,
  p_delivery_fee_iqd bigint default null,
  p_is_active boolean default true,
  p_boundary_geojson jsonb default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_merchant_id uuid;
  v_zone_id uuid;
  v_ring jsonb;
  v_point jsonb;
  v_count integer;
  v_first jsonb;
  v_last jsonb;
  v_x double precision;
  v_y double precision;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  select mp.id into v_merchant_id
  from public.merchant_profiles mp
  where mp.user_id=auth.uid()
    and mp.approval_status='approved'
    and mp.merchant_type=public.current_app_role()
  order by mp.created_at asc limit 1;
  if v_merchant_id is null then raise exception 'An approved merchant account is required'; end if;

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
  values(auth.uid(),case when p_zone_id is null then 'merchant_create_service_zone' else 'merchant_update_service_zone' end,
    'service_zone',v_zone_id,jsonb_build_object(
      'merchant_id',v_merchant_id,'name',trim(p_name),'zone_type','polygon',
      'delivery_fee_iqd',p_delivery_fee_iqd,'is_active',p_is_active,
      'vertex_count',v_count-1
    ));
  return v_zone_id;
end;
$function$;

create or replace function public.merchant_save_service_zone_circle(
  p_zone_id uuid default null,
  p_name text default null,
  p_description text default null,
  p_delivery_fee_iqd bigint default null,
  p_is_active boolean default true,
  p_center_latitude double precision default null,
  p_center_longitude double precision default null,
  p_outer_radius_m integer default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_merchant_id uuid;
  v_zone_id uuid;
  v_existing public.service_zones%rowtype;
  v_ring_order integer;
  v_inner_radius_m integer;
  v_other_count integer;
  v_existing_center_lat double precision;
  v_existing_center_lon double precision;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  select mp.id into v_merchant_id
  from public.merchant_profiles mp
  where mp.user_id=auth.uid()
    and mp.approval_status='approved'
    and mp.merchant_type=public.current_app_role()
  order by mp.created_at asc limit 1;
  if v_merchant_id is null then raise exception 'An approved merchant account is required'; end if;

  if nullif(trim(coalesce(p_name,'')),'') is null or length(trim(p_name))>120 then
    raise exception 'Zone name is required and must be at most 120 characters';
  end if;
  if p_description is not null and length(trim(p_description))>500 then raise exception 'Zone description is too long'; end if;
  if p_delivery_fee_iqd is null or p_delivery_fee_iqd<0 then raise exception 'Delivery fee must be zero or greater'; end if;
  if p_is_active is null then raise exception 'Zone active status is required'; end if;
  if p_center_latitude is null or p_center_longitude is null
     or p_center_latitude not between -90 and 90 or p_center_longitude not between -180 and 180 then
    raise exception 'Select the shop center on the map';
  end if;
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
    if abs(v_existing_center_lat-p_center_latitude)>0.0000001
       or abs(v_existing_center_lon-p_center_longitude)>0.0000001 then
      raise exception 'All circular zones for this store must use the same shop center';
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
      p_center_latitude,p_center_longitude,p_outer_radius_m,v_ring_order
    ) returning id into v_zone_id;
  else
    update public.service_zones
    set name=trim(p_name),description=nullif(trim(coalesce(p_description,'')),''),
      delivery_fee_iqd=p_delivery_fee_iqd,shakh_delivery_share_iqd=0,
      captain_delivery_share_iqd=p_delivery_fee_iqd,is_active=p_is_active,
      boundary_geojson=null,zone_type='circle',circle_center_latitude=p_center_latitude,
      circle_center_longitude=p_center_longitude,circle_outer_radius_m=p_outer_radius_m,
      circle_ring_order=v_ring_order
    where id=p_zone_id and merchant_id=v_merchant_id returning id into v_zone_id;
    if v_zone_id is null then raise exception 'Merchant service zone not found'; end if;
  end if;

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),case when p_zone_id is null then 'merchant_create_circular_service_zone' else 'merchant_update_circular_service_zone' end,
    'service_zone',v_zone_id,jsonb_build_object(
      'merchant_id',v_merchant_id,'name',trim(p_name),'zone_type','circle',
      'circle_inner_radius_m',v_inner_radius_m,'circle_outer_radius_m',p_outer_radius_m,
      'circle_ring_order',v_ring_order,'delivery_fee_iqd',p_delivery_fee_iqd,'is_active',p_is_active
    ));
  return v_zone_id;
end;
$function$;

create or replace function public.merchant_set_service_zone_active(p_zone_id uuid,p_is_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_merchant_id uuid;
  v_zone public.service_zones%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_is_active is null then raise exception 'Zone status is required'; end if;
  select mp.id into v_merchant_id from public.merchant_profiles mp
  where mp.user_id=auth.uid() and mp.approval_status='approved'
    and mp.merchant_type=public.current_app_role()
  order by mp.created_at asc limit 1;
  if v_merchant_id is null then raise exception 'An approved merchant account is required'; end if;

  select * into v_zone from public.service_zones
  where id=p_zone_id and merchant_id=v_merchant_id for update;
  if not found then raise exception 'Merchant service zone not found'; end if;

  update public.service_zones set is_active=p_is_active where id=p_zone_id;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),case when p_is_active then 'merchant_activate_service_zone' else 'merchant_deactivate_service_zone' end,
    'service_zone',p_zone_id,jsonb_build_object('merchant_id',v_merchant_id,'name',v_zone.name,'is_active',p_is_active));
end;
$function$;

create or replace function public.merchant_delete_service_zone(p_zone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_merchant_id uuid;
  v_zone public.service_zones%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select mp.id into v_merchant_id from public.merchant_profiles mp
  where mp.user_id=auth.uid() and mp.approval_status='approved'
    and mp.merchant_type=public.current_app_role()
  order by mp.created_at asc limit 1;
  if v_merchant_id is null then raise exception 'An approved merchant account is required'; end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shakh-circular-delivery-zones:'||v_merchant_id::text,0)
  );
  select * into v_zone from public.service_zones
  where id=p_zone_id and merchant_id=v_merchant_id for update;
  if not found then raise exception 'Merchant service zone not found'; end if;

  if exists(select 1 from public.orders o where o.service_zone_id=p_zone_id) then
    raise exception 'This zone is linked to existing orders; deactivate it to preserve order history';
  end if;
  if exists(select 1 from public.merchant_profiles mp where p_zone_id=any(coalesce(mp.service_zone_ids,array[]::uuid[]))) then
    raise exception 'This zone is assigned in a store delivery list; remove the assignment before deleting it';
  end if;
  if v_zone.zone_type='circle' and exists(
    select 1 from public.service_zones later
    where later.merchant_id=v_merchant_id and later.zone_type='circle'
      and later.circle_ring_order>v_zone.circle_ring_order
  ) then
    raise exception 'Only the outermost circular zone can be deleted; remove outer rings first or deactivate this zone';
  end if;

  delete from public.service_zones where id=p_zone_id and merchant_id=v_merchant_id;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),'merchant_delete_service_zone','service_zone',v_zone.id,jsonb_build_object(
    'merchant_id',v_merchant_id,'name',v_zone.name,'zone_type',v_zone.zone_type,
    'delivery_fee_iqd',v_zone.delivery_fee_iqd,'circle_ring_order',v_zone.circle_ring_order
  ));
end;
$function$;

revoke all on function public.merchant_save_service_zone(uuid,text,text,bigint,boolean,jsonb) from public, anon;
revoke all on function public.merchant_save_service_zone_circle(uuid,text,text,bigint,boolean,double precision,double precision,integer) from public, anon;
revoke all on function public.merchant_set_service_zone_active(uuid,boolean) from public, anon;
revoke all on function public.merchant_delete_service_zone(uuid) from public, anon;
grant execute on function public.merchant_save_service_zone(uuid,text,text,bigint,boolean,jsonb) to authenticated;
grant execute on function public.merchant_save_service_zone_circle(uuid,text,text,bigint,boolean,double precision,double precision,integer) to authenticated;
grant execute on function public.merchant_set_service_zone_active(uuid,boolean) to authenticated;
grant execute on function public.merchant_delete_service_zone(uuid) to authenticated;

create or replace function public.snapshot_order_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_zone public.service_zones%rowtype;
begin
  select z.* into v_zone
  from public.service_zones z
  where z.id=new.service_zone_id
    and z.is_active=true
    and (z.merchant_id is null or z.merchant_id=new.merchant_id);

  if not found then
    raise exception 'Delivery zone is unavailable for this store';
  end if;

  new.delivery_fee_iqd:=v_zone.delivery_fee_iqd;
  new.platform_delivery_share_iqd:=0;
  new.captain_delivery_share_iqd:=v_zone.delivery_fee_iqd;
  new.merchant_commission_rate_bps:=0;
  new.merchant_commission_iqd:=coalesce(new.merchant_commission_iqd,0);
  return new;
end;
$function$;

create or replace function public.admin_assign_captain(p_order_id uuid,p_captain_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_type public.captain_type;
  v_merchant_id uuid;
  v_zone_merchant_id uuid;
  v_commission bigint;
  v_captain_share bigint;
  v_rows integer;
begin
  if not public.is_super_admin() then raise exception 'Super admin only'; end if;

  select cp.captain_type,cp.merchant_id into v_type,v_merchant_id
  from public.captain_profiles cp join public.profiles p on p.id=cp.user_id
  where cp.user_id=p_captain_user_id and cp.is_active=true
    and p.role='captain' and p.is_active=true;
  if not found then raise exception 'Captain account is not active or has no approved captain type'; end if;

  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status<>'ready_for_pickup' then raise exception 'Order must be ready for pickup before captain assignment'; end if;
  if v_order.captain_user_id is not null then raise exception 'A captain is already assigned to this order'; end if;

  select z.merchant_id into v_zone_merchant_id
  from public.service_zones z where z.id=v_order.service_zone_id;
  if v_zone_merchant_id is not null then
    if v_type<>'merchant' or v_merchant_id is distinct from v_zone_merchant_id
       or v_merchant_id is distinct from v_order.merchant_id then
      raise exception 'This delivery zone is restricted to the selected store captain';
    end if;
  elsif v_type='merchant' and v_merchant_id is distinct from v_order.merchant_id then
    raise exception 'This captain is restricted to a different store';
  end if;

  v_commission:=round(v_order.delivery_fee_iqd*0.20)::bigint;
  v_captain_share:=v_order.delivery_fee_iqd-v_commission;
  insert into public.wallets(user_id,balance_iqd) values(p_captain_user_id,0) on conflict(user_id) do nothing;
  update public.wallets set balance_iqd=balance_iqd-v_commission,updated_at=now()
  where user_id=p_captain_user_id and balance_iqd>=v_commission;
  get diagnostics v_rows=row_count;
  if v_rows<>1 then raise exception 'Captain wallet must have the required delivery commission before assignment'; end if;

  insert into public.wallet_ledger(wallet_user_id,entry_type,amount_iqd,direction,reference_type,reference_id,idempotency_key,note,created_by)
  values(p_captain_user_id,'platform_delivery_share',v_commission,'debit','captain_delivery_commission',v_order.id,
    'captain-delivery-commission:'||v_order.id::text,'Prepaid 20 percent commission from delivery fee',auth.uid());

  update public.orders set captain_user_id=p_captain_user_id,status='assigned',
    platform_delivery_share_iqd=v_commission,captain_delivery_share_iqd=v_captain_share where id=p_order_id;
  delete from public.order_live_locations where order_id=p_order_id;
  insert into public.order_status_history(order_id,from_status,to_status,changed_by,actor_role,note)
  values(p_order_id,'ready_for_pickup','assigned',auth.uid(),'super_admin','Captain assigned; 20 percent delivery commission prepaid');
  insert into public.notifications(user_id,title,body,kind)
  values(p_captain_user_id,'گەیاندنی نوێت هەیە','داواکارییەکی نوێت بۆ گەیاندن دیاریکرا؛ ٢٠٪ کۆمسیۆن پێشەکی لە جزدان کەمکرایەوە.','delivery_assigned');
  insert into public.notifications(user_id,title,body,kind)
  values(v_order.customer_id,'کاپتن دیاریکرا','کاپتن بۆ گەیاندنی داواکارییەکەت دیاریکرا.','captain_assigned');
end;
$function$;

create or replace function public.claim_available_delivery(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_order public.orders%rowtype;
  v_type public.captain_type;
  v_merchant_id uuid;
  v_zone_merchant_id uuid;
  v_commission bigint;
  v_captain_share bigint;
  v_rows integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select cp.captain_type,cp.merchant_id into v_type,v_merchant_id
  from public.captain_profiles cp
  join public.profiles p on p.id=cp.user_id
  where cp.user_id=v_user and cp.is_active=true
    and p.role='captain' and p.is_active=true;
  if not found then raise exception 'Active captain account required'; end if;

  select * into v_order from public.orders
  where id=p_order_id for update;
  if not found then raise exception 'Delivery order not found'; end if;
  if v_order.status<>'ready_for_pickup' or v_order.captain_user_id is not null then
    raise exception 'This delivery is no longer available';
  end if;

  select z.merchant_id into v_zone_merchant_id
  from public.service_zones z where z.id=v_order.service_zone_id;

  if v_zone_merchant_id is not null then
    if v_type<>'merchant'
       or v_merchant_id is distinct from v_zone_merchant_id
       or v_merchant_id is distinct from v_order.merchant_id then
      raise exception 'This delivery zone is restricted to the selected store captain';
    end if;
  elsif v_type='merchant' and v_merchant_id is distinct from v_order.merchant_id then
    raise exception 'This delivery belongs to another store';
  end if;

  v_commission:=round(v_order.delivery_fee_iqd*0.20)::bigint;
  v_captain_share:=v_order.delivery_fee_iqd-v_commission;

  insert into public.wallets(user_id,balance_iqd)
  values(v_user,0) on conflict(user_id) do nothing;

  update public.wallets
  set balance_iqd=balance_iqd-v_commission,updated_at=now()
  where user_id=v_user and balance_iqd>=v_commission;
  get diagnostics v_rows=row_count;
  if v_rows<>1 then
    raise exception 'Your wallet does not have enough balance for the 20 percent delivery commission';
  end if;

  insert into public.wallet_ledger(wallet_user_id,entry_type,amount_iqd,direction,reference_type,reference_id,idempotency_key,note,created_by)
  values(v_user,'platform_delivery_share',v_commission,'debit','captain_delivery_commission',v_order.id,
    'captain-delivery-commission:'||v_order.id::text,'Prepaid 20 percent commission from delivery fee',v_user);

  update public.orders
  set captain_user_id=v_user,status='assigned',
      platform_delivery_share_iqd=v_commission,
      captain_delivery_share_iqd=v_captain_share
  where id=v_order.id;

  delete from public.order_live_locations where order_id=v_order.id;
  insert into public.order_status_history(order_id,from_status,to_status,changed_by,actor_role,note)
  values(v_order.id,'ready_for_pickup','assigned',v_user,'captain','Captain claimed available delivery; 20 percent commission prepaid');

  insert into public.notifications(user_id,title,body,kind)
  values(v_order.customer_id,'کاپتن دیاریکرا','کاپتنێک گەیاندنی داواکارییەکەت وەرگرت.','captain_assigned');
end;
$function$;

revoke all on function public.claim_available_delivery(uuid) from public,anon;
grant execute on function public.claim_available_delivery(uuid) to authenticated;

create or replace function public.create_multi_store_orders_with_location_v2(
  p_groups jsonb,
  p_delivery_address text,
  p_delivery_phone text,
  p_delivery_notes text default null,
  p_reward_campaign_id uuid default null,
  p_idempotency_key text default null,
  p_delivery_latitude double precision default null,
  p_delivery_longitude double precision default null
) returns uuid[]
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_group jsonb;
  v_merchant_id uuid;
  v_merchant_text text;
  v_zone_id uuid;
  v_zone public.service_zones%rowtype;
  v_inner_radius_m integer;
  v_order_id uuid;
  v_order_ids uuid[]:=array[]::uuid[];
  v_seen_merchants uuid[]:=array[]::uuid[];
  v_seen_shakh_store boolean:=false;
  v_group_key text;
  v_group_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if public.current_app_role() not in ('customer','super_admin') then raise exception 'Only customers can checkout'; end if;
  if (p_delivery_latitude is null)<>(p_delivery_longitude is null) then
    raise exception 'Both delivery coordinates must be supplied together';
  end if;
  if p_delivery_latitude is null or p_delivery_longitude is null then
    raise exception 'Customer GPS location is required to check delivery coverage';
  end if;
  if p_delivery_latitude not between -90 and 90 or p_delivery_longitude not between -180 and 180 then
    raise exception 'Invalid delivery coordinates';
  end if;
  if nullif(trim(coalesce(p_delivery_address,'')),'') is null
     or length(trim(p_delivery_address))<8 or length(trim(p_delivery_address))>500 then
    raise exception 'Enter a complete delivery address (8 to 500 characters)';
  end if;
  if p_delivery_phone is null
     or length(regexp_replace(p_delivery_phone,'[^0-9]','','g'))<7
     or length(regexp_replace(p_delivery_phone,'[^0-9]','','g'))>20
     or p_delivery_phone !~ '^[0-9+()[:space:]-]+$' then
    raise exception 'Enter a valid contact phone number';
  end if;
  if p_delivery_notes is not null and length(trim(p_delivery_notes))>500 then raise exception 'Delivery notes are too long'; end if;
  if p_idempotency_key is null or length(p_idempotency_key)<16 or length(p_idempotency_key)>80 then
    raise exception 'A valid checkout request key is required';
  end if;
  if p_groups is null or pg_catalog.jsonb_typeof(p_groups)<>'array' then raise exception 'Checkout must contain store groups'; end if;
  v_group_count:=pg_catalog.jsonb_array_length(p_groups);
  if v_group_count<1 or v_group_count>2 then raise exception 'One checkout can contain products from one or two stores'; end if;

  if p_reward_campaign_id is not null and not exists(
    select 1 from public.reward_campaigns where id=p_reward_campaign_id and is_active=true
  ) then raise exception 'Referral link is unavailable'; end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(auth.uid()::text||':multi-store:'||p_idempotency_key,0)
  );

  for v_group in
    select value from pg_catalog.jsonb_array_elements(p_groups) with ordinality as g(value,ord)
    order by ord
  loop
    if pg_catalog.jsonb_typeof(v_group)<>'object'
       or pg_catalog.jsonb_typeof(v_group->'items')<>'array'
       or pg_catalog.jsonb_array_length(v_group->'items')=0 then
      raise exception 'Each store must contain at least one product';
    end if;

    v_merchant_text:=v_group->>'merchant_id';
    if v_merchant_text is null then
      v_merchant_id:=null;
      if v_seen_shakh_store then raise exception 'Duplicate store group'; end if;
      v_seen_shakh_store:=true;
    else
      begin v_merchant_id:=v_merchant_text::uuid;
      exception when invalid_text_representation then raise exception 'Invalid store identifier'; end;
      if v_merchant_id=any(v_seen_merchants) then raise exception 'Duplicate store group'; end if;
      v_seen_merchants:=pg_catalog.array_append(v_seen_merchants,v_merchant_id);
    end if;

    begin
      v_zone_id:=nullif(v_group->>'service_zone_id','')::uuid;
    exception when invalid_text_representation then
      raise exception 'Invalid service zone for a store';
    end;
    if v_zone_id is null then raise exception 'Select a delivery zone for every store'; end if;

    select * into v_zone
    from public.service_zones z
    where z.id=v_zone_id and z.is_active=true
      and (
        (v_merchant_id is null and z.merchant_id is null)
        or
        (
          v_merchant_id is not null
          and (
            (
              exists(
                select 1 from public.service_zones own_zone
                where own_zone.merchant_id=v_merchant_id and own_zone.is_active=true
              )
              and z.merchant_id=v_merchant_id
            )
            or
            (
              not exists(
                select 1 from public.service_zones own_zone
                where own_zone.merchant_id=v_merchant_id and own_zone.is_active=true
              )
              and z.merchant_id is null
            )
          )
        )
      );
    if not found then
      raise exception 'The selected delivery zone is not available for this store';
    end if;

    if v_zone.zone_type='circle' then
      select coalesce(max(z.circle_outer_radius_m),0)::integer into v_inner_radius_m
      from public.service_zones z
      where z.merchant_id is not distinct from v_zone.merchant_id
        and z.zone_type='circle'
        and z.circle_ring_order<v_zone.circle_ring_order;
      if not public.service_zone_circle_contains_point(
        v_zone.circle_center_latitude,v_zone.circle_center_longitude,
        v_inner_radius_m,v_zone.circle_outer_radius_m,
        p_delivery_latitude,p_delivery_longitude
      ) then
        raise exception 'Delivery is not available for % at this GPS location',
          coalesce(v_zone.name,'the selected zone');
      end if;
    else
      if v_zone.boundary_geojson is null then
        raise exception 'The selected polygon zone is not configured yet';
      end if;
      if not public.service_zone_contains_point(
        v_zone.boundary_geojson,p_delivery_longitude,p_delivery_latitude
      ) then
        raise exception 'Delivery is not available for % at this GPS location',
          coalesce(v_zone.name,'the selected zone');
      end if;
    end if;

    v_group_key:=p_idempotency_key||':store:'||
      case when v_merchant_id is null then 'shakh' else v_merchant_id::text end;

    v_order_id:=public.create_order_v2(
      v_merchant_id,v_zone_id,v_group->'items',
      p_delivery_address,p_delivery_phone,p_delivery_notes,
      p_reward_campaign_id,0,v_group_key
    );

    update public.orders
    set delivery_latitude=p_delivery_latitude,delivery_longitude=p_delivery_longitude
    where id=v_order_id and customer_id=auth.uid();

    v_order_ids:=pg_catalog.array_append(v_order_ids,v_order_id);
  end loop;

  return v_order_ids;
end;
$function$;

revoke all on function public.create_multi_store_orders_with_location_v2(jsonb,text,text,text,uuid,text,double precision,double precision) from public, anon;
grant execute on function public.create_multi_store_orders_with_location_v2(jsonb,text,text,text,uuid,text,double precision,double precision) to authenticated;

-- Only a store captain may receive an order created in that store's private zone.
drop policy if exists orders_read_participant_admin_or_available_captain on public.orders;
create policy orders_read_participant_admin_or_available_captain
on public.orders
for select
to authenticated
using (
  customer_id=(select auth.uid())
  or captain_user_id=(select auth.uid())
  or (select public.is_super_admin())
  or exists(
    select 1 from public.merchant_profiles m
    where m.id=orders.merchant_id and m.user_id=(select auth.uid())
  )
  or (
    status='ready_for_pickup'
    and captain_user_id is null
    and exists(
      select 1
      from public.captain_profiles cp
      join public.profiles p on p.id=cp.user_id
      where cp.user_id=(select auth.uid())
        and cp.is_active=true and p.role='captain' and p.is_active=true
        and (
          (cp.captain_type='merchant' and cp.merchant_id=orders.merchant_id)
          or (
            cp.captain_type='shakh'
            and not exists(
              select 1 from public.service_zones z
              where z.id=orders.service_zone_id and z.merchant_id is not null
            )
          )
        )
    )
  )
);
