-- Harden financial request write paths without changing wallet formulas,
-- commission values, balances, existing rows, or customer-facing workflows.
--
-- The browser already submits top-ups and referral payouts through validated
-- SECURITY DEFINER RPCs. Direct table writes are unnecessary and bypass those
-- validations. SECURITY DEFINER functions remain owned by postgres and execute
-- their internal INSERT/UPDATE statements as the function owner.

-- 1) Remove direct authenticated request creation.
drop policy if exists payouts_insert_self on public.payout_requests;
drop policy if exists topups_insert_self on public.wallet_topup_requests;

-- 2) Remove direct table mutation privileges. Reads remain available through
-- the existing owner/Super-Admin SELECT policies. Trusted RPCs are unaffected.
revoke all on table public.payout_requests from anon, authenticated;
revoke all on table public.wallet_topup_requests from anon, authenticated;

-- These two request tables are read-only through the Data API for logged-in
-- users. All mutations go through the validated SECURITY DEFINER RPCs.
grant select on table public.payout_requests to authenticated;
grant select on table public.wallet_topup_requests to authenticated;

-- Direct Super-Admin UPDATEs could change payout status without atomically
-- debiting the referral wallet and writing the corresponding ledger entries.
drop policy if exists payouts_admin_update on public.payout_requests;

-- 3) A single uploaded receipt object can back only one top-up request.
-- Production preflight on 2026-12-15 found 7 non-null receipt paths, all unique;
-- 6 historical rows have no receipt path and remain untouched.
do $$
begin
  if exists (
    select 1
    from public.wallet_topup_requests
    where receipt_path is not null
    group by receipt_path
    having count(*) > 1
  ) then
    raise exception 'Duplicate wallet top-up receipt paths exist; reconcile them before applying this migration';
  end if;
end;
$$;

create unique index if not exists wallet_topup_requests_receipt_path_unique_idx
  on public.wallet_topup_requests (receipt_path)
  where receipt_path is not null;

-- 4) Preserve the existing top-up flow while preventing replay of the same
-- receipt object. The unique index is the final concurrency-safe guard.
create or replace function public.request_wallet_topup(
  p_amount_iqd bigint,
  p_note text default null,
  p_receipt_path text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_amount_iqd is null or p_amount_iqd <= 0 then
    raise exception 'Amount must be positive';
  end if;

  if p_receipt_path is null
     or split_part(p_receipt_path, '/', 1) <> auth.uid()::text
     or length(p_receipt_path) > 500
     or not exists (
       select 1
       from storage.objects o
       where o.bucket_id = 'wallet-receipts'
         and o.name = p_receipt_path
     ) then
    raise exception 'Upload a valid payment receipt before submitting the top-up request';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(auth.uid()::text || ':wallet-topup-receipt:' || p_receipt_path, 0)
  );

  if exists (
    select 1
    from public.wallet_topup_requests r
    where r.receipt_path = p_receipt_path
  ) then
    raise exception 'This payment receipt has already been submitted';
  end if;

  insert into public.wallet_topup_requests (user_id, amount_iqd, note, receipt_path)
  values (auth.uid(), p_amount_iqd, p_note, p_receipt_path)
  returning id into v_id;

  insert into public.notifications (user_id, title, body, kind)
  values (
    auth.uid(),
    'داواکاری جزدان نێردرا',
    'وەسڵی پارەدان و داواکاری پڕکردنەوە نێردرا؛ لە چاوەڕوانی پشکنینی سوپەر ئەدمین دایە.',
    'wallet_topup_pending'
  );

  insert into public.notifications (user_id, title, body, kind)
  select
    id,
    'داواکاری نوێی جزدان',
    'داواکاری پڕکردنەوەی جزدان بە بڕی ' || p_amount_iqd::text || ' دینار لەگەڵ وەسڵ نێردرا.',
    'admin_wallet_topup_request'
  from public.profiles
  where role = 'super_admin' and is_active = true;

  return v_id;
end;
$function$;

-- 5) Re-check payout-link eligibility at settlement as defense in depth.
-- Amount calculation, 75/25 split, wallet debit, ledger entries, and manual
-- payment confirmation are intentionally unchanged.
create or replace function public.admin_mark_payout_paid(
  p_request_id uuid,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_req public.payout_requests%rowtype;
  v_rows integer;
  v_admin_id uuid;
  v_owner_net bigint;
  v_platform_share bigint;
begin
  if not public.is_super_admin() then
    raise exception 'Super admin only';
  end if;

  select *
    into v_req
    from public.payout_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'Payout request not found';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'Payout request already reviewed';
  end if;

  v_owner_net := floor(v_req.amount_iqd::numeric * 75 / 100)::bigint;
  v_platform_share := v_req.amount_iqd - v_owner_net;

  update public.wallets
     set balance_iqd = balance_iqd - v_req.amount_iqd,
         referral_balance_iqd = referral_balance_iqd - v_req.amount_iqd,
         updated_at = now()
   where user_id = v_req.requester_user_id
     and balance_iqd >= v_req.amount_iqd
     and referral_balance_iqd >= v_req.amount_iqd;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Insufficient referral wallet balance to settle payout';
  end if;

  insert into public.wallet_ledger (
    wallet_user_id, entry_type, amount_iqd, direction,
    reference_type, reference_id, idempotency_key, note, created_by
  )
  values (
    v_req.requester_user_id, 'payout_debit', v_req.amount_iqd, 'debit',
    'payout_request', v_req.id, 'payout-debit:' || v_req.id::text,
    'Full referral reward balance cashed out; 75% paid to owner and 25% retained by SHAKH',
    auth.uid()
  );

  select id
    into v_admin_id
    from public.profiles
   where role = 'super_admin' and is_active = true
   order by created_at asc
   limit 1;

  if v_admin_id is null then
    raise exception 'Super admin account is not initialized';
  end if;

  if v_platform_share > 0 then
    insert into public.wallets (user_id, balance_iqd)
    values (v_admin_id, 0)
    on conflict (user_id) do nothing;

    update public.wallets
       set balance_iqd = balance_iqd + v_platform_share,
           updated_at = now()
     where user_id = v_admin_id;

    insert into public.wallet_ledger (
      wallet_user_id, entry_type, amount_iqd, direction,
      reference_type, reference_id, idempotency_key, note, created_by
    )
    values (
      v_admin_id, 'admin_adjustment', v_platform_share, 'credit',
      'referral_platform_share', v_req.id,
      'referral-platform-share:' || v_req.id::text,
      '25% SHAKH platform share from referral reward payout',
      auth.uid()
    );
  end if;

  update public.payout_requests
     set status = 'approved',
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         paid_at = now(),
         owner_paid_iqd = v_owner_net,
         platform_share_iqd = v_platform_share,
         admin_note = coalesce(
           p_admin_note,
           'Manual 75% cash payment confirmed (' || v_owner_net::text || ' IQD); 25% SHAKH share (' || v_platform_share::text || ' IQD)'
         )
   where id = v_req.id;

  insert into public.notifications (user_id, title, body, kind)
  values (
    v_req.requester_user_id,
    'داواکاری خەڵات کاشکرایەوە',
    'لە کۆی ' || v_req.amount_iqd::text || ' دینار، ' ||
      v_owner_net::text || ' دینار (٧٥٪) وەک پارەدان بۆت تۆمار کرا؛ ' ||
      v_platform_share::text || ' دینار (٢٥٪) بۆ پلاتفۆرمی شاخ مایەوە.',
    'payout_paid'
  );

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'mark_full_referral_payout_paid',
    'payout_request',
    v_req.id,
    jsonb_build_object(
      'gross_amount_iqd', v_req.amount_iqd,
      'owner_paid_iqd', v_owner_net,
      'platform_share_iqd', v_platform_share,
      'payout_method', v_req.payout_method
    )
  );
end;
$function$;

-- 6) Re-assert that only authenticated users may call the request/review RPCs.
revoke all on function public.request_wallet_topup(bigint, text, text) from public, anon;
grant execute on function public.request_wallet_topup(bigint, text, text) to authenticated;

revoke all on function public.request_wallet_payout(bigint, text, text) from public, anon;
grant execute on function public.request_wallet_payout(bigint, text, text) to authenticated;

revoke all on function public.admin_mark_payout_paid(uuid, text) from public, anon;
grant execute on function public.admin_mark_payout_paid(uuid, text) to authenticated;

revoke all on function public.review_wallet_topup(uuid, boolean, text) from public, anon;
grant execute on function public.review_wallet_topup(uuid, boolean, text) to authenticated;
