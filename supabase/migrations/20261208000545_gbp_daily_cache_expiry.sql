-- Business Profile API values are cached only for the rolling daily report.
-- Hosted Supabase has pg_cron. Local database replay does not require it.
do $cache_expiry$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule(
      'samascan-gbp-daily-cache-expiry',
      '17 * * * *',
      $command$
        delete from samascan_growth.gbp_daily_metrics
        where day < (now() at time zone 'Asia/Riyadh')::date - 29
          or captured_at <= now() - interval '29 days 22 hours';
      $command$
    );
  end if;
end;
$cache_expiry$;
