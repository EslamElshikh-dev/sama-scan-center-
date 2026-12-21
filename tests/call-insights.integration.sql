-- Only replay on a fresh, isolated database.
begin;
set local role service_role;
do $$
declare
 token text:=repeat('a',64);
 cid uuid:=gen_random_uuid();
 d date:=(now() at time zone 'Asia/Riyadh')::date-1;
 t timestamptz:=d::timestamp at time zone 'Asia/Riyadh';
 payload jsonb:=jsonb_build_object('from',d,'to',d);
 r jsonb;
begin
 insert into samascan_auth.sessions(token_hash,username,expires_at) values
  (extensions.digest(token,'sha256'),'admin',now()+interval '1 hour');
 r:=public.samascan_live_comms_admin('report',token,payload);
 assert r->'data'->'callInsights'->'current'='null'::jsonb;
 insert into samascan_crm.live_comm_connections(id,channel,provider,label,credential_hash,phone_scope,created_by,covered_from,covered_through)
 values(cid,'calls','android','Test',extensions.digest(token,'sha256'),'dedicated','admin',t-interval '2 days',t+interval '12 hours');
 insert into samascan_crm.live_comm_events(event_key,connection_id,channel,status,occurred_at,phone,duration_seconds)
 select 'sample-'||h,cid,'calls',s,t+h*interval '1 hour',p,0 from (values
   (-23,'answered','+966500000111'),(-10,'answered','+966500000222'),
   (0,'missed','+966500000111'),(1,'outgoing','+966500000111'),
   (2,'answered_elsewhere','+966500000111'),(3,'missed','+966500000222'),
   (4,'missed',null),(5,'blocked','+966500000333')
 ) sample(h,s,p);
 insert into samascan_crm.live_comm_events(event_key,connection_id,channel,status,occurred_at,phone,duration_seconds)
 select 'other-'||i,cid,'calls','blocked',t+interval '6 hours',null,0 from generate_series(1,130) i;
 r:=public.samascan_live_comms_admin('report',token,payload)->'data';
 assert jsonb_array_length(r->'recent')=120;
 assert r->'callInsights'->'current' @> '{"incoming":4,"answered":1,"answerRate":25,"repeatCalls":1,"uniqueCallers":2,"unknownIncoming":1,"unknownMissed":1,"unreturnedMissed":1,"outgoing":1,"missed":3}'::jsonb;
 assert r->'callInsights'->'previous'->>'incoming'='1','same time cut-off';
 assert (r->'callInsights')::text not like '%9665000%','aggregates only';
 r:=public.samascan_live_comms_admin('report',token,jsonb_build_object('from',d-1,'to',d))->'data';
 assert r->'callInsights'->'current'->>'uniqueCallers'='2','distinct across the range';
 assert r->'callInsights'->'current'->>'repeatCalls'='3';
 r:=public.samascan_live_comms_admin('report',token,jsonb_build_object('from',d-2,'to',d-2))->'data';
 assert r->'callInsights'->'current'->'answerRate'='null'::jsonb;
end $$;
rollback;
