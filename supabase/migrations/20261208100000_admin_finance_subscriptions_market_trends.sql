-- Admin finance: separate monthly subscriptions, immutable payment/refund history,
-- monthly market trends and ledger reconciliation. All amounts remain in IQD.

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  member_kind text not null check (member_kind in ('merchant','captain')),
  role_key text not null,
  label text not null,
  monthly_fee_iqd bigint not null default 0 check (monthly_fee_iqd >= 0),
  is_active boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_plan_role_key_valid check (
    (member_kind = 'merchant' and role_key in ('supermarket','restaurant','butcher_poultry','grocery'))
    or (member_kind = 'captain' and role_key in ('shakh','merchant'))
  ),
  constraint subscription_plan_kind_role_unique unique (member_kind, role_key)
);

insert into public.subscription_plans (member_kind, role_key, label, monthly_fee_iqd)
values
  ('merchant','supermarket','سوپەرمارکێت',0),
  ('merchant','restaurant','چێشتخانە',0),
  ('merchant','butcher_poultry','گۆشت و سپیاتی',0),
  ('merchant','grocery','بەقالی',0),
  ('captain','shakh','کاپتنی شاخ',0),
  ('captain','merchant','کاپتنی تایبەت بە دوکان',0)
on conflict (member_kind, role_key) do update set label = excluded.label;

create table if not exists public.subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  member_kind text not null check (member_kind in ('merchant','captain')),
  role_key text not null,
  period_start date not null check (extract(day from period_start) = 1),
  amount_iqd bigint not null check (amount_iqd > 0),
  due_on date not null,
  status text not null default 'unpaid' check (status in ('unpaid','partial','paid','waived','cancelled')),
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_invoice_user_month_unique unique (user_id, period_start)
);

create table if not exists public.subscription_transactions (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.subscription_invoices(id),
  user_id uuid not null references public.profiles(id),
  transaction_type text not null check (transaction_type in ('payment','refund')),
  amount_iqd bigint not null check (amount_iqd > 0),
  payment_method text not null check (payment_method in ('cash','fib','fastpay','bank_transfer','other')),
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_plan_changes (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.subscription_plans(id),
  previous_fee_iqd bigint not null check (previous_fee_iqd >= 0),
  new_fee_iqd bigint not null check (new_fee_iqd >= 0),
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default now()
);

create index if not exists subscription_invoices_period_user_idx
  on public.subscription_invoices (period_start, user_id);
create index if not exists subscription_invoices_due_idx
  on public.subscription_invoices (due_on, status);
create index if not exists subscription_transactions_invoice_date_idx
  on public.subscription_transactions (invoice_id, created_at);
create index if not exists subscription_transactions_user_date_idx
  on public.subscription_transactions (user_id, created_at);
create index if not exists subscription_plan_changes_plan_date_idx
  on public.subscription_plan_changes (plan_id, changed_at desc);

alter table public.subscription_plans enable row level security;
alter table public.subscription_invoices enable row level security;
alter table public.subscription_transactions enable row level security;
alter table public.subscription_plan_changes enable row level security;

revoke all on table public.subscription_plans from public, anon;
revoke all on table public.subscription_invoices from public, anon;
revoke all on table public.subscription_transactions from public, anon;
revoke all on table public.subscription_plan_changes from public, anon;

grant select, insert, update on table public.subscription_plans to authenticated;
grant select, insert, update on table public.subscription_invoices to authenticated;
grant select, insert on table public.subscription_transactions to authenticated;
grant select, insert on table public.subscription_plan_changes to authenticated;

drop policy if exists subscription_plans_super_admin on public.subscription_plans;
create policy subscription_plans_super_admin on public.subscription_plans
for all to authenticated using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

drop policy if exists subscription_invoices_super_admin on public.subscription_invoices;
create policy subscription_invoices_super_admin on public.subscription_invoices
for all to authenticated using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

drop policy if exists subscription_transactions_super_admin on public.subscription_transactions;
create policy subscription_transactions_super_admin on public.subscription_transactions
for all to authenticated using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

drop policy if exists subscription_plan_changes_super_admin on public.subscription_plan_changes;
create policy subscription_plan_changes_super_admin on public.subscription_plan_changes
for all to authenticated using ((select public.is_super_admin()))
with check ((select public.is_super_admin()));

create or replace function private.notify_subscription_invoice_created()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  insert into public.notifications (user_id, title, body, kind)
  values (
    new.user_id,
    'ئابونەی مانگانەت تۆمار کرا',
    'ئابونەی مانگی ' || to_char(new.period_start, 'YYYY-MM') ||
      ' بە بڕی ' || new.amount_iqd::text || ' دینار تۆمار کرا. بەرواری دواپارەدان: ' ||
      to_char(new.due_on, 'YYYY-MM-DD') || '.',
    'subscription_due'
  );
  return new;
end;
$function$;
revoke all on function private.notify_subscription_invoice_created() from public, anon, authenticated;
drop trigger if exists subscription_invoice_created_notification on public.subscription_invoices;
create trigger subscription_invoice_created_notification
after insert on public.subscription_invoices
for each row execute function private.notify_subscription_invoice_created();

create or replace function public.admin_set_subscription_plan(
  p_member_kind text, p_role_key text, p_monthly_fee_iqd bigint
)
returns void language plpgsql security invoker set search_path = public, pg_temp
as $function$
declare v_previous bigint; v_plan_id uuid; v_label text;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_monthly_fee_iqd is null or p_monthly_fee_iqd < 0 then raise exception 'monthly_fee_must_be_nonnegative'; end if;
  if not (
    (p_member_kind = 'merchant' and p_role_key in ('supermarket','restaurant','butcher_poultry','grocery'))
    or (p_member_kind = 'captain' and p_role_key in ('shakh','merchant'))
  ) then raise exception 'invalid_subscription_plan'; end if;

  v_label := case
    when p_role_key = 'supermarket' then 'سوپەرمارکێت'
    when p_role_key = 'restaurant' then 'چێشتخانە'
    when p_role_key = 'butcher_poultry' then 'گۆشت و سپیاتی'
    when p_role_key = 'grocery' then 'بەقالی'
    when p_role_key = 'shakh' then 'کاپتنی شاخ'
    else 'کاپتنی تایبەت بە دوکان'
  end;

  select id, monthly_fee_iqd into v_plan_id, v_previous
  from public.subscription_plans
  where member_kind = p_member_kind and role_key = p_role_key
  for update;

  if v_plan_id is null then
    insert into public.subscription_plans (member_kind, role_key, label, monthly_fee_iqd, updated_by)
    values (p_member_kind, p_role_key, v_label, p_monthly_fee_iqd, auth.uid())
    returning id into v_plan_id;
    v_previous := 0;
  else
    update public.subscription_plans
    set monthly_fee_iqd = p_monthly_fee_iqd, updated_by = auth.uid(), updated_at = now()
    where id = v_plan_id;
  end if;

  insert into public.subscription_plan_changes (plan_id, previous_fee_iqd, new_fee_iqd, changed_by)
  values (v_plan_id, coalesce(v_previous,0), p_monthly_fee_iqd, auth.uid());
end;
$function$;

create or replace function public.admin_generate_monthly_subscription_invoices(p_period_start date)
returns integer language plpgsql security invoker set search_path = public, pg_temp
as $function$
declare v_created integer := 0; v_current_month date := date_trunc('month', timezone('Asia/Baghdad', now()))::date;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_period_start is null or extract(day from p_period_start) <> 1 then raise exception 'period_must_be_first_day_of_month'; end if;
  if p_period_start > v_current_month then raise exception 'cannot_generate_future_subscription_invoices'; end if;

  with candidates as (
    select mp.user_id, 'merchant'::text as member_kind, mp.merchant_type::text as role_key, sp.monthly_fee_iqd
    from public.merchant_profiles mp
    join public.profiles p on p.id = mp.user_id and p.role = mp.merchant_type and p.is_active = true
    join public.subscription_plans sp on sp.member_kind = 'merchant' and sp.role_key = mp.merchant_type::text
    where mp.approval_status = 'approved' and sp.is_active = true and sp.monthly_fee_iqd > 0
    union all
    select cp.user_id, 'captain'::text, cp.captain_type::text, sp.monthly_fee_iqd
    from public.captain_profiles cp
    join public.profiles p on p.id = cp.user_id and p.role = 'captain' and p.is_active = true
    join public.subscription_plans sp on sp.member_kind = 'captain' and sp.role_key = cp.captain_type::text
    where cp.is_active = true and sp.is_active = true and sp.monthly_fee_iqd > 0
  ),
  inserted as (
    insert into public.subscription_invoices (user_id, member_kind, role_key, period_start, amount_iqd, due_on, created_by)
    select c.user_id, c.member_kind, c.role_key, p_period_start, c.monthly_fee_iqd, p_period_start + 7, auth.uid()
    from candidates c
    on conflict (user_id, period_start) do nothing
    returning id
  )
  select count(*)::integer into v_created from inserted;
  return v_created;
end;
$function$;

create or replace function public.admin_subscription_report(p_period_start date)
returns table (
  invoice_id uuid, user_id uuid, member_kind text, role_key text, display_name text,
  period_start date, amount_iqd bigint, paid_iqd bigint, refunded_iqd bigint,
  balance_iqd bigint, due_on date, status text
)
language plpgsql stable security invoker set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_period_start is null or extract(day from p_period_start) <> 1 then raise exception 'period_must_be_first_day_of_month'; end if;
  return query
  with tx as (
    select st.invoice_id,
      coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'payment'),0)::bigint as paid_iqd,
      coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'refund'),0)::bigint as refunded_iqd
    from public.subscription_transactions st group by st.invoice_id
  )
  select i.id, i.user_id, i.member_kind, i.role_key,
    case when i.member_kind = 'merchant' then coalesce(mp.business_name, p.full_name, p.email, 'دوکان')
         else coalesce(p.full_name, p.email, 'کاپتن') end,
    i.period_start, i.amount_iqd, coalesce(tx.paid_iqd,0), coalesce(tx.refunded_iqd,0),
    greatest(i.amount_iqd - (coalesce(tx.paid_iqd,0) - coalesce(tx.refunded_iqd,0)),0)::bigint,
    i.due_on,
    case
      when i.status in ('waived','cancelled') then i.status
      when coalesce(tx.paid_iqd,0) - coalesce(tx.refunded_iqd,0) >= i.amount_iqd then 'paid'
      when coalesce(tx.paid_iqd,0) > coalesce(tx.refunded_iqd,0) then 'partial'
      when i.due_on < timezone('Asia/Baghdad', now())::date then 'overdue'
      else 'unpaid'
    end
  from public.subscription_invoices i
  join public.profiles p on p.id = i.user_id
  left join public.merchant_profiles mp on mp.user_id = i.user_id
  left join tx on tx.invoice_id = i.id
  where i.period_start = p_period_start
  order by i.member_kind, 5;
end;
$function$;

create or replace function public.admin_subscription_transaction_report(p_period_start date)
returns table (
  transaction_id uuid, invoice_id uuid, user_id uuid, display_name text, member_kind text,
  transaction_type text, amount_iqd bigint, payment_method text, note text, created_at timestamptz,
  created_by_name text
)
language plpgsql stable security invoker set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception 'not_authorized'; end if;
  return query
  select st.id, st.invoice_id, st.user_id,
    case when i.member_kind = 'merchant' then coalesce(mp.business_name, p.full_name, p.email, 'دوکان')
         else coalesce(p.full_name, p.email, 'کاپتن') end,
    i.member_kind, st.transaction_type, st.amount_iqd, st.payment_method, st.note, st.created_at, actor.full_name
  from public.subscription_transactions st
  join public.subscription_invoices i on i.id = st.invoice_id
  join public.profiles p on p.id = st.user_id
  left join public.merchant_profiles mp on mp.user_id = st.user_id
  left join public.profiles actor on actor.id = st.created_by
  where i.period_start = p_period_start
  order by st.created_at desc;
end;
$function$;

create or replace function public.admin_record_subscription_transaction(
  p_invoice_id uuid, p_transaction_type text, p_amount_iqd bigint,
  p_payment_method text, p_note text default null
)
returns void language plpgsql security invoker set search_path = public, pg_temp
as $function$
declare v_invoice public.subscription_invoices%rowtype; v_paid bigint; v_refunded bigint; v_net bigint;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_amount_iqd is null or p_amount_iqd <= 0 then raise exception 'amount_must_be_positive'; end if;
  if p_transaction_type not in ('payment','refund') then raise exception 'invalid_subscription_transaction_type'; end if;
  if p_payment_method not in ('cash','fib','fastpay','bank_transfer','other') then raise exception 'invalid_payment_method'; end if;

  select * into v_invoice from public.subscription_invoices where id = p_invoice_id for update;
  if not found then raise exception 'subscription_invoice_not_found'; end if;
  if v_invoice.status in ('waived','cancelled') then raise exception 'subscription_invoice_is_closed'; end if;

  select
    coalesce(sum(amount_iqd) filter (where transaction_type = 'payment'),0)::bigint,
    coalesce(sum(amount_iqd) filter (where transaction_type = 'refund'),0)::bigint
  into v_paid, v_refunded
  from public.subscription_transactions where invoice_id = p_invoice_id;

  v_net := v_paid - v_refunded;
  if p_transaction_type = 'payment' and p_amount_iqd > v_invoice.amount_iqd - v_net then raise exception 'payment_exceeds_outstanding_balance'; end if;
  if p_transaction_type = 'refund' and p_amount_iqd > v_net then raise exception 'refund_exceeds_paid_balance'; end if;

  insert into public.subscription_transactions (invoice_id, user_id, transaction_type, amount_iqd, payment_method, note, created_by)
  values (p_invoice_id, v_invoice.user_id, p_transaction_type, p_amount_iqd, p_payment_method, nullif(trim(p_note),''), auth.uid());

  v_net := case when p_transaction_type = 'payment' then v_net + p_amount_iqd else v_net - p_amount_iqd end;
  update public.subscription_invoices
  set status = case when v_net >= amount_iqd then 'paid' when v_net > 0 then 'partial' else 'unpaid' end,
      updated_at = now()
  where id = p_invoice_id;
end;
$function$;

create or replace function public.admin_finance_market_trend(
  p_period_start date, p_metric text, p_entity_kind text default 'all'
)
returns table (day date, entity_kind text, entity_id uuid, entity_label text, value_iqd numeric)
language plpgsql stable security invoker set search_path = public, pg_temp
as $function$
declare v_next_month date;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_period_start is null or extract(day from p_period_start) <> 1 then raise exception 'period_must_be_first_day_of_month'; end if;
  if p_metric not in ('sales','delivery_fees','orders','commission','subscription_paid','subscription_refunded','commission_refunded') then
    raise exception 'invalid_finance_metric';
  end if;
  if p_entity_kind not in ('all','merchant','captain') then raise exception 'invalid_entity_kind'; end if;
  v_next_month := (p_period_start + interval '1 month')::date;

  return query
  with days as (
    select generate_series(p_period_start, v_next_month - 1, interval '1 day')::date as day
  ),
  entities as (
    select 'merchant'::text as entity_kind, mp.user_id as entity_id, mp.business_name as entity_label, mp.id as merchant_id
    from public.merchant_profiles mp
    join public.profiles p on p.id = mp.user_id and p.is_active = true
    where mp.approval_status = 'approved'
    union all
    select 'captain'::text, cp.user_id, coalesce(p.full_name, p.email, 'کاپتن'), null::uuid
    from public.captain_profiles cp
    join public.profiles p on p.id = cp.user_id and p.is_active = true and p.role = 'captain'
    where cp.is_active = true
  ),
  merchant_daily as (
    select o.merchant_id, timezone('Asia/Baghdad', o.settled_at)::date as day,
      count(*)::bigint as orders_count, coalesce(sum(o.subtotal_iqd),0)::numeric as sales_iqd,
      coalesce(sum(o.merchant_commission_iqd),0)::numeric as commission_iqd
    from public.orders o
    where o.status = 'delivered'
      and o.settled_at >= (p_period_start::timestamp at time zone 'Asia/Baghdad')
      and o.settled_at < (v_next_month::timestamp at time zone 'Asia/Baghdad')
      and o.merchant_id is not null
    group by o.merchant_id, timezone('Asia/Baghdad', o.settled_at)::date
  ),
  captain_daily as (
    select o.captain_user_id as user_id, timezone('Asia/Baghdad', o.settled_at)::date as day,
      count(*)::bigint as orders_count, coalesce(sum(o.delivery_fee_iqd),0)::numeric as delivery_fees_iqd,
      coalesce(sum(o.platform_delivery_share_iqd),0)::numeric as commission_iqd
    from public.orders o
    where o.status = 'delivered' and o.settled_at is not null and o.captain_user_id is not null
      and o.settled_at >= (p_period_start::timestamp at time zone 'Asia/Baghdad')
      and o.settled_at < (v_next_month::timestamp at time zone 'Asia/Baghdad')
    group by o.captain_user_id, timezone('Asia/Baghdad', o.settled_at)::date
  ),
  subscription_daily as (
    select st.user_id, timezone('Asia/Baghdad', st.created_at)::date as day,
      coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'payment'),0)::numeric as paid_iqd,
      coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'refund'),0)::numeric as refunded_iqd
    from public.subscription_transactions st
    where st.created_at >= (p_period_start::timestamp at time zone 'Asia/Baghdad')
      and st.created_at < (v_next_month::timestamp at time zone 'Asia/Baghdad')
    group by st.user_id, timezone('Asia/Baghdad', st.created_at)::date
  ),
  commission_refunds as (
    select wl.wallet_user_id as user_id, timezone('Asia/Baghdad', wl.created_at)::date as day,
      coalesce(sum(wl.amount_iqd),0)::numeric as refunded_iqd
    from public.wallet_ledger wl
    where wl.entry_type = 'refund' and wl.direction = 'credit'
      and coalesce(wl.reference_type,'') ilike '%commission%'
      and wl.created_at >= (p_period_start::timestamp at time zone 'Asia/Baghdad')
      and wl.created_at < (v_next_month::timestamp at time zone 'Asia/Baghdad')
    group by wl.wallet_user_id, timezone('Asia/Baghdad', wl.created_at)::date
  )
  select d.day, e.entity_kind, e.entity_id, e.entity_label,
    case p_metric
      when 'sales' then case when e.entity_kind = 'merchant' then coalesce(md.sales_iqd,0) else 0 end
      when 'delivery_fees' then case when e.entity_kind = 'captain' then coalesce(cd.delivery_fees_iqd,0) else 0 end
      when 'orders' then case when e.entity_kind = 'merchant' then coalesce(md.orders_count,0) else coalesce(cd.orders_count,0) end
      when 'commission' then case when e.entity_kind = 'merchant' then coalesce(md.commission_iqd,0) else coalesce(cd.commission_iqd,0) end
      when 'subscription_paid' then coalesce(sd.paid_iqd,0)
      when 'subscription_refunded' then coalesce(sd.refunded_iqd,0)
      when 'commission_refunded' then coalesce(cr.refunded_iqd,0)
      else 0
    end
  from days d cross join entities e
  left join merchant_daily md on e.entity_kind = 'merchant' and md.merchant_id = e.merchant_id and md.day = d.day
  left join captain_daily cd on e.entity_kind = 'captain' and cd.user_id = e.entity_id and cd.day = d.day
  left join subscription_daily sd on sd.user_id = e.entity_id and sd.day = d.day
  left join commission_refunds cr on cr.user_id = e.entity_id and cr.day = d.day
  where p_entity_kind = 'all' or e.entity_kind = p_entity_kind
  order by e.entity_kind, e.entity_label, d.day;
end;
$function$;

create or replace function public.admin_finance_reconciliation(p_period_start date)
returns table (
  category text, label text, wallet_debits_iqd bigint, platform_ledger_iqd bigint,
  refunds_iqd bigint, difference_iqd bigint, transactions_count bigint
)
language plpgsql stable security invoker set search_path = public, pg_temp
as $function$
declare v_next_month date;
begin
  if auth.uid() is null or not public.is_super_admin() then raise exception 'not_authorized'; end if;
  if p_period_start is null or extract(day from p_period_start) <> 1 then raise exception 'period_must_be_first_day_of_month'; end if;
  v_next_month := (p_period_start + interval '1 month')::date;

  return query
  with wallet_debits as (
    select case
        when p.role in ('supermarket','restaurant','butcher_poultry','grocery') then 'merchant'
        when p.role = 'captain' then 'captain'
      end as kind,
      wl.id, wl.amount_iqd
    from public.wallet_ledger wl
    join public.profiles p on p.id = wl.wallet_user_id
    where wl.direction = 'debit'
      and (
        (wl.entry_type = 'merchant_commission' and p.role in ('supermarket','restaurant','butcher_poultry','grocery'))
        or (wl.entry_type = 'platform_delivery_share' and p.role = 'captain')
      )
      and wl.created_at >= (p_period_start::timestamp at time zone 'Asia/Baghdad')
      and wl.created_at < (v_next_month::timestamp at time zone 'Asia/Baghdad')
  ),
  platform_rows as (
    select pr.* from public.platform_revenue_ledger pr
    where pr.created_at >= (p_period_start::timestamp at time zone 'Asia/Baghdad')
      and pr.created_at < (v_next_month::timestamp at time zone 'Asia/Baghdad')
  ),
  wallet_summary as (
    select wd.kind, coalesce(sum(wd.amount_iqd),0)::bigint as debit_iqd,
      count(*)::bigint as debit_count
    from wallet_debits wd group by wd.kind
  ),
  platform_summary as (
    select case pr.revenue_type
        when 'merchant_product_commission' then 'merchant'
        when 'captain_delivery_share' then 'captain'
      end as kind,
      coalesce(sum(pr.amount_iqd),0)::bigint as platform_iqd
    from platform_rows pr group by 1
  ),
  refund_summary as (
    select case
        when p.role in ('supermarket','restaurant','butcher_poultry','grocery') then 'merchant'
        when p.role = 'captain' then 'captain'
      end as kind,
      coalesce(sum(wl.amount_iqd),0)::bigint as refund_iqd
    from public.wallet_ledger wl
    join public.profiles p on p.id = wl.wallet_user_id
    where wl.entry_type = 'refund' and wl.direction = 'credit'
      and coalesce(wl.reference_type,'') ilike '%commission%'
      and wl.created_at >= (p_period_start::timestamp at time zone 'Asia/Baghdad')
      and wl.created_at < (v_next_month::timestamp at time zone 'Asia/Baghdad')
      and p.role in ('supermarket','restaurant','butcher_poultry','grocery','captain')
    group by 1
  ),
  invoice_totals as (
    select coalesce(sum(i.amount_iqd),0)::bigint as assessed_iqd,
      count(i.id)::bigint as invoice_count
    from public.subscription_invoices i where i.period_start = p_period_start
  ),
  transaction_totals as (
    select coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'payment'),0)::bigint as paid_iqd,
      coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'refund'),0)::bigint as refund_iqd
    from public.subscription_transactions st
    join public.subscription_invoices i on i.id = st.invoice_id
    where i.period_start = p_period_start
  )
  select 'merchant_commission'::text,
    'کۆمسیۆنی دوکانداران: کەمکراوە لە جزدان بەرامبەر تۆماری داهاتی شاخ'::text,
    coalesce(ws.debit_iqd,0), coalesce(ps.platform_iqd,0), coalesce(rs.refund_iqd,0),
    coalesce(ws.debit_iqd,0) - coalesce(rs.refund_iqd,0) - coalesce(ps.platform_iqd,0), coalesce(ws.debit_count,0)
  from (values ('merchant'::text)) k(kind)
  left join wallet_summary ws on ws.kind = k.kind
  left join platform_summary ps on ps.kind = k.kind
  left join refund_summary rs on rs.kind = k.kind

  union all

  select 'captain_commission'::text,
    'کۆمسیۆنی کاپتن: کەمکراوە لە جزدان بەرامبەر تۆماری داهاتی شاخ'::text,
    coalesce(ws.debit_iqd,0), coalesce(ps.platform_iqd,0), coalesce(rs.refund_iqd,0),
    coalesce(ws.debit_iqd,0) - coalesce(rs.refund_iqd,0) - coalesce(ps.platform_iqd,0), coalesce(ws.debit_count,0)
  from (values ('captain'::text)) k(kind)
  left join wallet_summary ws on ws.kind = k.kind
  left join platform_summary ps on ps.kind = k.kind
  left join refund_summary rs on rs.kind = k.kind

  union all

  select 'subscription'::text,
    'ئابونە: بڕی فاکتۆراکان بەرامبەر پارەی وەرگیراو'::text,
    it.assessed_iqd, tt.paid_iqd, tt.refund_iqd,
    it.assessed_iqd - (tt.paid_iqd - tt.refund_iqd), it.invoice_count
  from invoice_totals it cross join transaction_totals tt;
end;
$function$;

revoke all on function public.admin_set_subscription_plan(text,text,bigint) from public, anon;
revoke all on function public.admin_generate_monthly_subscription_invoices(date) from public, anon;
revoke all on function public.admin_subscription_report(date) from public, anon;
revoke all on function public.admin_subscription_transaction_report(date) from public, anon;
revoke all on function public.admin_record_subscription_transaction(uuid,text,bigint,text,text) from public, anon;
revoke all on function public.admin_finance_market_trend(date,text,text) from public, anon;
revoke all on function public.admin_finance_reconciliation(date) from public, anon;

grant execute on function public.admin_set_subscription_plan(text,text,bigint) to authenticated;
grant execute on function public.admin_generate_monthly_subscription_invoices(date) to authenticated;
grant execute on function public.admin_subscription_report(date) to authenticated;
grant execute on function public.admin_subscription_transaction_report(date) to authenticated;
grant execute on function public.admin_record_subscription_transaction(uuid,text,bigint,text,text) to authenticated;
grant execute on function public.admin_finance_market_trend(date,text,text) to authenticated;
grant execute on function public.admin_finance_reconciliation(date) to authenticated;
