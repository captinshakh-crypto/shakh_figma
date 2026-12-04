-- Allow Super Admin to assign every existing platform role without deleting merchant or captain history.
create or replace function public.admin_update_user_role(
  p_user_id uuid,
  p_role public.app_role,
  p_business_name text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_profile public.profiles%rowtype;
  v_merchant_id uuid;
  v_role_label text;
  v_business_name text;
begin
  if not public.is_super_admin() then raise exception 'Super admin only'; end if;
  if p_user_id is null or p_role is null then raise exception 'User and role are required'; end if;
  if p_user_id = auth.uid() then raise exception 'You cannot change your own role from this screen'; end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then raise exception 'User profile not found'; end if;
  if v_profile.role = 'super_admin' then raise exception 'An existing Super Admin account is protected'; end if;

  if p_role in ('supermarket','restaurant','butcher_poultry','grocery') then
    select id into v_merchant_id
    from public.merchant_profiles where user_id = p_user_id for update;

    if v_merchant_id is null then
      v_business_name := nullif(trim(coalesce(p_business_name, v_profile.full_name, '')), '');
      if v_business_name is null then raise exception 'Enter a business name before assigning a merchant role'; end if;
      insert into public.merchant_profiles(user_id, business_name, merchant_type, approval_status)
      values(p_user_id, v_business_name, p_role, 'approved');
    else
      update public.merchant_profiles
      set merchant_type = p_role,
          business_name = coalesce(nullif(trim(p_business_name), ''), business_name),
          approval_status = 'approved'
      where id = v_merchant_id;
    end if;
  else
    -- Keep merchant data, products, order history and service-zone references intact.
    update public.merchant_profiles
    set approval_status = case
      when approval_status = 'pending' then 'rejected'::public.record_status
      else 'inactive'::public.record_status
    end
    where user_id = p_user_id
      and approval_status in ('pending','approved','active');
  end if;

  if p_role = 'captain' then
    insert into public.captain_profiles(user_id, captain_type, merchant_id, is_active, approved_by, approved_at)
    values(p_user_id, 'shakh', null, true, auth.uid(), now())
    on conflict (user_id) do update set
      captain_type = 'shakh', merchant_id = null, is_active = true,
      approved_by = auth.uid(), approved_at = now();
  else
    -- Keep captain records; only deactivate the operational role.
    update public.captain_profiles set is_active = false
    where user_id = p_user_id and is_active = true;
  end if;

  -- Close pending applications that no longer match the explicitly assigned role.
  update public.captain_applications
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where user_id = p_user_id
    and status = 'pending';

  update public.profiles set role = p_role, updated_at = now() where id = p_user_id;

  v_role_label := case p_role
    when 'super_admin' then 'سوپەر ئەدمین'
    when 'captain' then 'کاپتنی شاخ'
    when 'admin' then 'ئەدمین'
    when 'customer' then 'کڕیار'
    when 'supermarket' then 'سوپەرمارکێت'
    when 'restaurant' then 'چێشتخانە'
    when 'butcher_poultry' then 'گۆشت و سپیاتی'
    when 'grocery' then 'بەقالی'
  end;

  insert into public.notifications(user_id, title, body, kind)
  values(p_user_id, 'ڕۆڵی هەژمارەکەت نوێکرایەوە',
    'سوپەر ئەدمین ڕۆڵی هەژمارەکەتی گۆڕی بۆ: ' || v_role_label, 'role_updated');

  insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, details)
  values(auth.uid(), 'admin_update_user_role', 'profile', p_user_id,
    jsonb_build_object(
      'old_role', v_profile.role,
      'new_role', p_role,
      'business_name', nullif(trim(coalesce(p_business_name, '')), ''),
      'merchant_profile_retained', true,
      'captain_profile_retained', true
    ));
end;
$fn$;

revoke all on function public.admin_update_user_role(uuid, public.app_role, text) from public, anon;
grant execute on function public.admin_update_user_role(uuid, public.app_role, text) to authenticated;

comment on function public.admin_update_user_role(uuid, public.app_role, text)
is 'Super Admin role assignment for admin, customer, captain, merchant categories and Super Admin; preserves merchant, captain, product and order history.';
