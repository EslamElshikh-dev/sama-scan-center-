begin;
set local role service_role;
do $$
declare
 token text:=encode(extensions.gen_random_bytes(32),'hex');
 today date:=(now() at time zone 'Asia/Riyadh')::date;
 received_day date:=today-1;
 payload jsonb;
 inquiry jsonb;
 saved_id uuid;
 report jsonb;
begin
 insert into samascan_auth.sessions(token_hash,username,expires_at)
 values(extensions.digest(token,'sha256'),'admin',now()+interval '10 minutes');
 payload:=jsonb_build_object(
  'request_id',extensions.gen_random_uuid(),'name','اختبار الوارد','phone','0500000491',
  'exam','سونار','kind','whatsapp','channel','google_ads',
  'campaign','sama_search_riyadh_202610','received_on',received_day);

 report:=public.samascan_contact_api(token,'contact_record',payload);
 assert report->>'ok'='true','late entry saves the real receipt date';
 saved_id:=(report->>'inquiry_id')::uuid;
 select to_jsonb(i) into inquiry from samascan_crm.inquiries i where id=saved_id;
 assert inquiry->>'received_on'=received_day::text and
  ((inquiry->>'created_at')::timestamptz at time zone 'Asia/Riyadh')::date=today,'the entry timestamp stays intact';
 assert (select count(*)=1 from samascan_crm.tasks where inquiry_id=saved_id and status='open'),'the new request has one follow-up';
 assert public.samascan_contact_api(token,'contact_record',payload||jsonb_build_object('received_on',today))->>'inquiry_id'=saved_id::text,'retry keeps the original inquiry';
 assert (select received_on=received_day from samascan_crm.inquiries where id=saved_id),'retry cannot change receipt day';

 report:=public.samascan_contact_api(token,'contact_metrics',jsonb_build_object('from',received_day,'to',today,'scope','sama_campaign'));
 assert report#>>'{data,daily,0,received_whatsapp}'='0' and report#>>'{data,daily,1,received_whatsapp}'='1','campaign daily report moves the receipt to the right day';
 assert report#>>'{data,daily,1,whatsapp_clicks}'='0' and report#>>'{data,metrics,confirmed_whatsapp}'='1','a receipt does not invent a click';
 report:=public.samascan_contact_daily_api(token,'contact_daily_report',jsonb_build_object('from',received_day,'to',received_day));
 assert report#>>'{data,days,0,recorded_whatsapp}'='1' and report#>>'{data,days,0,undated_received}'='0','reception uses the same day';
 report:=public.samascan_booking_cost_api(token,'booking_cost_report',jsonb_build_object('from',received_day,'to',received_day));
 assert report#>>'{data,metrics,whatsapp}'='1','campaign costs include that receipt on its first-contact day';

 report:=public.samascan_crm_api(token,'save',inquiry||jsonb_build_object(
  'entity','inquiries','manual_channel','google_ads','received_on',received_day-1));
 assert report#>>'{record,received_on}'=(received_day-1)::text and
  report#>>'{record,attribution,campaign}'='sama_search_riyadh_202610','date correction preserves campaign attribution';
 report:=public.samascan_contact_api(token,'contact_record',payload||jsonb_build_object(
  'request_id',extensions.gen_random_uuid(),'phone','0500000492','received_on',today+1));
 assert report->>'code'='invalid' and not exists(select 1 from samascan_crm.contacts where phone='+966500000492'),
  'future date rolls back a new contact';

 report:=public.samascan_contact_api(token,'contact_record',(payload-'received_on')||jsonb_build_object(
  'request_id',extensions.gen_random_uuid(),'phone','0500000493','kind','phone'));
 assert report->>'ok'='true','the previous client without a date can still save';
 report:=public.samascan_contact_api(token,'contact_metrics',jsonb_build_object('from',today,'to',today,'scope','sama_campaign'));
 assert report#>>'{data,daily,0,received_calls}'='1' and report#>>'{data,daily,0,undated_received}'='1',
  'undated records are explicitly marked as using the entry day';
end;$$;
rollback;
