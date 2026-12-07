-- Disposable metrics and request fixtures. All data is rolled back.
begin;
set local role service_role;
do $test$
declare
  admin_token text := encode(extensions.gen_random_bytes(32), 'hex');
  marketing_token text := encode(extensions.gen_random_bytes(32), 'hex');
  today date := (now() at time zone 'Asia/Riyadh')::date;
  current_month date := date_trunc('month', today::timestamp)::date;
  previous_month date := (current_month - interval '1 month')::date;
  contact_key uuid;
  web_request uuid;
  phone_request uuid;
  report jsonb;
  current_period jsonb;
begin
  insert into samascan_auth.admins(username, password_hash, role)
  values ('profile_monthly_marketing', extensions.crypt('local-only',extensions.gen_salt('bf',4)), 'marketing');
  insert into samascan_auth.sessions(token_hash, username, expires_at) values
    (extensions.digest(admin_token, 'sha256'), 'admin', now() + interval '10 minutes'),
    (extensions.digest(marketing_token, 'sha256'), 'profile_monthly_marketing', now() + interval '10 minutes');
  insert into samascan_growth.gbp_monthly_metrics(month_start,complete,calls,chat_clicks,directions,website_clicks,views,google_bookings)
  values (previous_month,true,31,7,24,11,100,0), (current_month,false,9,1,5,3,59,0);
  insert into samascan_crm.contacts(name,phone,source)
  values ('LOCAL MONTHLY PROFILE','+966500002400','website') returning id into contact_key;
  insert into samascan_crm.inquiries(contact_id,exam,source,stage,attribution,booking_reference)
  values (contact_key,'سونار','website','new','{"channel":"google_business_profile"}','SS-ABCDEF012400') returning id into web_request;
  insert into samascan_crm.inquiries(contact_id,exam,source,stage,attribution,contact_method)
  values (contact_key,'سونار','phone','new','{"channel":"google_business_profile"}','phone') returning id into phone_request;
  insert into samascan_crm.inquiries(contact_id,exam,source,stage,attribution,created_at) values
    (contact_key,'سونار','website','new','{"channel":"google_ads"}',now()),
    (contact_key,'سونار','website','new','{"channel":"google_business_profile"}',(current_month::timestamp at time zone 'Asia/Riyadh') - interval '1 second');
  insert into samascan_crm.appointments(contact_id,inquiry_id,exam,resource,starts_at,ends_at,status) values
    (contact_key,web_request,'سونار','US',now()-interval '2 hours',now()-interval '90 minutes','cancelled'),
    (contact_key,web_request,'سونار','US',now()-interval '1 hour',now()-interval '30 minutes','completed'),
    (contact_key,phone_request,'سونار','US',now()+interval '1 day',now()+interval '1 day 30 minutes','confirmed');

  report := public.samascan_profile_performance(admin_token,'profile_performance','{}');
  current_period := report->'data'->'periods'->0;
  assert report->>'ok' = 'true' and current_period->>'from' = current_month::text and current_period->>'to' = today::text,
    'default period is the current month through the Riyadh day';
  assert current_period->'google'->>'calls' = '9' and current_period->'google'->>'complete' = 'false'
    and report->'data'->'periods'->1->'google'->>'complete' = 'true',
    'partial and complete Google snapshots remain explicit';
  assert current_period->'crm' = '{"all_requests":3,"profile_requests":2,"profile_web_requests":1,"profile_confirmed":2,"profile_attended":1}',
    'profile outcomes follow the request cohort and count each request once';
  assert report->'data'->'periods'->1->'crm'->>'profile_requests' = '1', 'the Riyadh month boundary is respected';
  assert report::text !~ '"(phone|contact_id|booking_reference|token_hash)"', 'no patient identifiers are returned';
  report := public.samascan_profile_performance(marketing_token,'profile_performance','{}');
  assert report->'data'->'periods'->0->'google'->>'calls' = '9'
    and report->'data'->'periods'->0->'crm' = 'null', 'marketing can see Google metrics without CRM outcomes';
  report := public.samascan_profile_performance('invalid','profile_performance','{}');
  assert report->>'code' = 'credentials', 'credentials are required';
  assert not has_function_privilege('anon','public.samascan_profile_performance(text,text,jsonb)','EXECUTE'),
    'the browser cannot call the RPC directly';
end;
$test$;
rollback;
