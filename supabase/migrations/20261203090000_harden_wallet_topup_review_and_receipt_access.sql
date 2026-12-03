-- Safely repair wallet top-up review invariants.
-- A request is locked; balance + ledger + status updates run in one transaction.
-- Existing requests and wallet balances are preserved.
create or replace function public.review_wallet_topup(
  p_request_id uuid,
  p_approve boolean,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_req public.wallet_topup_requests%rowtype;
  v_rows integer;
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Super admin only';
  end if;
  if p_request_id is null or p_approve is null then
    raise exception 'Invalid top-up review request';
  end if;

  select *
    into v_req
    from public.wallet_topup_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'Top-up request not found';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'Request already reviewed';
  end if;

  if p_approve then
    if v_req.receipt_path is null
       or split_part(v_req.receipt_path, '/', 1) <> v_req.user_id::text
       or not exists (
         select 1
           from storage.objects o
          where o.bucket_id = 'wallet-receipts'
            and o.name = v_req.receipt_path
       ) then
      raise exception 'A valid payment receipt is required before approval';
    end if;

    insert into public.wallets(user_id, balance_iqd)
    values (v_req.user_id, 0)
    on conflict (user_id) do nothing;

    -- Ensure retries cannot duplicate the credit. The unique idempotency key
    -- is authoritative; balance is changed only when this insert is new.
    insert into public.wallet_ledger(
      wallet_user_id, entry_type, amount_iqd, direction,
      reference_type, reference_id, idempotency_key, note, created_by
    )
    values (
      v_req.user_id, 'topup', v_req.amount_iqd, 'credit',
      'wallet_topup_request', v_req.id, 'topup:' || v_req.id::text,
      'Admin-approved wallet top-up after receipt verification', auth.uid()
    )
    on conflict (idempotency_key) do nothing;

    get diagnostics v_rows = row_count;
    if v_rows = 1 then
      update public.wallets
         set balance_iqd = balance_iqd + v_req.amount_iqd,
             updated_at = now()
       where user_id = v_req.user_id;
      get diagnostics v_rows = row_count;
      if v_rows <> 1 then
        raise exception 'Wallet account could not be initialized';
      end if;
    end if;
  end if;

  update public.wallet_topup_requests
     set status = case when p_approve
                       then 'approved'::public.record_status
                       else 'rejected'::public.record_status end,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         note = case
           when p_admin_note is null or btrim(p_admin_note) = '' then note
           else concat_ws(E'\n', note, 'Admin: ' || btrim(p_admin_note))
         end
   where id = p_request_id
     and status = 'pending';

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Top-up request was already reviewed';
  end if;

  insert into public.notifications(user_id, title, body, kind)
  values (
    v_req.user_id,
    case when p_approve then 'جزدان پڕکرایەوە' else 'داواکاری جزدان ڕەتکرایەوە' end,
    case when p_approve
      then 'وەسڵ پشتڕاست کرایەوە و بڕی داواکراو بۆ جزدان زیاد کرا.'
      else coalesce(nullif(btrim(p_admin_note), ''), 'داواکارییەکەت پەسەند نەکرا.')
    end,
    case when p_approve then 'wallet_topup_approved' else 'wallet_topup_rejected' end
  );

  insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    case when p_approve then 'approve_topup' else 'reject_topup' end,
    'wallet_topup_request',
    v_req.id,
    jsonb_build_object(
      'amount_iqd', v_req.amount_iqd,
      'receipt_path', v_req.receipt_path,
      'user_id', v_req.user_id
    )
  );
end;
$function$;

revoke all on function public.review_wallet_topup(uuid, boolean, text) from public, anon;
grant execute on function public.review_wallet_topup(uuid, boolean, text) to authenticated;

-- Explicit storage read policy for the private receipt bucket:
-- requester reads only own objects; active super-admin can read all receipts.
drop policy if exists wallet_receipts_owner_or_admin_read on storage.objects;
create policy wallet_receipts_owner_or_admin_read
on storage.objects
for select
to authenticated
using (
  bucket_id = 'wallet-receipts'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.is_super_admin())
  )
);
