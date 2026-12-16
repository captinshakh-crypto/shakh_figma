-- Require the current authenticated user to still be an active captain
-- before settling an order as its assigned captain. Super Admin settlement
-- remains available. Commission and wallet formulas are unchanged.

create or replace function public.settle_delivered_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order public.orders%rowtype;
  v_admin_id uuid;
  v_reward_owner uuid;
  v_merchant_owner uuid;
  v_merchant_commission bigint := 0;
  v_balance bigint;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select *
    into v_order
    from public.orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'Order not found';
  end if;
  if v_order.settled_at is not null then
    raise exception 'Order already settled';
  end if;
  if v_order.status <> 'delivered' then
    raise exception 'Order must be marked delivered first';
  end if;

  if not public.is_super_admin() then
    if public.current_app_role() <> 'captain'
       or v_order.captain_user_id is distinct from auth.uid() then
      raise exception 'Only an active assigned captain or Super Admin can settle this order';
    end if;
  end if;

  select id
    into v_admin_id
    from public.profiles
   where role = 'super_admin' and is_active = true
   order by created_at asc
   limit 1;

  if v_admin_id is null then
    raise exception 'Super admin account is not initialized';
  end if;

  if v_order.merchant_id is not null then
    select user_id
      into v_merchant_owner
      from public.merchant_profiles
     where id = v_order.merchant_id;

    select coalesce(sum(merchant_commission_line_snapshot_iqd), 0)
      into v_merchant_commission
      from public.order_items
     where order_id = v_order.id;

    if v_merchant_owner is null then
      raise exception 'Merchant account is unavailable';
    end if;

    if v_merchant_commission > 0 then
      select balance_iqd
        into v_balance
        from public.wallets
       where user_id = v_merchant_owner
       for update;

      if coalesce(v_balance, 0) < v_merchant_commission then
        raise exception 'Merchant wallet has insufficient balance for product commissions';
      end if;

      update public.wallets
         set balance_iqd = balance_iqd - v_merchant_commission,
             updated_at = now()
       where user_id = v_merchant_owner
         and balance_iqd >= v_merchant_commission;

      if not found then
        raise exception 'Merchant wallet debit failed';
      end if;

      insert into public.wallet_ledger (
        wallet_user_id, entry_type, amount_iqd, direction,
        reference_type, reference_id, idempotency_key, note, created_by
      )
      values (
        v_merchant_owner, 'merchant_commission', v_merchant_commission, 'debit',
        'delivered_order_product_commission', v_order.id,
        'delivered-product-commission:' || v_order.id::text,
        'Per-product commission charged after delivery', auth.uid()
      );

      insert into public.notifications (user_id, title, body, kind)
      values (
        v_merchant_owner,
        'کۆمسیۆنی فرۆشتن لە جزدان کەمکرایەوە',
        'لیستی کاڵا فرۆشراوەکان و کۆی کۆمسیۆنی ئەم داواکارییە لە بەشی داواکارییەکان ببینە.',
        'merchant_commission_debit'
      );
    end if;
  end if;

  insert into public.platform_revenue_ledger (
    revenue_type, source_ledger_id, order_id, amount_iqd, created_at, note
  )
  select
    case
      when wl.entry_type::text = 'merchant_commission' then 'merchant_product_commission'
      when wl.entry_type::text = 'platform_delivery_share' then 'captain_delivery_share'
    end,
    wl.id, wl.reference_id, wl.amount_iqd, wl.created_at,
    'Recognized from actual wallet debit'
  from public.wallet_ledger wl
  where wl.reference_id = v_order.id
    and wl.direction = 'debit'
    and wl.entry_type::text in ('merchant_commission', 'platform_delivery_share')
  on conflict (source_ledger_id) do nothing;

  if v_order.reward_campaign_id is not null and v_order.reward_amount_iqd > 0 then
    select owner_user_id
      into v_reward_owner
      from public.reward_campaigns
     where id = v_order.reward_campaign_id;

    if v_reward_owner is null then
      raise exception 'Referral link owner is unavailable';
    end if;

    insert into public.wallets (user_id, balance_iqd)
    values (v_reward_owner, 0)
    on conflict (user_id) do nothing;

    update public.wallets
       set balance_iqd = balance_iqd + v_order.reward_amount_iqd,
           updated_at = now()
     where user_id = v_reward_owner;

    insert into public.wallet_ledger (
      wallet_user_id, entry_type, amount_iqd, direction,
      reference_type, reference_id, idempotency_key, note, created_by
    )
    values (
      v_reward_owner, 'reward_credit', v_order.reward_amount_iqd, 'credit',
      'order', v_order.id,
      'reward-credit:' || v_order.id::text,
      'Referral reward paid after delivered order', auth.uid()
    );

    insert into public.notifications (user_id, title, body, kind)
    values (
      v_reward_owner,
      'پارەی شێر و خەڵات زیاد کرا',
      'کۆمسیۆنی لینکەکەت بۆ جزدان زیاد کرا.',
      'reward_credit'
    );
  end if;

  update public.orders
     set merchant_commission_iqd = v_merchant_commission,
         settled_at = now()
   where id = v_order.id;

  insert into public.notifications (user_id, title, body, kind)
  values (
    v_admin_id,
    'داواکاری گەیاندن تەواو بوو',
    'کۆمسیۆنی دوکان و بەشی کاپتن لە تۆماری داهاتی شاخ زیاد کران؛ جزدانی کەسی سوپەر ئەدمین ناگۆڕێت.',
    'order_settled'
  );

  if v_order.captain_user_id is not null then
    insert into public.notifications (user_id, title, body, kind)
    values (
      v_order.captain_user_id,
      'گەیاندن تەواو بوو',
      'لیستی فرۆشتن و کۆمسیۆنی هەر کاڵایەک لە وردەکاریی داواکارییەکە ببینە.',
      'captain_earning'
    );
  end if;
end;
$function$;

revoke all on function public.settle_delivered_order(uuid) from public, anon;
grant execute on function public.settle_delivered_order(uuid) to authenticated;
