-- Preserve the existing session check, role separation and service-only grants.
create or replace function public.samascan_live_comms_admin(p_action text,p_session text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 actor text; actor_role text; cfg samascan_crm.live_comm_connections%rowtype;
 start_day date; end_day date; today date:=(now() at time zone 'Asia/Riyadh')::date;
 call_insights jsonb; start_at timestamptz; end_at timestamptz; rows jsonb; recent jsonb:='[]'::jsonb; connections jsonb;
begin
 if p_session is null or p_session !~ '^[a-f0-9]{64}$' then return jsonb_build_object('ok',false,'code','credentials'); end if;
 select u.username,u.role into actor,actor_role from samascan_auth.sessions s join samascan_auth.admins u on u.username=s.username
 where s.token_hash=extensions.digest(p_session,'sha256') and s.expires_at>now() and u.active;
 if not found then return jsonb_build_object('ok',false,'code','credentials'); end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' then return jsonb_build_object('ok',false,'code','invalid'); end if;
 if p_action='report' then
   start_day:=coalesce((p_payload->>'from')::date,today);
   end_day:=coalesce((p_payload->>'to')::date,today);
   if start_day>end_day or end_day>today or end_day-start_day>30 then return jsonb_build_object('ok',false,'code','invalid'); end if;
   start_at:=start_day::timestamp at time zone 'Asia/Riyadh';
   end_at:=(end_day+1)::timestamp at time zone 'Asia/Riyadh';
   -- Compare the selected Riyadh range with the preceding range of equal length.
   -- Cap the earlier window at the same time of day for in-progress syncs.
   with horizon as (
     select least(end_at,now(),greatest(
       (select max(c.covered_through) from samascan_crm.live_comm_connections c
        where c.channel='calls' and c.covered_from<end_at and c.covered_through>start_at),
       (select max(e.occurred_at) + interval '1 microsecond' from samascan_crm.live_comm_events e
        where e.channel='calls' and e.occurred_at>=start_at and e.occurred_at<end_at),
       start_at
     )) as cutoff
   ), periods as (
     select v.label, start_at-v.delta as lo, h.cutoff-v.delta as hi
     from horizon h cross join (values ('current',interval '0 hours'),('previous',end_at-start_at)) v(label,delta)
   ), observed as (
     select w.*,
       w.hi>w.lo and exists(select 1 from samascan_crm.live_comm_connections c
         where c.channel='calls' and c.covered_from<=w.lo and c.covered_through>=w.hi) as covered
     from periods w
   ), totals as (
     select w.label,w.lo,w.hi,w.covered,
       count(e.event_key) as events,
       count(*) filter(where e.status in ('answered','answered_elsewhere','missed','rejected')) as incoming,
       count(*) filter(where e.status in ('answered','answered_elsewhere')) as answered,
       count(*) filter(where e.status='outgoing') as outgoing,
       count(*) filter(where e.status='missed') as missed,
       count(e.phone) filter(where e.status in ('answered','answered_elsewhere','missed','rejected')) as known,
       count(distinct e.phone) filter(where e.status in ('answered','answered_elsewhere','missed','rejected')) as callers,
       count(*) filter(where e.status='missed' and e.phone is null) as unknown_missed,
       count(*) filter(where e.status='missed' and e.phone is not null and not exists(
         select 1 from samascan_crm.live_comm_events n where n.channel='calls' and n.status='outgoing'
         and n.phone=e.phone and n.occurred_at>e.occurred_at and n.occurred_at<w.hi
       )) as unreturned
     from observed w left join samascan_crm.live_comm_events e
       on e.channel='calls' and e.occurred_at>=w.lo and e.occurred_at<w.hi
     group by w.label,w.lo,w.hi,w.covered
   )
   select jsonb_object_agg(t.label,case when t.covered or t.events>0 then jsonb_build_object(
     'from',t.lo,'until',t.hi,'covered',t.covered,'incoming',t.incoming,'answered',t.answered,
     'missed',t.missed,'outgoing',t.outgoing,'uniqueCallers',t.callers,'repeatCalls',t.known-t.callers,
     'unknownIncoming',t.incoming-t.known,'unknownMissed',t.unknown_missed,
     'unreturnedMissed',t.unreturned,'answerRate',round(100.0*t.answered/nullif(t.incoming,0),1)
   ) else null end) into call_insights from totals t;

   with days as (
     select (start_day+n)::date as day, ((start_day+n)::timestamp at time zone 'Asia/Riyadh') dstart,
       ((start_day+n+1)::timestamp at time zone 'Asia/Riyadh') dend
     from generate_series(0,end_day-start_day) n
   ), identities as (
     -- A phone-only event can share the BSUID seen on the same business number
     -- and Riyadh day. Never merge ambiguous phone/BSUID associations.
     select (e.occurred_at at time zone 'Asia/Riyadh')::date as day,c.phone_number_id,e.phone,min(e.peer_key) as resolved_peer
     from samascan_crm.live_comm_events e join samascan_crm.live_comm_connections c on c.id=e.connection_id
     where e.channel='whatsapp' and e.occurred_at>=start_at and e.occurred_at<end_at and e.phone is not null and e.peer_key like 'u:%'
     group by 1,2,3 having count(distinct e.peer_key)=1
   ), counts as (
     select (e.occurred_at at time zone 'Asia/Riyadh')::date as day,
       count(*) filter(where e.status in ('answered','answered_elsewhere','missed','rejected')) as incoming,
       count(*) filter(where e.status in ('answered','answered_elsewhere')) as answered,
       count(*) filter(where e.status='missed') as missed,
       count(*) filter(where e.status='rejected') as rejected,
       count(*) filter(where e.status='blocked') as blocked,
       count(*) filter(where e.status='outgoing') as outgoing,
       coalesce(sum(e.duration_seconds) filter(where e.status in ('answered','answered_elsewhere','outgoing')),0) as duration_seconds,
       count(*) filter(where e.channel='calls') as call_events,
       count(*) filter(where e.status='inbound') as whatsapp_inbound,
       count(distinct case when e.peer_key like 'p:%' then coalesce(i.resolved_peer,e.peer_key) else e.peer_key end) filter(where e.status='inbound') as whatsapp_people,
       count(*) filter(where e.status='inbound' and e.peer_key is null) as whatsapp_unknown,
       count(*) filter(where e.status='outbound') as whatsapp_outbound
     from samascan_crm.live_comm_events e
     join samascan_crm.live_comm_connections a on a.id=e.connection_id
     left join identities i on i.day=(e.occurred_at at time zone 'Asia/Riyadh')::date and i.phone_number_id=a.phone_number_id and i.phone=e.phone
     where e.occurred_at>=start_at and e.occurred_at<end_at group by 1
   )
   select coalesce(jsonb_agg(jsonb_build_object(
     'day',d.day,
     'callsCoverage',case
       when exists(select 1 from samascan_crm.live_comm_connections c where c.channel='calls' and c.covered_from<=d.dstart and c.covered_through>=d.dend) then 'complete'
       when coalesce(c.call_events,0)>0 or exists(select 1 from samascan_crm.live_comm_connections a where a.channel='calls' and a.covered_from<d.dend and a.covered_through>d.dstart) then 'partial'
       else 'unobserved' end,
     'whatsappObserved',coalesce(c.whatsapp_inbound,0)+coalesce(c.whatsapp_outbound,0)>0,
     'incoming',coalesce(c.incoming,0),'answered',coalesce(c.answered,0),'missed',coalesce(c.missed,0),'rejected',coalesce(c.rejected,0),'blocked',coalesce(c.blocked,0),'outgoing',coalesce(c.outgoing,0),
     'durationSeconds',coalesce(c.duration_seconds,0),'whatsappInbound',coalesce(c.whatsapp_inbound,0),'whatsappPeople',coalesce(c.whatsapp_people,0),'whatsappUnknown',coalesce(c.whatsapp_unknown,0),'whatsappOutbound',coalesce(c.whatsapp_outbound,0)
   ) order by d.day),'[]'::jsonb) into rows from days d left join counts c on c.day=d.day;

   -- Current/most recent connection for each channel. Credentials are never returned here.
   select coalesce(jsonb_agg(jsonb_build_object(
     'id',c.id,'channel',c.channel,'provider',c.provider,'label',c.label,'createdAt',c.created_at,
     'disabledAt',c.disabled_at,'lastSyncAt',c.last_sync_at,'lastEventAt',c.last_event_at,
     'coveredFrom',c.covered_from,'coveredThrough',c.covered_through,'lastComplete',c.last_complete,
     'phoneNumberId',case when actor_role='admin' then c.phone_number_id else null end,
     'scope',case when actor_role='admin' then c.phone_scope else null end
   ) order by c.channel),'[]'::jsonb) into connections
   from (select distinct on (channel) * from samascan_crm.live_comm_connections order by channel,(disabled_at is null) desc,created_at desc) c;
   if actor_role in ('admin','reception') then
     select coalesce(jsonb_agg(to_jsonb(x) order by x.occurred_at desc,x.event_key),'[]'::jsonb) into recent
     from (
       select e.event_key,e.channel,e.status,e.occurred_at,e.phone,e.duration_seconds,
         m.id as contact_id,m.name as contact_name,
         e.status in ('missed','rejected') and e.phone is not null and not exists(
           select 1 from samascan_crm.live_comm_events n where n.channel='calls' and n.phone=e.phone and n.occurred_at>e.occurred_at
             and (n.status in ('answered','answered_elsewhere') or n.status='outgoing' and n.duration_seconds>0)
         ) as needs_followup
       from samascan_crm.live_comm_events e
       left join lateral (select c.id,c.name from samascan_crm.contacts c where c.phone=e.phone and c.active
         and (select count(*) from samascan_crm.contacts k where k.phone=e.phone and k.active)=1 limit 1) m on true
       where e.occurred_at>=start_at and e.occurred_at<end_at order by e.occurred_at desc,e.event_key limit 120
     ) x;
   end if;
   return jsonb_build_object('ok',true,'data',jsonb_build_object('from',start_day,'to',end_day,'days',rows,'callInsights',call_insights,'connections',connections,'recent',recent,'updatedAt',now()));
 end if;
 if actor_role<>'admin' then return jsonb_build_object('ok',false,'code','forbidden'); end if;
 if p_action='pair_calls' then
   if p_payload->>'hash' is null or p_payload->>'hash' !~ '^[a-f0-9]{64}$'
     or p_payload->>'scope' is null or p_payload->>'scope' not in ('dedicated','sim')
     or p_payload->>'scope'='sim' and coalesce(char_length(p_payload->>'simAccountId'),0) not between 1 and 128
     or p_payload->>'confirmed' is distinct from 'true' then return jsonb_build_object('ok',false,'code','invalid'); end if;
   insert into samascan_crm.live_comm_connections(channel,provider,label,credential_hash,phone_scope,sim_account_id,created_by)
   values('calls','android','جوال استقبال سما سكان',decode(p_payload->>'hash','hex'),p_payload->>'scope',
     case when p_payload->>'scope'='sim' then p_payload->>'simAccountId' else null end,actor) returning * into cfg;
 elsif p_action='pair_whatsapp' then
   if p_payload->>'provider' is null or p_payload->>'provider' not in ('kapso','meta') or p_payload->>'phoneNumberId' is null
     or p_payload->>'phoneNumberId' !~ '^[0-9]{5,32}$' or coalesce(char_length(p_payload->>'sealed'),0) not between 80 and 1200
     or p_payload->>'provider'='meta' and (p_payload->>'verifyHash' is null or p_payload->>'verifyHash' !~ '^[a-f0-9]{64}$')
     or p_payload->>'confirmed' is distinct from 'true' then return jsonb_build_object('ok',false,'code','invalid'); end if;
   insert into samascan_crm.live_comm_connections(channel,provider,label,sealed_secret,verify_hash,phone_number_id,created_by)
   values('whatsapp',p_payload->>'provider','واتساب بيزنس سما سكان',p_payload->>'sealed',
     case when p_payload->>'provider'='meta' then decode(p_payload->>'verifyHash','hex') else null end,p_payload->>'phoneNumberId',actor) returning * into cfg;
 elsif p_action='revoke' then
   update samascan_crm.live_comm_connections set disabled_at=now() where id=(p_payload->>'id')::uuid and disabled_at is null returning * into cfg;
   if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
 else return jsonb_build_object('ok',false,'code','invalid'); end if;
 return jsonb_build_object('ok',true,'id',cfg.id,'channel',cfg.channel,'createdAt',cfg.created_at);
exception
 when unique_violation then return jsonb_build_object('ok',false,'code','conflict');
 when data_exception or check_violation then return jsonb_build_object('ok',false,'code','invalid');
end; $$;
revoke all on function public.samascan_live_comms_admin(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.samascan_live_comms_admin(text,text,jsonb) to service_role;
