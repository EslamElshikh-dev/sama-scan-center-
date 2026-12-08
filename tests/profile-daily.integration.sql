begin;
insert into samascan_growth.gbp_daily_ingest(token_hash) values (extensions.digest(repeat('e',64), 'sha256'));
set local role service_role;
do $test$
declare
  admin_token text := encode(extensions.gen_random_bytes(32), 'hex');
  marketing_token text := encode(extensions.gen_random_bytes(32), 'hex');
  reception_token text := encode(extensions.gen_random_bytes(32), 'hex');
  import_token text := repeat('e',64);
  today date := (now() at time zone 'Asia/Riyadh')::date;
  midnight timestamptz := today::timestamp at time zone 'Asia/Riyadh';
  contact_key uuid;
  phone_request uuid;
  report jsonb;
  yesterday jsonb;
  days jsonb := jsonb_build_array(
    jsonb_build_object('day', today-1, 'call_clicks', 0, 'direction_requests', 5),
    jsonb_build_object('day', today-3, 'call_clicks', 4, 'messaging_clicks', 1, 'direction_requests', 7)
  );
begin
  insert into samascan_auth.admins(username, password_hash, role) values
    ('profile_daily_marketing', extensions.crypt('fixture-only',extensions.gen_salt('bf',4)), 'marketing'),
    ('profile_daily_reception', extensions.crypt('fixture-only',extensions.gen_salt('bf',4)), 'reception');
  insert into samascan_auth.sessions(token_hash, username, expires_at) values
    (extensions.digest(admin_token, 'sha256'), 'admin', now() + interval '10 minutes'),
    (extensions.digest(marketing_token, 'sha256'), 'profile_daily_marketing', now() + interval '10 minutes'),
    (extensions.digest(reception_token, 'sha256'), 'profile_daily_reception', now() + interval '10 minutes');

  assert public.samascan_profile_daily_import(repeat('b',64),days)->>'code' = 'credentials', 'reject a forged importer';
  assert public.samascan_profile_daily_import(import_token,days)->>'importedDays' = '2', 'store only reported dates';
  assert public.samascan_profile_daily_import(import_token,days)->>'ok' = 'true', 'accept a retry';
  assert public.samascan_profile_daily_import(import_token,jsonb_build_array(
    jsonb_build_object('day', today-3, 'direction_requests', 9)
  ))->>'ok' = 'true', 'accept corrections with partial metrics';
  assert (select count(*) = 2 and max(direction_requests) = 9 from samascan_growth.gbp_daily_metrics)
    and (select messaging_clicks = 1 and call_clicks = 4 from samascan_growth.gbp_daily_metrics where day = today-3),
    'replay does not duplicate dates and partial series preserve prior known values';
  assert public.samascan_profile_daily_import(import_token,jsonb_build_array(
    jsonb_build_object('day', today, 'call_clicks', 1)
  ))->>'code' = 'invalid', 'Google data covers closed days only';

  insert into samascan_crm.contacts(name,phone,source)
  values ('DAILY PROFILE FIXTURE','+966500002401','website') returning id into contact_key;
  insert into samascan_crm.inquiries(contact_id,exam,source,stage,attribution,contact_method,created_at)
  values (contact_key,'سونار','whatsapp','new','{"channel":"google_business_profile"}','phone',midnight-interval '1 second')
  returning id into phone_request;
  insert into samascan_crm.inquiries(contact_id,exam,source,stage,attribution,contact_method,created_at) values
    (contact_key,'سونار','phone','new','{"channel":"google_business_profile"}','whatsapp',midnight),
    (contact_key,'سونار','phone','new','{"channel":"google_ads"}','phone',midnight);
  insert into samascan_crm.appointments(contact_id,inquiry_id,exam,resource,starts_at,ends_at,status) values
    (contact_key,phone_request,'سونار','US',now()+interval '1 day',now()+interval '1 day 30 minutes','confirmed');

  report := public.samascan_profile_daily_performance(admin_token,'profile_daily_performance','{"days":7}');
  yesterday := report->'data'->'days'->1;
  assert report->>'ok' = 'true' and jsonb_array_length(report->'data'->'days') = 7
    and report->'data'->'days'->0->>'day' = today::text, 'the range includes today in Riyadh';
  assert yesterday->'google' = '{"call_clicks":0,"messaging_clicks":null,"direction_requests":5}'
    and report->'data'->'days'->2->'google' = 'null',
    'reported zero, a missing metric and a missing date are distinct';
  assert yesterday->'crm' = '{"requests":1,"phone_requests":1,"whatsapp_requests":0,"confirmed":1}'
    and report->'data'->'days'->0->'crm' = '{"requests":1,"phone_requests":0,"whatsapp_requests":1,"confirmed":0}',
    'CRM uses request timestamps and actual recorded contact methods, scoped to the profile';
  assert report::text !~ '"(phone|contact_id|booking_reference|token_hash)"', 'patient identifiers stay in CRM';
  report := public.samascan_profile_daily_performance(marketing_token,'profile_daily_performance','{}');
  assert report->'data'->'days'->0->'crm' = 'null' and report->'data'->'days'->1->'google'->>'call_clicks' = '0',
    'marketing sees Google data with CRM aggregates restricted';
  assert public.samascan_profile_daily_performance(reception_token,'profile_daily_performance','{}')->>'code' = 'forbidden';
  assert public.samascan_profile_daily_performance('invalid','profile_daily_performance','{}')->>'code' = 'credentials';
  assert public.samascan_profile_daily_performance(admin_token,'profile_daily_performance','{"days":31}')->>'code' = 'invalid';
end;
$test$;
rollback;
