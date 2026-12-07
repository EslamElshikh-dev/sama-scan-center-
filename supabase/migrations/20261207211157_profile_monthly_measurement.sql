-- Private monthly snapshots read through the existing dashboard session.
create table samascan_growth.gbp_monthly_metrics (
  month_start date primary key check (extract(day from month_start) = 1),
  captured_at timestamptz not null default now(),
  complete boolean not null,
  calls integer not null check (calls >= 0),
  chat_clicks integer not null check (chat_clicks >= 0),
  directions integer not null check (directions >= 0),
  website_clicks integer not null check (website_clicks >= 0),
  views integer not null check (views >= 0),
  google_bookings integer not null check (google_bookings >= 0)
);

alter table samascan_growth.gbp_monthly_metrics enable row level security;
revoke all on samascan_growth.gbp_monthly_metrics from public, anon, authenticated, service_role;
grant select, insert, update on samascan_growth.gbp_monthly_metrics to service_role;

create function public.samascan_profile_performance(session_token text, action text, payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security invoker set search_path = '' as $report$
declare
  actor_role text;
  today date := (now() at time zone 'Asia/Riyadh')::date;
  result jsonb;
begin
  if session_token is null or session_token !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'credentials');
  end if;
  select u.role into actor_role
  from samascan_auth.sessions s
  join samascan_auth.admins u on u.username = s.username
  where s.token_hash = extensions.digest(session_token, 'sha256') and s.expires_at > now() and u.active;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'credentials');
  end if;
  if actor_role not in ('admin', 'marketing') then
    return jsonb_build_object('ok', false, 'code', 'forbidden');
  end if;
  if action is distinct from 'profile_performance' or jsonb_typeof(payload) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;

  with recent_snapshots as (
    select month_start
    from samascan_growth.gbp_monthly_metrics
    where month_start <= today
    order by month_start desc limit 3
  ), report_months as (
    select date_trunc('month', today::timestamp)::date as month_start
    union select month_start from recent_snapshots
  ), periods as (
    select month_start, least(today, (month_start + interval '1 month - 1 day')::date) as end_day
    from report_months
  )
  select jsonb_agg(jsonb_build_object(
    'from', p.month_start,
    'to', p.end_day,
    'google', case when g.month_start is not null then jsonb_build_object(
      'captured_at', g.captured_at, 'complete', g.complete, 'calls', g.calls,
      'chat_clicks', g.chat_clicks, 'directions', g.directions, 'website_clicks', g.website_clicks,
      'views', g.views, 'google_bookings', g.google_bookings
    ) end,
    'crm', case when actor_role = 'admin' then (
      select jsonb_build_object(
        'all_requests', count(*),
        'profile_requests', count(*) filter (where i.attribution->>'channel' = 'google_business_profile'),
        'profile_web_requests', count(*) filter (
          where i.attribution->>'channel' = 'google_business_profile' and i.booking_reference is not null
        ),
        'profile_confirmed', count(*) filter (
          where i.attribution->>'channel' = 'google_business_profile' and exists (
            select 1 from samascan_crm.appointments a
            where a.inquiry_id = i.id and (
              a.status = 'confirmed' or (a.status in ('attended','completed') and a.starts_at <= now())
            )
          )
        ),
        'profile_attended', count(*) filter (
          where i.attribution->>'channel' = 'google_business_profile' and exists (
            select 1 from samascan_crm.appointments a
            where a.inquiry_id = i.id and a.status in ('attended','completed') and a.starts_at <= now()
          )
        )
      )
      from samascan_crm.inquiries i
      where i.created_at >= (p.month_start::timestamp at time zone 'Asia/Riyadh')
        and i.created_at < ((p.end_day + 1)::timestamp at time zone 'Asia/Riyadh')
    ) end
  ) order by p.month_start desc) into result
  from periods p left join samascan_growth.gbp_monthly_metrics g using (month_start);

  return jsonb_build_object('ok', true, 'data', jsonb_build_object('periods', result, 'updatedAt', now()));
end;
$report$;

revoke all on function public.samascan_profile_performance(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.samascan_profile_performance(text, text, jsonb) to service_role;
