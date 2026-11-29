-- Safe service-zone deletion: preserve order history and concentric ring coverage.

create or replace function public.admin_delete_service_zone(p_zone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_zone public.service_zones%rowtype;
begin
  if not public.is_super_admin() then
    raise exception 'Super admin only';
  end if;

  -- Serialize circular-zone deletion with circular-zone creation and updates.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shakh-circular-delivery-zones', 0)
  );

  select z.*
  into v_zone
  from public.service_zones z
  where z.id = p_zone_id
  for update;

  if not found then
    raise exception 'Service zone not found';
  end if;

  -- Orders retain their service-zone foreign key for historical accounting.
  if exists (
    select 1
    from public.orders o
    where o.service_zone_id = p_zone_id
  ) then
    raise exception 'Zone is linked to existing orders. Deactivate it instead to preserve order history';
  end if;

  -- Do not leave merchant delivery-area arrays pointing at a deleted zone.
  if exists (
    select 1
    from public.merchant_profiles m
    where p_zone_id = any(coalesce(m.service_zone_ids, array[]::uuid[]))
  ) then
    raise exception 'Zone is assigned to one or more merchants. Remove those assignments before deleting it';
  end if;

  -- Removing an inner ring would expand the next ring into that deleted area.
  -- Only the outermost circular ring can be removed safely.
  if v_zone.zone_type = 'circle' and exists (
    select 1
    from public.service_zones later
    where later.zone_type = 'circle'
      and later.circle_ring_order > v_zone.circle_ring_order
  ) then
    raise exception 'Only the outermost circular zone can be deleted. Remove outer rings first or deactivate this zone';
  end if;

  delete from public.service_zones
  where id = p_zone_id;

  insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'delete_service_zone',
    'service_zone',
    v_zone.id,
    pg_catalog.jsonb_build_object(
      'name', v_zone.name,
      'zone_type', v_zone.zone_type,
      'delivery_fee_iqd', v_zone.delivery_fee_iqd,
      'shakh_delivery_share_iqd', v_zone.shakh_delivery_share_iqd,
      'captain_delivery_share_iqd', v_zone.captain_delivery_share_iqd,
      'is_active', v_zone.is_active,
      'circle_ring_order', v_zone.circle_ring_order,
      'circle_outer_radius_m', v_zone.circle_outer_radius_m
    )
  );
end;
$function$;

revoke all on function public.admin_delete_service_zone(uuid) from public, anon;
grant execute on function public.admin_delete_service_zone(uuid) to authenticated;

-- Force deletes through the audited RPC instead of direct table deletion.
drop policy if exists zones_admin_delete on public.service_zones;
