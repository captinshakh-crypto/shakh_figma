-- Exclude checkout-estimate reversals from actual commission refunds.
-- Only count ledger rows that represent refunding previously charged commissions.
CREATE OR REPLACE FUNCTION public.admin_finance_market_trend(p_period_start date, p_metric text, p_entity_kind text DEFAULT 'all'::text)
 RETURNS TABLE(day date, entity_kind text, entity_id uuid, entity_label text, value_iqd numeric)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      and (coalesce(wl.idempotency_key,'') like 'merchant-commission-refund:%' or coalesce(wl.idempotency_key,'') like 'captain-delivery-commission-refund:%' or coalesce(wl.idempotency_key,'') like 'captain-commission-refund:%' or wl.reference_type in ('merchant_commission_refund','captain_commission_refund'))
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

CREATE OR REPLACE FUNCTION public.admin_finance_reconciliation(p_period_start date)
 RETURNS TABLE(category text, label text, wallet_debits_iqd bigint, platform_ledger_iqd bigint, refunds_iqd bigint, difference_iqd bigint, transactions_count bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      and (coalesce(wl.idempotency_key,'') like 'merchant-commission-refund:%' or coalesce(wl.idempotency_key,'') like 'captain-delivery-commission-refund:%' or coalesce(wl.idempotency_key,'') like 'captain-commission-refund:%' or wl.reference_type in ('merchant_commission_refund','captain_commission_refund'))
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
