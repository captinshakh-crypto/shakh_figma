-- Give an active captain access to the GPS endpoints for their own assigned delivery only.
-- Shop GPS remains protected by its existing row-level security policy.
create or replace function public.captain_get_order_route(p_order_id uuid)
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
      and p.role = 'captain'
      and p.is_active = true
  ) then
    raise exception 'An active captain account is required';
  end if;

  return query
  select
    o.id,
    o.status,
    mp.business_name,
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
    and o.captain_user_id = v_user_id
    and o.status in ('assigned', 'picked_up');
end;
$function$;

revoke all on function public.captain_get_order_route(uuid) from public, anon;
grant execute on function public.captain_get_order_route(uuid) to authenticated;
