-- Shakh Autonomous Operations: private control-plane tables, guarded admin RPCs and cron support.
create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create table if not exists public.ops_services (
  service_key text primary key,
  display_name text not null,
  category text not null default 'platform',
  status text not null default 'unknown'
    check (status in ('unknown','healthy','warning','degraded','failed','unconfigured')),
  is_enabled boolean not null default true,
  is_required boolean not null default true,
  check_interval_seconds integer not null default 300
    check (check_interval_seconds between 60 and 86400),
  last_checked_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  last_http_status integer,
  last_error text,
  safe_details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ops_services_key_format check (service_key ~ '^[a-z][a-z0-9_-]{1,50}$')
);

create table if not exists public.ops_agent_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default true,
  auto_repair_enabled boolean not null default true,
  check_interval_seconds integer not null default 300 check (check_interval_seconds between 60 and 3600),
  max_retry_per_incident integer not null default 1 check (max_retry_per_incident between 0 and 3),
  last_run_at timestamptz,
  last_heartbeat_at timestamptz,
  last_run_status text not null default 'not_started'
    check (last_run_status in ('not_started','running','healthy','warning','failed')),
  last_run_summary text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.ops_incidents (
  id uuid primary key default gen_random_uuid(),
  service_key text not null references public.ops_services(service_key) on update cascade,
  fingerprint text not null,
  severity text not null check (severity in ('info','warning','critical')),
  state text not null default 'open' check (state in ('open','acknowledged','resolved')),
  title text not null,
  summary text not null,
  recommended_action text,
  safe_details jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  occurrences integer not null default 1 check (occurrences > 0),
  acknowledged_by uuid references public.profiles(id) on delete set null,
  acknowledged_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(service_key, fingerprint)
);

create index if not exists ops_incidents_open_idx
  on public.ops_incidents (severity, last_seen_at desc)
  where state <> 'resolved';

create table if not exists public.ops_actions (
  id uuid primary key default gen_random_uuid(),
  action_key text not null unique,
  service_key text references public.ops_services(service_key) on update cascade,
  incident_id uuid references public.ops_incidents(id) on delete set null,
  action_type text not null,
  status text not null check (status in ('started','succeeded','failed','skipped','awaiting_approval')),
  summary text not null,
  safe_result jsonb not null default '{}'::jsonb,
  actor_type text not null default 'system' check (actor_type in ('system','admin')),
  actor_id uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists ops_actions_created_idx on public.ops_actions (started_at desc);
create index if not exists ops_actions_service_idx on public.ops_actions (service_key, started_at desc);

create table if not exists public.ops_payment_approvals (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  request_reference text,
  description text not null,
  reason text not null,
  impact_if_unpaid text,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  fee_amount numeric(14,2) not null default 0 check (fee_amount >= 0),
  invoice_url text,
  due_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending','authorized','rejected','paid','expired')),
  safe_details jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  rejected_by uuid references public.profiles(id) on delete set null,
  rejected_at timestamptz,
  payment_reference text,
  paid_confirmed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint ops_payment_invoice_https check (
    invoice_url is null or invoice_url ~ '^https://[^[:space:]]+$'
  )
);

create unique index if not exists ops_payment_provider_reference_uidx
  on public.ops_payment_approvals(provider, request_reference)
  where request_reference is not null;

create index if not exists ops_payment_pending_idx
  on public.ops_payment_approvals (due_at asc nulls last, created_at desc)
  where status = 'pending';

insert into public.ops_agent_settings (singleton, enabled, auto_repair_enabled, check_interval_seconds, max_retry_per_incident)
values (true, true, true, 300, 1)
on conflict (singleton) do nothing;

insert into public.ops_services (service_key, display_name, category, is_required, check_interval_seconds)
values
  ('shakh_site','وێبگەی شاخ','application',true,300),
  ('supabase','Supabase Database و Auth','database',true,300),
  ('github','GitHub و CI/CD','source_control',true,300),
  ('vercel','Vercel و Production Deployment','hosting',true,300),
  ('resend','Resend و ناردنی ئیمەیڵ','messaging',false,600),
  ('domain','Domain و SSL','network',true,600),
  ('push','Push Notifications','messaging',false,600)
on conflict (service_key) do update
set display_name = excluded.display_name,
    category = excluded.category,
    is_required = excluded.is_required,
    check_interval_seconds = excluded.check_interval_seconds,
    updated_at = now();

alter table public.ops_services enable row level security;
alter table public.ops_agent_settings enable row level security;
alter table public.ops_incidents enable row level security;
alter table public.ops_actions enable row level security;
alter table public.ops_payment_approvals enable row level security;

drop policy if exists ops_services_admin_read on public.ops_services;
create policy ops_services_admin_read on public.ops_services
  for select to authenticated using ((select public.is_super_admin()));

drop policy if exists ops_settings_admin_read on public.ops_agent_settings;
create policy ops_settings_admin_read on public.ops_agent_settings
  for select to authenticated using ((select public.is_super_admin()));

drop policy if exists ops_incidents_admin_read on public.ops_incidents;
create policy ops_incidents_admin_read on public.ops_incidents
  for select to authenticated using ((select public.is_super_admin()));

drop policy if exists ops_actions_admin_read on public.ops_actions;
create policy ops_actions_admin_read on public.ops_actions
  for select to authenticated using ((select public.is_super_admin()));

drop policy if exists ops_payment_admin_read on public.ops_payment_approvals;
create policy ops_payment_admin_read on public.ops_payment_approvals
  for select to authenticated using ((select public.is_super_admin()));

revoke all on public.ops_services, public.ops_agent_settings, public.ops_incidents,
  public.ops_actions, public.ops_payment_approvals from anon, authenticated;

grant select on public.ops_services, public.ops_agent_settings, public.ops_incidents,
  public.ops_actions, public.ops_payment_approvals to authenticated;
grant all on public.ops_services, public.ops_agent_settings, public.ops_incidents,
  public.ops_actions, public.ops_payment_approvals to service_role;

create or replace function public.verify_shakh_ops_monitor_secret(p_candidate text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, vault, extensions
as $function$
declare
  v_secret text;
  v_candidate text := btrim(coalesce(p_candidate, ''), E' \t\n\r');
begin
  if v_candidate = '' then return false; end if;
  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'shakh_ops_monitor_secret'
  limit 1;

  if coalesce(v_secret, '') = '' then return false; end if;
  return extensions.digest(convert_to(v_secret, 'UTF8'), 'sha256')
       = extensions.digest(convert_to(v_candidate, 'UTF8'), 'sha256');
end;
$function$;

revoke all on function public.verify_shakh_ops_monitor_secret(text) from public, anon, authenticated;
grant execute on function public.verify_shakh_ops_monitor_secret(text) to service_role;

create or replace function public.ops_admin_set_settings(
  p_enabled boolean,
  p_auto_repair_enabled boolean
)
returns public.ops_agent_settings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.ops_agent_settings;
begin
  if v_user_id is null or not public.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;

  update public.ops_agent_settings
  set enabled = p_enabled,
      auto_repair_enabled = p_auto_repair_enabled,
      updated_by = v_user_id,
      updated_at = now()
  where singleton = true
  returning * into v_row;

  insert into public.ops_actions (
    action_key, action_type, status, summary, safe_result, actor_type, actor_id, completed_at
  ) values (
    'admin-settings-' || gen_random_uuid()::text,
    'agent_settings_changed',
    'succeeded',
    'سوپەر ئەدمین ڕێکخستنی ئەجێنتی چاودێری گۆڕی.',
    jsonb_build_object('enabled',p_enabled,'auto_repair_enabled',p_auto_repair_enabled),
    'admin',v_user_id,now()
  );

  return v_row;
end;
$function$;

create or replace function public.ops_admin_ack_incident(p_incident_id uuid)
returns public.ops_incidents
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.ops_incidents;
begin
  if v_user_id is null or not public.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;

  update public.ops_incidents
  set state = 'acknowledged', acknowledged_by = v_user_id,
      acknowledged_at = coalesce(acknowledged_at,now()), updated_at = now()
  where id = p_incident_id and state = 'open'
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Incident is missing or no longer open' using errcode = 'P0002';
  end if;

  insert into public.ops_actions (
    action_key, service_key, incident_id, action_type, status, summary,
    actor_type, actor_id, completed_at
  ) values (
    'incident-ack-' || gen_random_uuid()::text, v_row.service_key, v_row.id,
    'incident_acknowledged', 'succeeded', 'سوپەر ئەدمین ئاگادارییەکەی وەرگرت.',
    'admin', v_user_id, now()
  );

  return v_row;
end;
$function$;

create or replace function public.ops_admin_resolve_incident(p_incident_id uuid)
returns public.ops_incidents
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.ops_incidents;
begin
  if v_user_id is null or not public.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;

  update public.ops_incidents
  set state = 'resolved', resolved_by = v_user_id, resolved_at = now(), updated_at = now()
  where id = p_incident_id and state <> 'resolved'
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Incident is missing or already resolved' using errcode = 'P0002';
  end if;

  insert into public.ops_actions (
    action_key, service_key, incident_id, action_type, status, summary,
    actor_type, actor_id, completed_at
  ) values (
    'incident-resolve-' || gen_random_uuid()::text, v_row.service_key, v_row.id,
    'incident_resolved', 'succeeded', 'سوپەر ئەدمین کێشەکەی چارەسەرکراو دیاری کرد.',
    'admin', v_user_id, now()
  );

  return v_row;
end;
$function$;

create or replace function public.ops_admin_create_payment_request(
  p_provider text,
  p_description text,
  p_reason text,
  p_amount numeric,
  p_currency text,
  p_invoice_url text default null,
  p_request_reference text default null,
  p_fee_amount numeric default 0,
  p_due_at timestamptz default null,
  p_impact_if_unpaid text default null
)
returns public.ops_payment_approvals
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.ops_payment_approvals;
begin
  if v_user_id is null or not public.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;
  if coalesce(length(btrim(p_provider)),0) not between 2 and 80
     or coalesce(length(btrim(p_description)),0) not between 3 and 240
     or coalesce(length(btrim(p_reason)),0) not between 3 and 1000
     or p_amount is null or p_amount <= 0
     or upper(coalesce(p_currency,'')) !~ '^[A-Z]{3}$'
     or coalesce(p_fee_amount,0) < 0 then
    raise exception 'Payment request data is invalid' using errcode = '22023';
  end if;
  if p_invoice_url is not null and p_invoice_url !~ '^https://[^[:space:]]+$' then
    raise exception 'Invoice link must be an HTTPS URL' using errcode = '22023';
  end if;

  insert into public.ops_payment_approvals(
    provider, request_reference, description, reason, impact_if_unpaid,
    amount, currency, fee_amount, invoice_url, due_at, created_by
  ) values (
    btrim(p_provider), nullif(btrim(coalesce(p_request_reference,'')),''),
    btrim(p_description), btrim(p_reason), nullif(btrim(coalesce(p_impact_if_unpaid,'')),''),
    p_amount, upper(p_currency), coalesce(p_fee_amount,0), p_invoice_url, p_due_at, v_user_id
  )
  returning * into v_row;

  insert into public.ops_actions(
    action_key, action_type, status, summary, safe_result,
    actor_type, actor_id, completed_at
  ) values (
    'payment-request-' || v_row.id::text, 'payment_request_created', 'succeeded',
    'داواکاری پارەدان تۆمار کرا و چاوەڕوانی ڕێگەپێدانە.',
    jsonb_build_object('payment_id',v_row.id,'provider',v_row.provider,'amount',v_row.amount,'currency',v_row.currency),
    'admin',v_user_id,now()
  );

  return v_row;
end;
$function$;

create or replace function public.ops_admin_authorize_payment(p_payment_id uuid)
returns public.ops_payment_approvals
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.ops_payment_approvals;
begin
  if v_user_id is null or not public.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;

  update public.ops_payment_approvals
  set status = 'authorized', approved_by = v_user_id, approved_at = now(), updated_at = now()
  where id = p_payment_id and status = 'pending'
    and (due_at is null or due_at > now())
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Payment is missing, expired, or already handled' using errcode = 'P0002';
  end if;

  insert into public.ops_actions(
    action_key, action_type, status, summary, safe_result,
    actor_type, actor_id, completed_at
  ) values (
    'payment-authorized-' || v_row.id::text, 'payment_authorized', 'succeeded',
    'سوپەر ئەدمین ڕێگەی پارەدان پێدا؛ پارەدان هێشتا جێبەجێ نەکراوە.',
    jsonb_build_object('payment_id',v_row.id,'provider',v_row.provider,'amount',v_row.amount,'currency',v_row.currency,'invoice_url',v_row.invoice_url),
    'admin',v_user_id,now()
  );

  return v_row;
end;
$function$;

create or replace function public.ops_admin_reject_payment(p_payment_id uuid)
returns public.ops_payment_approvals
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.ops_payment_approvals;
begin
  if v_user_id is null or not public.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;

  update public.ops_payment_approvals
  set status = 'rejected', rejected_by = v_user_id, rejected_at = now(), updated_at = now()
  where id = p_payment_id and status = 'pending'
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Payment is missing or already handled' using errcode = 'P0002';
  end if;

  insert into public.ops_actions(
    action_key, action_type, status, summary, safe_result,
    actor_type, actor_id, completed_at
  ) values (
    'payment-rejected-' || v_row.id::text, 'payment_rejected', 'succeeded',
    'داواکاری پارەدان ڕەتکرایەوە.',
    jsonb_build_object('payment_id',v_row.id,'provider',v_row.provider,'amount',v_row.amount,'currency',v_row.currency),
    'admin',v_user_id,now()
  );

  return v_row;
end;
$function$;

revoke all on function public.ops_admin_set_settings(boolean,boolean) from public, anon;
revoke all on function public.ops_admin_ack_incident(uuid) from public, anon;
revoke all on function public.ops_admin_resolve_incident(uuid) from public, anon;
revoke all on function public.ops_admin_create_payment_request(text,text,text,numeric,text,text,text,numeric,timestamptz,text) from public, anon;
revoke all on function public.ops_admin_authorize_payment(uuid) from public, anon;
revoke all on function public.ops_admin_reject_payment(uuid) from public, anon;

grant execute on function public.ops_admin_set_settings(boolean,boolean) to authenticated;
grant execute on function public.ops_admin_ack_incident(uuid) to authenticated;
grant execute on function public.ops_admin_resolve_incident(uuid) to authenticated;
grant execute on function public.ops_admin_create_payment_request(text,text,text,numeric,text,text,text,numeric,timestamptz,text) to authenticated;
grant execute on function public.ops_admin_authorize_payment(uuid) to authenticated;
grant execute on function public.ops_admin_reject_payment(uuid) to authenticated;

do $block$
begin
  if not exists (select 1 from vault.secrets where name = 'shakh_ops_monitor_secret') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'shakh_ops_monitor_secret',
      'Internal credential used only by the Shakh autonomous operations scheduled worker.'
    );
  end if;
end;
$block$;
