-- Share exact shop and customer route pins only with authenticated order participants.
-- Also expose a merchant-only lookup so each store owner can save and verify its own GPS pin.

create or replace function public.merchant_get_shop_location()
returns table (
  merchant_id uuid,
  business_name text,
  shop_latitude double precision,
  shop_longitude double precision,
  accuracy_m double precision,
  captured_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_role public.app_role;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_user_id
    and p.is_active = true;

  if v_role not in ('supermarket','restaurant','butcher_poultry','grocery') then
    raise exception 'Only an active merchant account can read its shop location';
  end if;

  if not exists (
    select 1
    from public.merchant_profiles mp
    where mp.user_id = v_user_id
      and mp.approval_status = 'approved'
      and mp.merchant_type = v_role
  ) then
    raise exception 'An approved merchant account is required';
  end if;

  return query
  select
    mp.id,
    mp.business_name,
    msl.shop_latitude,
    msl.shop_longitude,
    msl.shop_location_accuracy_m,
    msl.captured_at,
    msl.updated_at
  from public.merchant_profiles mp
  left join public.merchant_shop_locations msl on msl.merchant_id = mp.id
  where mp.user_id = v_user_id
    and mp.approval_status = 'approved'
    and mp.merchant_type = v_role
  order by mp.created_at asc
  limit 1;
end;
$function$;

revoke all on function public.merchant_get_shop_location() from public, anon;
grant execute on function public.merchant_get_shop_location() to authenticated;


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
    select 1
    from public.profiles p
    where p.id = v_user_id
      and p.is_active = true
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
          select 1
          from public.merchant_profiles mp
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
    coalesce(mp.business_name, case when o.merchant_id is null then 'SHAKH STORE' else 'دوکان' end),
    mp.address,
    msl.shop_latitude,
    msl.shop_longitude,
    o.delivery_address,
    o.delivery_latitude,
    o.delivery_longitude
  from public.orders o
  left join public.merchant_profiles mp on mp.id = o.merchant_id
  left join public.merchant_shop_locations msl on msl.merchant_id = o.merchant_id
  where o.id = p_order_id
    and o.status in ('assigned','picked_up');
end;
$function$;

revoke all on function public.get_order_route_map(uuid) from public, anon;
grant execute on function public.get_order_route_map(uuid) to authenticated;
