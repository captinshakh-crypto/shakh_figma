-- Fix pending captain applications whose profile was prematurely promoted.
-- Pending applications must not grant operational captain permissions.

create or replace function public.review_captain_application(
  p_application_id uuid,
  p_approve boolean,
  p_admin_note text default null
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_app public.captain_applications%rowtype;
  v_old_role public.app_role;
begin
  if not public.is_super_admin() then
    raise exception 'Super admin only';
  end if;

  select * into v_app
  from public.captain_applications
  where id = p_application_id
  for update;

  if not found then raise exception 'Captain application not found'; end if;
  if v_app.status <> 'pending' then raise exception 'Application already reviewed'; end if;

  select role into v_old_role
  from public.profiles
  where id = v_app.user_id and is_active = true
  for update;

  if not found then raise exception 'Applicant profile is inactive or missing'; end if;

  if p_approve then
    if v_old_role not in ('customer', 'captain') then
      raise exception 'Only an active customer application can be approved';
    end if;

    if v_app.captain_type = 'merchant' and not exists (
      select 1 from public.merchant_profiles
      where id = v_app.merchant_id and approval_status = 'approved'
    ) then
      raise exception 'The selected store is no longer approved';
    end if;

    update public.profiles
    set role = 'captain', updated_at = now()
    where id = v_app.user_id;

    insert into public.captain_profiles(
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
  else
    -- A pending applicant must never retain captain access.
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
    case when p_approve then 'داواکاری کاپتنی تۆ پەسەند کرا' else 'داواکاری کاپتنی تۆ ڕەتکرایەوە' end,
    case
      when p_approve then
        case when v_app.captain_type = 'shakh'
          then 'تۆ ئێستا کاپتنی شاخیت.'
          else 'تۆ ئێستا کاپتنی تایبەت بە دوکانی هەڵبژێردراویت.'
        end
      else coalesce(nullif(trim(p_admin_note), ''), 'داواکارییەکەت پەسەند نەکرا.')
    end,
    'captain_application_result'
  );

  insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    case when p_approve then 'approve_captain_application' else 'reject_captain_application' end,
    'captain_application',
    v_app.id,
    jsonb_build_object(
      'user_id', v_app.user_id,
      'captain_type', v_app.captain_type,
      'merchant_id', v_app.merchant_id,
      'previous_role', v_old_role,
      'role_reset_on_rejection', (not p_approve and v_old_role = 'captain')
    )
  );
end;
$fn$;

revoke all on function public.review_captain_application(uuid, boolean, text) from public, anon;
grant execute on function public.review_captain_application(uuid, boolean, text) to authenticated;

-- Repair existing pending applications that were promoted before approval.
-- This specific applicant has no assigned in-progress deliveries (verified before repair).
update public.captain_profiles cp
set is_active = false
from public.captain_applications ca
where ca.user_id = cp.user_id
  and ca.status = 'pending'
  and cp.is_active = true;

update public.profiles p
set role = 'customer', updated_at = now()
from public.captain_applications ca
where ca.user_id = p.id
  and ca.status = 'pending'
  and p.role = 'captain';
