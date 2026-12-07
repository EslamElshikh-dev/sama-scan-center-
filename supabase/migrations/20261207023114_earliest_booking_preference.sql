-- Explicit flexible requests use the existing nullable preference columns.
-- The original validation and request fingerprint remain unchanged for dated requests.
create or replace function public.samascan_booking_intake(payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $intake$
declare
 request_key uuid; person_name text; normalized_phone text; exam_name text;
 schedule_preference text:=coalesce(payload->>'schedule_preference','preferred');
 preferred_day date; preferred_period text; attribution_data jsonb; channel text; acquisition text;
 fingerprint text; phone_digest text; bucket_name text; hit_count integer;
 person_id uuid; inquiry_key uuid; reference_code text; owner_name text;
 followup_time timestamp; today date:=(now() at time zone 'Asia/Riyadh')::date;
 existing samascan_crm.booking_submissions%rowtype;
begin
 if payload is null or jsonb_typeof(payload)<>'object' or payload->'consent' is distinct from 'true'::jsonb
  or coalesce(payload->>'company','')<>'' then return jsonb_build_object('ok',false,'code','invalid'); end if;
 request_key:=(payload->>'request_id')::uuid;
 person_name:=trim(payload->>'name'); exam_name:=payload->>'exam';
 normalized_phone:=regexp_replace(translate(payload->>'phone','٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'),'[\s()-]','','g');
 if normalized_phone like '05%' then normalized_phone:='+966'||substr(normalized_phone,2);
 elsif normalized_phone like '00966%' then normalized_phone:='+'||substr(normalized_phone,3);
 elsif normalized_phone like '966%' then normalized_phone:='+'||normalized_phone; end if;
 preferred_day:=(payload->>'requested_date')::date; preferred_period:=payload->>'requested_period';
 attribution_data:=payload->'attribution'; channel:=attribution_data->>'channel';
 if request_key is null or person_name is null or char_length(person_name) not between 2 and 100
  or normalized_phone is null or normalized_phone !~ '^\+9665[0-9]{8}$'
  or exam_name is null or exam_name not in ('رنين مغناطيسي','سونار','دوبلر','سونار 3D / 4D')
  or schedule_preference not in ('earliest','preferred')
  or (schedule_preference='earliest' and (preferred_day is not null or preferred_period is not null))
  or (schedule_preference='preferred' and
      (preferred_day is null or preferred_day<today or preferred_day>today+60 or extract(dow from preferred_day)=5
       or preferred_period is null or preferred_period not in ('morning','afternoon','evening')))
  or attribution_data is null or jsonb_typeof(attribution_data)<>'object'
  or channel is null or channel not in ('google_business_profile','google_ads','google_organic','social','referral','campaign','direct')
  or octet_length(attribution_data::text)>1800 then return jsonb_build_object('ok',false,'code','invalid'); end if;
 -- Store only bounded attribution fields; no query strings or Google click identifiers.
 attribution_data:=jsonb_build_object('channel',channel,'source',left(coalesce(attribution_data->>'source',''),128),
  'medium',left(coalesce(attribution_data->>'medium',''),128),'campaign',left(coalesce(attribution_data->>'campaign',''),128),
  'content',left(coalesce(attribution_data->>'content',''),128),'landingPage',left(split_part(coalesce(attribution_data->>'landingPage',''), '?',1),200),
  'referrerHost',left(coalesce(attribution_data->>'referrerHost',''),200));
 acquisition:=case when channel in ('google_business_profile','google_ads','google_organic') then 'google' when channel='social' then 'social' else 'website' end;
 fingerprint:=encode(extensions.digest(jsonb_build_array(person_name,normalized_phone,exam_name,preferred_day,preferred_period)::text,'sha256'),'hex');
 phone_digest:=encode(extensions.digest(normalized_phone,'sha256'),'hex');
 -- Serializes retries, duplicate detection and the small public rate-limit bucket.
 perform pg_advisory_xact_lock(hashtext('samascan-public-intake'));
 select * into existing from samascan_crm.booking_submissions where request_id=request_key;
 if found then
  if existing.input_hash<>fingerprint then return jsonb_build_object('ok',false,'code','invalid'); end if;
  select booking_reference into reference_code from samascan_crm.inquiries where id=existing.inquiry_id;
  return jsonb_build_object('ok',true,'reference',reference_code);
 end if;
 foreach bucket_name in array array['global','phone:'||phone_digest] loop
  insert into samascan_crm.booking_limits(bucket,started_at,hits) values(bucket_name,now(),1)
  on conflict(bucket) do update set
   hits=case when booking_limits.started_at<now()-interval '1 hour' then 1 else booking_limits.hits+1 end,
   started_at=case when booking_limits.started_at<now()-interval '1 hour' then now() else booking_limits.started_at end
  returning hits into hit_count;
  if hit_count>(case when bucket_name='global' then 120 else 4 end) then return jsonb_build_object('ok',false,'code','rate_limit'); end if;
 end loop;
 delete from samascan_crm.booking_limits where started_at<now()-interval '1 day';
 select s.inquiry_id into inquiry_key from samascan_crm.booking_submissions s join samascan_crm.inquiries n on n.id=s.inquiry_id
 where s.input_hash=fingerprint and s.created_at>now()-interval '30 minutes' and n.stage in ('new','contacting','waiting')
 order by s.created_at desc limit 1;
 if inquiry_key is not null then
  insert into samascan_crm.booking_submissions(request_id,inquiry_id,input_hash) values(request_key,inquiry_key,fingerprint);
  select booking_reference into reference_code from samascan_crm.inquiries where id=inquiry_key;
  return jsonb_build_object('ok',true,'reference',reference_code);
 end if;
 -- Existing contact identity and original source are preserved.
 insert into samascan_crm.contacts(name,phone,source) values(person_name,normalized_phone,acquisition)
 on conflict(phone) do update set active=true,updated_at=now(),version=contacts.version+1 returning id into person_id;
 select u.username into owner_name from samascan_auth.admins u where u.active and u.role in ('reception','admin')
 order by (u.role='reception') desc,(select count(*) from samascan_crm.tasks t where t.owner=u.username and t.status='open'),u.username limit 1;
 if owner_name is null then raise check_violation; end if;
 reference_code:='SS-'||upper(encode(extensions.gen_random_bytes(6),'hex'));
 insert into samascan_crm.inquiries(contact_id,exam,source,owner,booking_reference,requested_date,requested_period,attribution,note)
 values(person_id,exam_name,acquisition,owner_name,reference_code,preferred_day,preferred_period,attribution_data,'اسم مقدم طلب الموقع: '||person_name) returning id into inquiry_key;
 followup_time:=(now() at time zone 'Asia/Riyadh')+interval '15 minutes';
 loop
  if extract(dow from followup_time)=5 or followup_time::time>=time '21:00' then followup_time:=date_trunc('day',followup_time)+interval '1 day 9 hours';
  elsif followup_time::time<time '09:00' then followup_time:=date_trunc('day',followup_time)+interval '9 hours';
  else exit; end if;
 end loop;
 insert into samascan_crm.tasks(contact_id,inquiry_id,title,due_at,owner,priority,kind)
 values(person_id,inquiry_key,'تأكيد طلب الموقع · '||reference_code,followup_time at time zone 'Asia/Riyadh',owner_name,'high','website_intake');
 insert into samascan_crm.booking_submissions(request_id,inquiry_id,input_hash) values(request_key,inquiry_key,fingerprint);
 insert into samascan_crm.audit(actor,action,entity,record_id) values('website','create','inquiries',inquiry_key::text);
 return jsonb_build_object('ok',true,'reference',reference_code);
exception when check_violation or not_null_violation or invalid_text_representation or datetime_field_overflow then
 return jsonb_build_object('ok',false,'code','invalid');
end; $intake$;
revoke all on function public.samascan_booking_intake(jsonb) from public,anon,authenticated;
grant execute on function public.samascan_booking_intake(jsonb) to service_role;
