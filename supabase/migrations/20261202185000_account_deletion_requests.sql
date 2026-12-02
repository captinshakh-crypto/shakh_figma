-- Public account-deletion requests for Google Play compliance.
-- Requests are queued for a Super Admin because orders, balances and accounting records
-- require review and selective retention before an identity can be removed/anonymized.

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  account_email text,
  account_full_name text,
  account_phone text,
  account_role public.app_role,
  request_note text,
  status text not null default 'pending'
    check (status in ('pending','in_review','completed','rejected')),
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  admin_note text,
  constraint account_deletion_request_note_length
    check (request_note is null or char_length(request_note) <= 1000),
  constraint account_deletion_admin_note_length
    check (admin_note is null or char_length(admin_note) <= 1000)
);

create unique index if not exists account_deletion_one_open_request_per_user
  on public.account_deletion_requests(user_id)
  where user_id is not null and status in ('pending','in_review');

create index if not exists account_deletion_requests_status_created_idx
  on public.account_deletion_requests(status, requested_at desc);

alter table public.account_deletion_requests enable row level security;

drop policy if exists account_deletion_read_own_or_admin on public.account_deletion_requests;
create policy account_deletion_read_own_or_admin
  on public.account_deletion_requests
  for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

revoke all on public.account_deletion_requests from public, anon;
revoke insert, update, delete on public.account_deletion_requests from authenticated;
grant select on public.account_deletion_requests to authenticated;
grant all on public.account_deletion_requests to service_role;

create or replace function public.request_account_deletion(p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_full_name text;
  v_phone text;
  v_role public.app_role;
  v_request_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select p.email, p.full_name, p.phone, p.role
    into v_email, v_full_name, v_phone, v_role
  from public.profiles p
  where p.id = v_user_id;

  if not found then
    raise exception 'Account profile was not found';
  end if;

  -- Protect the only platform administration identity from an accidental self-service lockout.
  if v_role = 'super_admin' then
    raise exception 'Super Admin account deletion must be coordinated with Shakh support';
  end if;

  if p_note is not null and char_length(btrim(p_note)) > 1000 then
    raise exception 'Request note is too long';
  end if;

  select r.id into v_request_id
  from public.account_deletion_requests r
  where r.user_id = v_user_id
    and r.status in ('pending','in_review')
  order by r.requested_at desc
  limit 1;

  if v_request_id is not null then
    return v_request_id;
  end if;

  insert into public.account_deletion_requests (
    user_id, account_email, account_full_name, account_phone, account_role, request_note
  )
  values (
    v_user_id, v_email, v_full_name, v_phone, v_role, nullif(btrim(p_note),'')
  )
  on conflict (user_id)
    where user_id is not null and status in ('pending','in_review')
  do update set request_note = coalesce(excluded.request_note, account_deletion_requests.request_note)
  returning id into v_request_id;

  insert into public.notifications(user_id, title, body, kind)
  select p.id,
    'داواکاری سڕینەوەی هەژمار',
    'داواکارییەکی نوێی سڕینەوەی هەژمار هەیە. لە بەشی تایبەتی سوپەر ئەدمین پێداچوونەوەی بۆ بکە.',
    'account_deletion_request'
  from public.profiles p
  where p.role = 'super_admin' and p.is_active = true;

  return v_request_id;
end;
$$;

revoke all on function public.request_account_deletion(text) from public, anon;
grant execute on function public.request_account_deletion(text) to authenticated;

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
      admin_note = nullif(btrim(p_admin_note),''),
      -- Once processing is confirmed complete, remove direct account identifiers from the request log.
      user_id = case when p_status = 'completed' then null else user_id end,
      account_email = case when p_status = 'completed' then null else account_email end,
      account_full_name = case when p_status = 'completed' then null else account_full_name end,
      account_phone = case when p_status = 'completed' then null else account_phone end,
      account_role = case when p_status = 'completed' then null else account_role end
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
