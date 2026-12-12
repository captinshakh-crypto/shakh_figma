-- Allow a merchant captain to serve multiple approved stores.
-- Existing captain_profiles.merchant_id remains as the original/primary store reference
-- for backwards compatibility; the assignment table is the authorization source of truth.

create table public.captain_merchant_assignments (
  captain_user_id uuid not null
    references public.captain_profiles(user_id) on delete cascade,
  merchant_id uuid not null
    references public.merchant_profiles(id) on delete cascade,
  assigned_by uuid
    references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint captain_merchant_assignments_pkey
    primary key (captain_user_id, merchant_id)
);

comment on table public.captain_merchant_assignments is
  'Approved merchant stores a merchant-scoped captain is authorized to serve.';

create index captain_merchant_assignments_merchant_idx
  on public.captain_merchant_assignments(merchant_id, captain_user_id);

create index captain_merchant_assignments_assigned_by_idx
  on public.captain_merchant_assignments(assigned_by);

-- Backfill every existing merchant captain's original store before switching
-- authorization checks to the many-to-many assignment table.
insert into public.captain_merchant_assignments (
  captain_user_id, merchant_id, assigned_by, created_at
)
select cp.user_id, cp.merchant_id, cp.approved_by, coalesce(cp.approved_at, now())
from public.captain_profiles cp
where cp.captain_type = 'merchant'
  and cp.merchant_id is not null
on conflict (captain_user_id, merchant_id) do nothing;

alter table public.captain_merchant_assignments enable row level security;

-- This table is read-only from the Data API. Changes must use the admin RPC below.
revoke all on table public.captain_merchant_assignments from public, anon, authenticated;
grant select on table public.captain_merchant_assignments to authenticated;
grant all on table public.captain_merchant_assignments to service_role;

create policy captain_merchant_assignments_read_related
on public.captain_merchant_assignments
for select to authenticated
using (
  captain_user_id = (select auth.uid())
  or (select public.is_super_admin())
  or exists (
    select 1
    from public.merchant_profiles m
    where m.id = captain_merchant_assignments.merchant_id
      and m.user_id = (select auth.uid())
  )
);

-- A merchant-scoped captain must always retain at least one approved store.
-- Replacing the full set in one transaction prevents partial assignment states.
create or replace function public.admin_update_captain_stores(
  p_captain_user_id uuid,
  p_merchant_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_captain_type public.captain_type;
  v_requested_count integer;
  v_distinct_count integer;
  v_approved_count integer;
  v_previous_ids jsonb;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Super admin only';
  end if;

  if p_captain_user_id is null then
    raise exception 'Captain user is required';
  end if;

  select cp.captain_type
    into v_captain_type
  from public.captain_profiles cp
  join public.profiles p on p.id = cp.user_id
  where cp.user_id = p_captain_user_id
    and cp.is_active = true
    and p.role = 'captain'
    and p.is_active = true
  for update of cp;

  if not found then
    raise exception 'Captain account is not active';
  end if;
  if v_captain_type <> 'merchant' then
    raise exception 'Only merchant-scoped captains can be assigned to stores';
  end if;

  if p_merchant_ids is null or cardinality(p_merchant_ids) = 0 then
    raise exception 'Select at least one approved store for this captain';
  end if;

  select count(*)::integer,
         count(distinct requested.merchant_id)::integer
    into v_requested_count, v_distinct_count
  from unnest(p_merchant_ids) as requested(merchant_id);

  if v_requested_count <> v_distinct_count
     or exists (
       select 1
       from unnest(p_merchant_ids) as requested(merchant_id)
       where requested.merchant_id is null
     ) then
    raise exception 'The store selection contains duplicate or invalid IDs';
  end if;

  select count(*)::integer
    into v_approved_count
  from public.merchant_profiles m
  where m.id = any(p_merchant_ids)
    and m.approval_status = 'approved';

  if v_approved_count <> v_requested_count then
    raise exception 'Every selected store must exist and be approved';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(a.merchant_id order by a.merchant_id),
    '[]'::jsonb
  )
  into v_previous_ids
  from public.captain_merchant_assignments a
  where a.captain_user_id = p_captain_user_id;

  delete from public.captain_merchant_assignments
  where captain_user_id = p_captain_user_id;

  insert into public.captain_merchant_assignments (
    captain_user_id, merchant_id, assigned_by
  )
  select p_captain_user_id, requested.merchant_id, auth.uid()
  from unnest(p_merchant_ids) as requested(merchant_id);

  insert into public.audit_logs (
    actor_user_id, action, entity_type, entity_id, details
  )
  values (
    auth.uid(),
    'admin_update_captain_stores',
    'captain_store_assignments',
    p_captain_user_id,
    pg_catalog.jsonb_build_object(
      'previous_merchant_ids', v_previous_ids,
      'new_merchant_ids', (
        select pg_catalog.jsonb_agg(a.merchant_id order by a.merchant_id)
        from public.captain_merchant_assignments a
        where a.captain_user_id = p_captain_user_id
      )
    )
  );
end;
$function$;

revoke all on function public.admin_update_captain_stores(uuid, uuid[]) from public, anon;
grant execute on function public.admin_update_captain_stores(uuid, uuid[]) to authenticated;

-- Keep existing captain approval behavior, and seed the first store assignment
-- whenever a merchant-scoped captain application is approved.
create or replace function public.review_captain_application(
  p_application_id uuid,
  p_approve boolean,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_app public.captain_applications%rowtype;
  v_old_role public.app_role;
begin
  if not public.is_super_admin() then
    raise exception 'Super admin only';
  end if;

  select *
    into v_app
  from public.captain_applications
  where id = p_application_id
  for update;

  if not found then raise exception 'Captain application not found'; end if;
  if v_app.status <> 'pending' then raise exception 'Application already reviewed'; end if;

  select role
    into v_old_role
  from public.profiles
  where id = v_app.user_id and is_active = true
  for update;

  if not found then raise exception 'Applicant profile is inactive or missing'; end if;

  if p_approve then
    if v_old_role not in ('customer', 'captain') then
      raise exception 'Only an active customer application can be approved';
    end if;

    if v_app.captain_type = 'merchant' and not exists (
      select 1
      from public.merchant_profiles
      where id = v_app.merchant_id and approval_status = 'approved'
    ) then
      raise exception 'The selected store is no longer approved';
    end if;

    update public.profiles
    set role = 'captain', updated_at = now()
    where id = v_app.user_id;

    insert into public.captain_profiles (
      user_id, captain_type, merchant_id, is_active, approved_by, approved_at
    )
    values (
      v_app.user_id, v_app.captain_type, v_app.merchant_id, true, auth.uid(), now()
    )
    on conflict (user_id) do update set
      captain_type = excluded.captain_type,
      merchant_id = excluded.merchant_id,
      is_active = true,
      approved_by = excluded.approved_by,
      approved_at = excluded.approved_at;

    -- An application is a new scope decision. Remove any prior store links,
    -- then add the approved store as the first assignment when applicable.
    delete from public.captain_merchant_assignments
    where captain_user_id = v_app.user_id;

    if v_app.captain_type = 'merchant' then
      insert into public.captain_merchant_assignments (
        captain_user_id, merchant_id, assigned_by
      )
      values (v_app.user_id, v_app.merchant_id, auth.uid());
    end if;
  else
    if v_old_role = 'captain' then
      update public.captain_profiles
      set is_active = false
      where user_id = v_app.user_id;

      update public.profiles
      set role = 'customer', updated_at = now()
      where id = v_app.user_id;
    end if;
  end if;

  update public.captain_applications
  set status = case
        when p_approve then 'approved'::public.record_status
        else 'rejected'::public.record_status
      end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_application_id;

  insert into public.notifications(user_id, title, body, kind)
  values (
    v_app.user_id,
    case
      when p_approve then 'داواکاری کاپتنی تۆ پەسەند کرا'
      else 'داواکاری کاپتنی تۆ ڕەتکرایەوە'
    end,
    case
      when p_approve then
        case
          when v_app.captain_type = 'shakh' then 'تۆ ئێستا کاپتنی شاخیت.'
          else 'تۆ ئێستا کاپتنی تایبەت بە دوکانی هەڵبژێردراویت.'
        end
      else coalesce(
        nullif(trim(p_admin_note), ''),
        'داواکارییەکەت پەسەند نەکرا.'
      )
    end,
    'captain_application_result'
  );

  insert into public.audit_logs (
    actor_user_id, action, entity_type, entity_id, details
  )
  values (
    auth.uid(),
    case
      when p_approve then 'approve_captain_application'
      else 'reject_captain_application'
    end,
    'captain_application',
    v_app.id,
    pg_catalog.jsonb_build_object(
      'user_id', v_app.user_id,
      'captain_type', v_app.captain_type,
      'merchant_id', v_app.merchant_id,
      'previous_role', v_old_role,
      'role_reset_on_rejection', (not p_approve and v_old_role = 'captain')
    )
  );
end;
$function$;

revoke all on function public.review_captain_application(uuid, boolean, text) from public, anon;
grant execute on function public.review_captain_application(uuid, boolean, text) to authenticated;

-- A captain can self-claim an unassigned order only for a currently approved
-- store that appears in their assignment set. Shakh captains remain global,
-- but cannot claim store-private delivery zones.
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
  v_zone_merchant_id uuid;
  v_commission bigint;
  v_captain_share bigint;
  v_rows integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select cp.captain_type
    into v_type
  from public.captain_profiles cp
  join public.profiles p on p.id = cp.user_id
  where cp.user_id = v_user
    and cp.is_active = true
    and p.role = 'captain'
    and p.is_active = true;

  if not found then raise exception 'Active captain account required'; end if;

  select *
    into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then raise exception 'Delivery order not found'; end if;
  if v_order.status <> 'ready_for_pickup' or v_order.captain_user_id is not null then
    raise exception 'This delivery is no longer available';
  end if;

  select z.merchant_id
    into v_zone_merchant_id
  from public.service_zones z
  where z.id = v_order.service_zone_id;

  if v_zone_merchant_id is not null then
    if v_type <> 'merchant'
       or v_order.merchant_id is distinct from v_zone_merchant_id
       or not exists (
         select 1
         from public.captain_merchant_assignments a
         join public.merchant_profiles m on m.id = a.merchant_id
         where a.captain_user_id = v_user
           and a.merchant_id = v_order.merchant_id
           and m.approval_status = 'approved'
       ) then
      raise exception 'This delivery zone is restricted to an assigned store captain';
    end if;
  elsif v_type = 'merchant' and not exists (
    select 1
    from public.captain_merchant_assignments a
    join public.merchant_profiles m on m.id = a.merchant_id
    where a.captain_user_id = v_user
      and a.merchant_id = v_order.merchant_id
      and m.approval_status = 'approved'
  ) then
    raise exception 'This delivery belongs to a store that is not assigned to you';
  end if;

  v_commission := round(v_order.delivery_fee_iqd * 0.20)::bigint;
  v_captain_share := v_order.delivery_fee_iqd - v_commission;

  insert into public.wallets(user_id, balance_iqd)
  values (v_user, 0)
  on conflict (user_id) do nothing;

  update public.wallets
  set balance_iqd = balance_iqd - v_commission,
      updated_at = now()
  where user_id = v_user and balance_iqd >= v_commission;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Your wallet does not have enough balance for the 20 percent delivery commission';
  end if;

  insert into public.wallet_ledger (
    wallet_user_id, entry_type, amount_iqd, direction,
    reference_type, reference_id, idempotency_key, note, created_by
  )
  values (
    v_user, 'platform_delivery_share', v_commission, 'debit',
    'captain_delivery_commission', v_order.id,
    'captain-delivery-commission:' || v_order.id::text,
    'Prepaid 20 percent commission from delivery fee', v_user
  );

  update public.orders
  set captain_user_id = v_user,
      status = 'assigned',
      platform_delivery_share_iqd = v_commission,
      captain_delivery_share_iqd = v_captain_share
  where id = v_order.id;

  delete from public.order_live_locations where order_id = v_order.id;

  insert into public.order_status_history (
    order_id, from_status, to_status, changed_by, actor_role, note
  )
  values (
    v_order.id, 'ready_for_pickup', 'assigned', v_user, 'captain',
    'Captain claimed available delivery; 20 percent commission prepaid'
  );

  insert into public.notifications(user_id, title, body, kind)
  values (
    v_order.customer_id,
    'کاپتن دیاریکرا',
    'کاپتنێک گەیاندنی داواکارییەکەت وەرگرت.',
    'captain_assigned'
  );
end;
$function$;

revoke all on function public.claim_available_delivery(uuid) from public, anon;
grant execute on function public.claim_available_delivery(uuid) to authenticated;

-- Super-admin dispatch uses the same assignment and store-zone checks as self-claim.
create or replace function public.admin_assign_captain(
  p_order_id uuid,
  p_captain_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_type public.captain_type;
  v_zone_merchant_id uuid;
  v_commission bigint;
  v_captain_share bigint;
  v_rows integer;
begin
  if not public.is_super_admin() then raise exception 'Super admin only'; end if;

  select cp.captain_type
    into v_type
  from public.captain_profiles cp
  join public.profiles p on p.id = cp.user_id
  where cp.user_id = p_captain_user_id
    and cp.is_active = true
    and p.role = 'captain'
    and p.is_active = true;

  if not found then
    raise exception 'Captain account is not active or has no approved captain type';
  end if;

  select *
    into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then raise exception 'Order not found'; end if;
  if v_order.status <> 'ready_for_pickup' then
    raise exception 'Order must be ready for pickup before captain assignment';
  end if;
  if v_order.captain_user_id is not null then
    raise exception 'A captain is already assigned to this order';
  end if;

  select z.merchant_id
    into v_zone_merchant_id
  from public.service_zones z
  where z.id = v_order.service_zone_id;

  if v_zone_merchant_id is not null then
    if v_type <> 'merchant'
       or v_order.merchant_id is distinct from v_zone_merchant_id
       or not exists (
         select 1
         from public.captain_merchant_assignments a
         join public.merchant_profiles m on m.id = a.merchant_id
         where a.captain_user_id = p_captain_user_id
           and a.merchant_id = v_order.merchant_id
           and m.approval_status = 'approved'
       ) then
      raise exception 'This delivery zone is restricted to an assigned store captain';
    end if;
  elsif v_type = 'merchant' and not exists (
    select 1
    from public.captain_merchant_assignments a
    join public.merchant_profiles m on m.id = a.merchant_id
    where a.captain_user_id = p_captain_user_id
      and a.merchant_id = v_order.merchant_id
      and m.approval_status = 'approved'
  ) then
    raise exception 'This captain is not assigned to the selected store';
  end if;

  v_commission := round(v_order.delivery_fee_iqd * 0.20)::bigint;
  v_captain_share := v_order.delivery_fee_iqd - v_commission;

  insert into public.wallets(user_id, balance_iqd)
  values (p_captain_user_id, 0)
  on conflict (user_id) do nothing;

  update public.wallets
  set balance_iqd = balance_iqd - v_commission,
      updated_at = now()
  where user_id = p_captain_user_id
    and balance_iqd >= v_commission;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Captain wallet must have the required delivery commission before assignment';
  end if;

  insert into public.wallet_ledger (
    wallet_user_id, entry_type, amount_iqd, direction,
    reference_type, reference_id, idempotency_key, note, created_by
  )
  values (
    p_captain_user_id, 'platform_delivery_share', v_commission, 'debit',
    'captain_delivery_commission', v_order.id,
    'captain-delivery-commission:' || v_order.id::text,
    'Prepaid 20 percent commission from delivery fee', auth.uid()
  );

  update public.orders
  set captain_user_id = p_captain_user_id,
      status = 'assigned',
      platform_delivery_share_iqd = v_commission,
      captain_delivery_share_iqd = v_captain_share
  where id = p_order_id;

  delete from public.order_live_locations where order_id = p_order_id;

  insert into public.order_status_history (
    order_id, from_status, to_status, changed_by, actor_role, note
  )
  values (
    p_order_id, 'ready_for_pickup', 'assigned', auth.uid(), 'super_admin',
    'Captain assigned; 20 percent delivery commission prepaid'
  );

  insert into public.notifications(user_id, title, body, kind)
  values (
    p_captain_user_id,
    'گەیاندنی نوێت هەیە',
    'داواکارییەکی نوێت بۆ گەیاندن دیاریکرا؛ ٢٠٪ کۆمسیۆن پێشەکی لە جزدان کەمکرایەوە.',
    'delivery_assigned'
  );

  insert into public.notifications(user_id, title, body, kind)
  values (
    v_order.customer_id,
    'کاپتن دیاریکرا',
    'کاپتن بۆ گەیاندنی داواکارییەکەت دیاریکرا.',
    'captain_assigned'
  );
end;
$function$;

revoke all on function public.admin_assign_captain(uuid, uuid) from public, anon;
grant execute on function public.admin_assign_captain(uuid, uuid) to authenticated;

-- Merchants can read captain profiles for every store link they own.
drop policy if exists captain_profiles_read_self_admin_store on public.captain_profiles;
create policy captain_profiles_read_self_admin_store
on public.captain_profiles
for select to authenticated
using (
  user_id = (select auth.uid())
  or (select public.is_super_admin())
  or (
    is_active = true
    and exists (
      select 1
      from public.captain_merchant_assignments a
      join public.merchant_profiles m on m.id = a.merchant_id
      where a.captain_user_id = captain_profiles.user_id
        and m.user_id = (select auth.uid())
    )
  )
);

-- Read access to unassigned orders follows the new many-to-many relationship.
drop policy if exists orders_read_participant_admin_or_available_captain on public.orders;
create policy orders_read_participant_admin_or_available_captain
on public.orders
for select to authenticated
using (
  customer_id = (select auth.uid())
  or captain_user_id = (select auth.uid())
  or (select public.is_super_admin())
  or exists (
    select 1
    from public.merchant_profiles m
    where m.id = orders.merchant_id
      and m.user_id = (select auth.uid())
  )
  or (
    status = 'ready_for_pickup'
    and captain_user_id is null
    and exists (
      select 1
      from public.captain_profiles cp
      join public.profiles p on p.id = cp.user_id
      where cp.user_id = (select auth.uid())
        and cp.is_active = true
        and p.role = 'captain'
        and p.is_active = true
        and (
          (
            cp.captain_type = 'shakh'
            and not exists (
              select 1
              from public.service_zones z
              where z.id = orders.service_zone_id
                and z.merchant_id is not null
            )
          )
          or (
            cp.captain_type = 'merchant'
            and exists (
              select 1
              from public.captain_merchant_assignments a
              join public.merchant_profiles m on m.id = a.merchant_id
              where a.captain_user_id = cp.user_id
                and a.merchant_id = orders.merchant_id
                and m.approval_status = 'approved'
            )
            and not exists (
              select 1
              from public.service_zones z
              where z.id = orders.service_zone_id
                and z.merchant_id is not null
                and z.merchant_id is distinct from orders.merchant_id
            )
          )
        )
    )
  )
);

-- The same row visibility must apply to the products in an order before a captain claims it.
drop policy if exists order_items_read_participant on public.order_items;
create policy order_items_read_participant
on public.order_items
for select to authenticated
using (
  exists (
    select 1
    from public.orders o
    where o.id = order_items.order_id
      and (
        o.customer_id = (select auth.uid())
        or o.captain_user_id = (select auth.uid())
        or (select public.is_super_admin())
        or exists (
          select 1
          from public.merchant_profiles m
          where m.id = o.merchant_id
            and m.user_id = (select auth.uid())
        )
        or (
          o.status = 'ready_for_pickup'
          and o.captain_user_id is null
          and exists (
            select 1
            from public.captain_profiles cp
            join public.profiles p on p.id = cp.user_id
            where cp.user_id = (select auth.uid())
              and cp.is_active = true
              and p.role = 'captain'
              and p.is_active = true
              and (
                (
                  cp.captain_type = 'shakh'
                  and not exists (
                    select 1
                    from public.service_zones z
                    where z.id = o.service_zone_id
                      and z.merchant_id is not null
                  )
                )
                or (
                  cp.captain_type = 'merchant'
                  and exists (
                    select 1
                    from public.captain_merchant_assignments a
                    join public.merchant_profiles m on m.id = a.merchant_id
                    where a.captain_user_id = cp.user_id
                      and a.merchant_id = o.merchant_id
                      and m.approval_status = 'approved'
                  )
                  and not exists (
                    select 1
                    from public.service_zones z
                    where z.id = o.service_zone_id
                      and z.merchant_id is not null
                      and z.merchant_id is distinct from o.merchant_id
                  )
                )
              )
          )
        )
      )
  )
);

-- Refresh the PostgREST schema cache so the new table and admin RPC are immediately available.
notify pgrst, 'reload schema';
