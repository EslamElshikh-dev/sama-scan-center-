begin;
set local role service_role;
do $$
declare
 p jsonb := jsonb_build_object('request_id',gen_random_uuid(),'name','طلب موعد اختبار','phone','0500000084',
   'exam','سونار','consent',true,'attribution',jsonb_build_object('channel','google_ads','campaign','sama_search_riyadh_202610'));
 r jsonb; receipt text; iid uuid;
begin
 -- A missing or half-specified date in a legacy request still fails.
 r:=public.samascan_booking_intake(p); assert r->>'code'='invalid','flexible submission must be explicit';
 r:=public.samascan_booking_intake(p||'{"requested_period":"evening"}'); assert r->>'code'='invalid','partial preference rejected';
 p:=p||'{"schedule_preference":"earliest","requested_date":null,"requested_period":null}';
 r:=public.samascan_booking_intake(p||'{"requested_period":"evening"}'); assert r->>'code'='invalid','contradictory preference rejected';
 r:=public.samascan_booking_intake(p); receipt:=r->>'reference';
 assert receipt is not null and receipt~'^SS-[A-F0-9]{12}$','earliest request produces a receipt';
 select id into iid from samascan_crm.inquiries where booking_reference=receipt and requested_date is null
   and requested_period is null and stage='new' and attribution->>'campaign'='sama_search_riyadh_202610';
 assert iid is not null,'no time is fabricated and campaign stays attached';
 r:=public.samascan_booking_intake(p); assert r->>'reference'=receipt,'earliest retry is idempotent';
 r:=public.samascan_booking_intake(p||jsonb_build_object('request_id',gen_random_uuid()));
 assert r->>'reference'=receipt,'a duplicate earliest request shares the original receipt';
 assert (select count(*) from samascan_crm.tasks where inquiry_id=iid and status='open' and owner is not null)=1,'one assigned follow-up';
 assert not exists(select 1 from samascan_crm.appointments where inquiry_id=iid),'request does not reserve a slot';
end $$;
rollback;
