-- Run the Shakh monitor independently of the web application every five minutes.
select cron.schedule(
  'shakh-ops-monitor-every-5-minutes',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'supabase_project_url'
        limit 1
      ) || '/functions/v1/shakh-ops-monitor',
      body := jsonb_build_object(
        'source', 'cron',
        'requested_at', now()
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-shakh-ops-auth', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'shakh_ops_monitor_secret'
          limit 1
        )
      ),
      timeout_milliseconds := 10000
    ) as request_id;
  $job$
);
