-- Automated subscription due and overdue notifications.
alter table public.subscription_invoices
  add column if not exists last_reminder_sent_on date,
  add column if not exists reminder_count integer not null default 0
    check (reminder_count >= 0);

create index if not exists subscription_invoices_reminder_due_idx
  on public.subscription_invoices (due_on, last_reminder_sent_on)
  where status in ('unpaid','partial');

create or replace function private.send_subscription_due_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_today date := timezone('Asia/Baghdad', now())::date;
  v_invoice record;
  v_sent integer := 0;
  v_paid bigint;
  v_refunded bigint;
begin
  for v_invoice in
    select
      i.id,
      i.user_id,
      i.amount_iqd,
      i.due_on,
      coalesce(t.paid_iqd, 0)::bigint as paid_iqd,
      coalesce(t.refunded_iqd, 0)::bigint as refunded_iqd
    from public.subscription_invoices i
    left join lateral (
      select
        coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'payment'), 0)::bigint as paid_iqd,
        coalesce(sum(st.amount_iqd) filter (where st.transaction_type = 'refund'), 0)::bigint as refunded_iqd
      from public.subscription_transactions st
      where st.invoice_id = i.id
    ) t on true
    where i.status in ('unpaid','partial')
      and i.due_on <= v_today + 2
      and (
        i.due_on = v_today + 2
        or i.due_on = v_today
        or (i.due_on < v_today and mod((v_today - i.due_on), 7) = 0)
      )
      and i.last_reminder_sent_on is distinct from v_today
    order by i.due_on, i.created_at
    for update of i
  loop
    v_paid := v_invoice.paid_iqd;
    v_refunded := v_invoice.refunded_iqd;

    if greatest(v_invoice.amount_iqd - (v_paid - v_refunded), 0) <= 0 then
      continue;
    end if;

    insert into public.notifications (user_id, title, body, kind)
    values (
      v_invoice.user_id,
      case
        when v_invoice.due_on < v_today then 'ئابونەی مانگانەت دواکەوتووە'
        when v_invoice.due_on = v_today then 'ئەمڕۆ دوا ڕۆژی پارەدانی ئابونەیە'
        else 'یادەوەری ئابونەی مانگانە'
      end,
      case
        when v_invoice.due_on < v_today then
          'ئابونەی مانگی ' || to_char(v_invoice.due_on, 'YYYY-MM') ||
          ' دواکەوتووە. بڕی ماوە: ' ||
          greatest(v_invoice.amount_iqd - (v_paid - v_refunded), 0)::text || ' دینار.'
        when v_invoice.due_on = v_today then
          'ئەمڕۆ دوا ڕۆژی پارەدانی ئابونەی مانگی ' ||
          to_char(v_invoice.due_on, 'YYYY-MM') || ' ـە. بڕی ماوە: ' ||
          greatest(v_invoice.amount_iqd - (v_paid - v_refunded), 0)::text || ' دینار.'
        else
          'دوو ڕۆژ ماوە بۆ دوا ڕۆژی پارەدانی ئابونەی مانگی ' ||
          to_char(v_invoice.due_on, 'YYYY-MM') || '. بڕی ماوە: ' ||
          greatest(v_invoice.amount_iqd - (v_paid - v_refunded), 0)::text || ' دینار.'
      end,
      'subscription_due_reminder'
    );

    update public.subscription_invoices
    set last_reminder_sent_on = v_today,
        reminder_count = reminder_count + 1,
        updated_at = now()
    where id = v_invoice.id;

    v_sent := v_sent + 1;
  end loop;

  return v_sent;
end;
$function$;

revoke all on function private.send_subscription_due_reminders() from public, anon, authenticated;

select cron.unschedule(jobid)
from cron.job
where jobname = 'shakh-subscription-due-reminders';



create or replace function private.notify_subscription_transaction_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period_start date;
begin
  select period_start into v_period_start
  from public.subscription_invoices
  where id = new.invoice_id;

  insert into public.notifications (user_id, title, body, kind)
  values (
    new.user_id,
    case when new.transaction_type = 'refund'
      then 'گەڕاندنەوەی پارەی ئابونە تۆمار کرا'
      else 'پارەدانی ئابونە تۆمار کرا'
    end,
    case when new.transaction_type = 'refund'
      then 'بڕی ' || new.amount_iqd::text || ' دینار لە ئابونەی مانگی ' ||
        to_char(v_period_start, 'YYYY-MM') || ' گەڕێندرایەوە.'
      else 'پارەدانی ' || new.amount_iqd::text || ' دینار بۆ ئابونەی مانگی ' ||
        to_char(v_period_start, 'YYYY-MM') || ' تۆمار کرا.'
    end,
    case when new.transaction_type = 'refund'
      then 'subscription_refund'
      else 'subscription_payment'
    end
  );
  return new;
end;
$function$;

revoke all on function private.notify_subscription_transaction_created() from public, anon, authenticated;

drop trigger if exists subscription_transaction_notification on public.subscription_transactions;
create trigger subscription_transaction_notification
after insert on public.subscription_transactions
for each row execute function private.notify_subscription_transaction_created();

select cron.schedule(
  'shakh-subscription-due-reminders',
  '0 6 * * *',
  'select private.send_subscription_due_reminders();'
);
