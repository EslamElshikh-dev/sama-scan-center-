create table samascan_growth.gbp_daily_metrics (
  day date primary key,
  call_clicks integer check (call_clicks >= 0),
  messaging_clicks integer check (messaging_clicks >= 0),
  direction_requests integer check (direction_requests >= 0),
  captured_at timestamptz not null default now(),
  check (num_nonnulls(call_clicks, messaging_clicks, direction_requests) > 0)
);

create table samascan_growth.gbp_daily_ingest (
  singleton boolean primary key default true check (singleton),
  token_hash bytea not null check (octet_length(token_hash) = 32)
);

alter table samascan_growth.gbp_daily_metrics enable row level security;
alter table samascan_growth.gbp_daily_ingest enable row level security;
revoke all on samascan_growth.gbp_daily_metrics, samascan_growth.gbp_daily_ingest from public, anon, authenticated, service_role;
grant select, insert, update on samascan_growth.gbp_daily_metrics to service_role;
grant select on samascan_growth.gbp_daily_ingest to service_role;

create function public.samascan_profile_daily_import(ingest_token text, days jsonb)
returns jsonb
language plpgsql security invoker set search_path = '' as $import$
declare
  today date := (now() at time zone 'Asia/Riyadh')::date;
  imported integer;
begin
  if ingest_token is null or ingest_token !~ '^[a-f0-9]{64}$' or not exists (
    select 1 from samascan_growth.gbp_daily_ingest
    where token_hash = extensions.digest(ingest_token, 'sha256')
  ) then
    return jsonb_build_object('ok', false, 'code', 'credentials');
  end if;
  if jsonb_typeof(days) is distinct from 'array' or jsonb_array_length(days) > 90 then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if exists (
    select 1 from jsonb_to_recordset(days) as d(day date, call_clicks integer, messaging_clicks integer, direction_requests integer)
    where d.day is null or d.day >= today or d.day < today - 120
      or num_nonnulls(d.call_clicks, d.messaging_clicks, d.direction_requests) = 0
      or least(d.call_clicks, d.messaging_clicks, d.direction_requests) < 0
  ) then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;

  insert into samascan_growth.gbp_daily_metrics as saved (day, call_clicks, messaging_clicks, direction_requests)
  select d.day, d.call_clicks, d.messaging_clicks, d.direction_requests
  from jsonb_to_recordset(days) as d(day date, call_clicks integer, messaging_clicks integer, direction_requests integer)
  order by d.day
  on conflict (day) do update set
    call_clicks = coalesce(excluded.call_clicks, saved.call_clicks),
    messaging_clicks = coalesce(excluded.messaging_clicks, saved.messaging_clicks),
    direction_requests = coalesce(excluded.direction_requests, saved.direction_requests),
    captured_at = excluded.captured_at
  where excluded.captured_at >= saved.captured_at;
  get diagnostics imported = row_count;
  return jsonb_build_object('ok', true, 'importedDays', imported);
exception when data_exception or cardinality_violation then
  return jsonb_build_object('ok', false, 'code', 'invalid');
end;
$import$;

create function public.samascan_profile_daily_performance(session_token text, action text, payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security invoker set search_path = '' as $report$
declare
  actor_role text;
  today date := (now() at time zone 'Asia/Riyadh')::date;
  window_days integer;
  result jsonb;
  latest_capture timestamptz;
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
  if action is distinct from 'profile_daily_performance' or jsonb_typeof(payload) is distinct from 'object'
    or (payload ? 'days' and (jsonb_typeof(payload->'days') <> 'number' or payload->>'days' not in ('7','14','30'))) then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  window_days := coalesce((payload->>'days')::integer, 14);

  with report_days as (
    select today - offset_days as day
    from generate_series(0, window_days - 1) offset_days
  ), requests_by_day as (
    select (i.created_at at time zone 'Asia/Riyadh')::date as day,
      count(*) as requests,
      count(*) filter (where i.contact_method = 'phone') as phone_requests,
      count(*) filter (where i.contact_method = 'whatsapp') as whatsapp_requests,
      count(*) filter (where exists (
        select 1 from samascan_crm.appointments a
        where a.inquiry_id = i.id and (
          a.status = 'confirmed' or (a.status in ('attended','completed') and a.starts_at <= now())
        )
      )) as confirmed
    from samascan_crm.inquiries i
    where actor_role = 'admin' and i.attribution->>'channel' = 'google_business_profile'
      and i.created_at >= ((today - (window_days - 1))::timestamp at time zone 'Asia/Riyadh')
      and i.created_at < ((today + 1)::timestamp at time zone 'Asia/Riyadh')
    group by 1
  )
  select jsonb_agg(jsonb_build_object(
    'day', p.day,
    'google', case when g.day is not null then jsonb_build_object(
      'call_clicks', g.call_clicks, 'messaging_clicks', g.messaging_clicks, 'direction_requests', g.direction_requests
    ) end,
    'crm', case when actor_role = 'admin' then jsonb_build_object(
      'requests', coalesce(r.requests, 0), 'phone_requests', coalesce(r.phone_requests, 0),
      'whatsapp_requests', coalesce(r.whatsapp_requests, 0), 'confirmed', coalesce(r.confirmed, 0)
    ) end
  ) order by p.day desc), max(g.captured_at) into result, latest_capture
  from report_days p
  left join samascan_growth.gbp_daily_metrics g using (day)
  left join requests_by_day r using (day);

  return jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'days', result, 'latestCapturedAt', latest_capture, 'updatedAt', now()
  ));
end;
$report$;

revoke all on function public.samascan_profile_daily_import(text, jsonb) from public, anon, authenticated;
revoke all on function public.samascan_profile_daily_performance(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.samascan_profile_daily_import(text, jsonb) to service_role;
grant execute on function public.samascan_profile_daily_performance(text, text, jsonb) to service_role;
