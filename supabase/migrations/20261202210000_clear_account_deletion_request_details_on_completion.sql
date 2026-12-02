-- Clear free-text fields as well as direct account identifiers when a deletion request
-- is marked complete. This limits personal data retained in the request audit record.

create or replace function public.admin_update_account_deletion_request(
  p_request_id uuid,
  p_status text,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Super Admin only';
  end if;
  if p_status not in ('in_review','completed','rejected') then
    raise exception 'Invalid account deletion request status';
  end if;
  if p_admin_note is not null and char_length(btrim(p_admin_note)) > 1000 then
    raise exception 'Admin note is too long';
  end if;
  select r.user_id into v_user_id
  from public.account_deletion_requests r
  where r.id = p_request_id
  for update;
  if not found then
    raise exception 'Account deletion request not found';
  end if;
  update public.account_deletion_requests
  set status = p_status,
      updated_at = now(),
      reviewed_at = case when p_status in ('completed','rejected') then now() else coalesce(reviewed_at, now()) end,
      reviewed_by = auth.uid(),
      admin_note = case when p_status = 'completed' then null else nullif(btrim(p_admin_note),'') end,
      user_id = case when p_status = 'completed' then null else user_id end,
      account_email = case when p_status = 'completed' then null else account_email end,
      account_full_name = case when p_status = 'completed' then null else account_full_name end,
      account_phone = case when p_status = 'completed' then null else account_phone end,
      account_role = case when p_status = 'completed' then null else account_role end,
      request_note = case when p_status = 'completed' then null else request_note end
  where id = p_request_id;
  if v_user_id is not null and p_status in ('in_review','rejected') then
    insert into public.notifications(user_id,title,body,kind)
    values (
      v_user_id,
      case when p_status = 'in_review' then 'داواکاری سڕینەوە لە پێداچوونەوەدایە' else 'داواکاری سڕینەوە پەسەند نەکرا' end,
      coalesce(nullif(btrim(p_admin_note),''), 'تکایە بۆ زانیاری زیاتر پەیوەندی بە پشتگیری شاخەوە بکە.'),
      'account_deletion_update'
    );
  end if;
end;
$$;

revoke all on function public.admin_update_account_deletion_request(uuid,text,text) from public, anon;
grant execute on function public.admin_update_account_deletion_request(uuid,text,text) to authenticated;
