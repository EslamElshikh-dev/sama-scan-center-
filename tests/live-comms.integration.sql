-- Isolated fixtures only; no patient data or advertising conversions.
begin;
set local role service_role;
do $$
declare
 token text:=repeat('a',64); receptionist text:=repeat('b',64); marketer text:=repeat('c',64);
 calls_id uuid; wa_id uuid; c_id uuid:=gen_random_uuid();
 today date:=(now() at time zone 'Asia/Riyadh')::date;
 midnight timestamptz:=today::timestamp at time zone 'Asia/Riyadh';
 began timestamptz:=midnight-interval '2 days'; until_time timestamptz:=least(now(),midnight+interval '1 hour');
 call_time timestamptz:=midnight-interval '5 seconds'; after_time timestamptz:=least(now(),midnight+interval '1 minute');
 hash text:=repeat('d',64); rows jsonb; event jsonb; result jsonb; report jsonb; day_data jsonb;
begin
 insert into samascan_auth.admins(username,password_hash,role,display_name) values('live_reception','unused','reception','Test reception'),('live_marketing','unused','marketing','Test marketing');
 insert into samascan_auth.sessions(token_hash,username,expires_at) values
  (extensions.digest(token,'sha256'),'admin',now()+interval '1 hour'),
  (extensions.digest(receptionist,'sha256'),'live_reception',now()+interval '1 hour'),
  (extensions.digest(marketer,'sha256'),'live_marketing',now()+interval '1 hour');
 assert public.samascan_live_comms_admin('report',repeat('0',64),'{}')->>'code'='credentials';
 result:=public.samascan_live_comms_admin('report',token,jsonb_build_object('from',today-1,'to',today));
 assert result->>'ok'='true' and result->'data'->'days'->0->>'callsCoverage'='unobserved','unpaired is unknown, not zero';
 assert result->'data'->'days'->0->>'whatsappObserved'='false';
 assert public.samascan_live_comms_admin('pair_calls',receptionist,'{}')->>'code'='forbidden';
 assert public.samascan_live_comms_admin('pair_calls',token,jsonb_build_object('hash',hash,'scope','dedicated','confirmed',false))->>'code'='invalid';
 assert public.samascan_live_comms_admin('pair_calls',token,jsonb_build_object('hash',hash,'scope','sim','confirmed',true))->>'code'='invalid';
 result:=public.samascan_live_comms_admin('pair_calls',token,jsonb_build_object('hash',hash,'scope','sim','simAccountId','test-work-sim','confirmed',true));
 assert result->>'ok'='true'; calls_id:=(result->>'id')::uuid;
 assert not(result ? 'hash'),'hash not returned';
 assert public.samascan_live_comms_admin('pair_calls',token,jsonb_build_object('hash',hash,'scope','dedicated','confirmed',true))->>'code'='conflict';
 -- Backdate the isolated connection to test the Riyadh midnight boundary.
 update samascan_crm.live_comm_connections set created_at=began where id=calls_id;
 insert into samascan_crm.contacts(id,name,phone,source) values(c_id,'Isolated contact','+966500000888','phone');
 event:=jsonb_build_object('external_id','call-1','occurred_at',call_time,'status','missed','phone','+966500000888','peer_key','p:+966500000888','duration_seconds',0,'account_id','test-work-sim');
 rows:=jsonb_build_array(event,event,
   event||jsonb_build_object('external_id','call-2','occurred_at',after_time,'status','answered','duration_seconds',87),
   event||jsonb_build_object('external_id','call-3','occurred_at',after_time,'phone',null,'peer_key',null,'status','missed'),
   event||jsonb_build_object('external_id','call-4','occurred_at',after_time,'status','outgoing','duration_seconds',25),
   event||jsonb_build_object('external_id','call-5','occurred_at',began-interval '1 second'));
 assert public.samascan_live_comms_ingest(calls_id,repeat('f',64),null,began-interval '1 hour',until_time,true,rows)->>'code'='credentials';
 assert public.samascan_live_comms_ingest(calls_id,hash,null,began-interval '1 hour',until_time,true,jsonb_build_array(event||jsonb_build_object('account_id','test-personal-sim')))->>'code'='forbidden';
 assert (select count(*)=0 from samascan_crm.live_comm_events);
 result:=public.samascan_live_comms_ingest(calls_id,hash,null,began-interval '1 hour',until_time,true,rows);
 assert result->>'stored'='4','dedup overlapping snapshots, drop pre-pair history';
 assert public.samascan_live_comms_ingest(calls_id,hash,null,began-interval '1 hour',until_time,true,rows)->>'stored'='0','replay idempotent';
 assert public.samascan_live_comms_ingest(calls_id,hash,null,began-interval '1 hour',until_time,false,jsonb_build_array(event||jsonb_build_object('duration_seconds',0)))->>'stored'='0','truncated scan may not extend coverage';
 assert (select covered_through=until_time and last_complete=false from samascan_crm.live_comm_connections where id=calls_id);
 report:=public.samascan_live_comms_admin('report',token,jsonb_build_object('from',today-1,'to',today));
 day_data:=report->'data'->'days'->0;
 assert day_data->>'day'=(today-1)::text and day_data->>'callsCoverage'='complete' and day_data->>'incoming'='1' and day_data->>'missed'='1','daily counts use Riyadh midnight';
 day_data:=report->'data'->'days'->1;
 assert day_data->>'incoming'='2' and day_data->>'answered'='1' and day_data->>'missed'='1' and day_data->>'outgoing'='1' and day_data->>'durationSeconds'='112','incoming/outgoing/answered counts and duration';
 assert exists(select 1 from jsonb_array_elements(report->'data'->'recent') x where x->>'event_key' like '%:call-1' and x->>'contact_id'=c_id::text and x->>'needs_followup'='false'),'CRM contact matched and later answered call clears follow-up flag';
 result:=public.samascan_live_comms_admin('report',marketer,jsonb_build_object('from',today-1,'to',today));
 assert result->'data'->'recent'='[]'::jsonb and result->'data'->'connections'->0->'scope'='null'::jsonb,'marketing only totals';
 assert public.samascan_live_comms_admin('revoke',marketer,jsonb_build_object('id',calls_id))->>'code'='forbidden';

 result:=public.samascan_live_comms_admin('pair_whatsapp',token,jsonb_build_object('provider','kapso','phoneNumberId','123456789012345','sealed',repeat('a',140),'confirmed',true));
 assert result->>'ok'='true'; wa_id:=(result->>'id')::uuid;
 update samascan_crm.live_comm_connections set created_at=began where id=wa_id;
 event:=jsonb_build_object('external_id','wa-1','occurred_at',after_time,'status','inbound','phone','+966500000888','peer_key','p:+966500000888','duration_seconds',null);
 rows:=jsonb_build_array(event,event,event||jsonb_build_object('external_id','wa-2','peer_key','u:'||repeat('e',64)),event||jsonb_build_object('external_id','wa-3','status','outbound'),event||jsonb_build_object('external_id','wa-4','phone',null,'peer_key',null));
 assert public.samascan_live_comms_ingest(wa_id,null,'999999999999999',null,null,null,rows)->>'code'='forbidden','phone number ID enforced';
 assert public.samascan_live_comms_ingest(wa_id,null,'123456789012345',null,null,null,rows)->>'stored'='4';
 assert public.samascan_live_comms_ingest(wa_id,null,'123456789012345',null,null,null,rows)->>'stored'='0','webhook replay cannot inflate counts';
 report:=public.samascan_live_comms_admin('report',receptionist,jsonb_build_object('from',today-1,'to',today));
 assert report->'data'->'days'->0->>'whatsappObserved'='false','silent days not reported as confirmed zero';
 day_data:=report->'data'->'days'->1;
 assert day_data->>'whatsappInbound'='3' and day_data->>'whatsappPeople'='1' and day_data->>'whatsappUnknown'='1' and day_data->>'whatsappOutbound'='1','messages distinguished from unique senders and echoes';
 assert not (report::text like '%sealed%');
 assert public.samascan_live_comms_admin('revoke',token,jsonb_build_object('id',wa_id))->>'ok'='true';
 assert public.samascan_live_comms_webhook_config(wa_id)->>'code'='credentials','revoked key cannot read webhook config';
 assert public.samascan_live_comms_ingest(wa_id,null,'123456789012345',null,null,null,rows)->>'code'='credentials';
 assert public.samascan_live_comms_admin('revoke',token,jsonb_build_object('id',calls_id))->>'ok'='true';
 assert public.samascan_live_comms_ingest(calls_id,hash,null,began,now(),true,'[]')->>'code'='credentials';
 assert (select count(*)=8 from samascan_crm.live_comm_events),'revoke retains authorized events';
 assert (select count(*)=0 from samascan_crm.inquiries) and (select count(*)=0 from samascan_crm.contact_events),'actual channel metrics do not create requests or ad clicks';
 assert not has_table_privilege('anon','samascan_crm.live_comm_events','SELECT');
 assert not has_function_privilege('authenticated','public.samascan_live_comms_webhook_config(uuid)','EXECUTE');
end $$;
rollback;
