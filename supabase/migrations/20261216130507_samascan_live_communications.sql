-- Actual communication metadata, independent of web clicks and existing CRM bookings.
-- A connection is disabled until an administrator explicitly creates its credentials.
create table samascan_crm.live_comm_connections (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('calls','whatsapp')),
  provider text not null check (provider in ('android','kapso','meta')),
  label text not null check (char_length(label) between 1 and 80),
  credential_hash bytea,
  sealed_secret text,
  verify_hash bytea,
  phone_number_id text,
  phone_scope text,
  sim_account_id text,
  created_by text not null,
  created_at timestamptz not null default now(),
  disabled_at timestamptz,
  last_sync_at timestamptz,
  last_event_at timestamptz,
  covered_from timestamptz,
  covered_through timestamptz,
  last_complete boolean,
  check (
    (channel='calls' and provider='android' and credential_hash is not null and octet_length(credential_hash)=32
      and sealed_secret is null and verify_hash is null and phone_number_id is null
      and phone_scope is not null and (phone_scope='dedicated' and sim_account_id is null or phone_scope='sim' and sim_account_id is not null and char_length(sim_account_id) between 1 and 128))
    or
    (channel='whatsapp' and provider in ('kapso','meta') and credential_hash is null
      and sealed_secret is not null and phone_number_id is not null and phone_number_id ~ '^[0-9]{5,32}$'
      and phone_scope is null and sim_account_id is null
      and (provider='kapso' and verify_hash is null or provider='meta' and verify_hash is not null and octet_length(verify_hash)=32))
  ),
  check (covered_from is null and covered_through is null or covered_from is not null and covered_through is not null and covered_from<=covered_through)
);
create unique index samascan_live_comm_one_active on samascan_crm.live_comm_connections (channel) where disabled_at is null;
create table samascan_crm.live_comm_events (
  event_key text primary key check (char_length(event_key) between 1 and 420),
  connection_id uuid not null references samascan_crm.live_comm_connections(id) on delete restrict,
  channel text not null check (channel in ('calls','whatsapp')),
  status text not null,
  occurred_at timestamptz not null,
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  peer_key text check (peer_key is null or char_length(peer_key) between 2 and 90),
  duration_seconds integer,
  recorded_at timestamptz not null default now(),
  check ((channel='calls' and status in ('answered','outgoing','missed','rejected','blocked','answered_elsewhere') and duration_seconds is not null and duration_seconds between 0 and 604800)
    or (channel='whatsapp' and status in ('inbound','outbound') and duration_seconds is null))
);
create index samascan_live_comm_time on samascan_crm.live_comm_events (occurred_at desc);
create index samascan_live_comm_source_time on samascan_crm.live_comm_events (connection_id,occurred_at desc);
create index samascan_live_comm_phone_time on samascan_crm.live_comm_events (phone,occurred_at desc) where phone is not null;
alter table samascan_crm.live_comm_connections enable row level security;
alter table samascan_crm.live_comm_events enable row level security;
revoke all on table samascan_crm.live_comm_connections,samascan_crm.live_comm_events from public,anon,authenticated,service_role;
grant select,insert,update on table samascan_crm.live_comm_connections,samascan_crm.live_comm_events to service_role;

create function public.samascan_live_comms_admin(p_action text,p_session text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 actor text; actor_role text; cfg samascan_crm.live_comm_connections%rowtype;
 start_day date; end_day date; today date:=(now() at time zone 'Asia/Riyadh')::date;
 start_at timestamptz; end_at timestamptz; rows jsonb; recent jsonb:='[]'::jsonb; connections jsonb;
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
   return jsonb_build_object('ok',true,'data',jsonb_build_object('from',start_day,'to',end_day,'days',rows,'connections',connections,'recent',recent,'updatedAt',now()));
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

-- Only the trusted edge function may retrieve a sealed webhook key.
create function public.samascan_live_comms_webhook_config(p_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select coalesce((select jsonb_build_object('ok',true,'provider',c.provider,'sealed',c.sealed_secret,
   'verifyHash',encode(c.verify_hash,'hex'),'phoneNumberId',c.phone_number_id)
   from samascan_crm.live_comm_connections c where c.id=p_id and c.channel='whatsapp' and c.disabled_at is null),
   jsonb_build_object('ok',false,'code','credentials'));
$$;

create function public.samascan_live_comms_ingest(p_id uuid,p_hash text,p_phone_number_id text,
 p_from timestamptz,p_to timestamptz,p_complete boolean,p_events jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 cfg samascan_crm.live_comm_connections%rowtype; stored_count integer; newest timestamptz;
 effective_from timestamptz; effective_through timestamptz; old_from timestamptz; old_through timestamptz;
begin
 select * into cfg from samascan_crm.live_comm_connections where id=p_id and disabled_at is null for update;
 if not found then return jsonb_build_object('ok',false,'code','credentials'); end if;
 if p_events is null or jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>500 then return jsonb_build_object('ok',false,'code','invalid'); end if;
 if cfg.channel='calls' then
   if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or decode(p_hash,'hex') is distinct from cfg.credential_hash then return jsonb_build_object('ok',false,'code','credentials'); end if;
   if p_from is null or p_to is null or p_complete is null or p_to<p_from or p_to>now()+interval '5 minutes' or p_from<now()-interval '8 days' or p_to-p_from>interval '7 days 5 minutes' then
     return jsonb_build_object('ok',false,'code','invalid');
   end if;
   if cfg.phone_scope='sim' and exists(select 1 from jsonb_to_recordset(p_events) as x(account_id text) where x.account_id is distinct from cfg.sim_account_id) then
     return jsonb_build_object('ok',false,'code','forbidden');
   end if;
 else
   if p_phone_number_id is distinct from cfg.phone_number_id then return jsonb_build_object('ok',false,'code','forbidden'); end if;
 end if;
 if exists(select 1 from jsonb_to_recordset(p_events) as x(external_id text,occurred_at timestamptz,status text,phone text,peer_key text,duration_seconds integer)
   where x.external_id is null or char_length(x.external_id) not between 1 and 350 or x.occurred_at is null or x.occurred_at>now()+interval '5 minutes'
     or x.status is null
     or cfg.channel='calls' and (x.status not in ('answered','outgoing','missed','rejected','blocked','answered_elsewhere') or x.duration_seconds is null or x.duration_seconds not between 0 and 604800 or x.occurred_at<p_from or x.occurred_at>p_to)
     or cfg.channel='whatsapp' and (x.status not in ('inbound','outbound') or x.duration_seconds is not null)
 ) then return jsonb_build_object('ok',false,'code','invalid'); end if;
 -- Do not import history before an explicitly authorized connection. Replays and
 -- repeat Android snapshots never increment counts twice.
 insert into samascan_crm.live_comm_events(event_key,connection_id,channel,status,occurred_at,phone,peer_key,duration_seconds)
 select distinct on (x.external_id)
   case when cfg.channel='calls' then 'c:'||cfg.id::text||':'||x.external_id else 'w:'||cfg.phone_number_id||':'||x.external_id end,
   cfg.id,cfg.channel,x.status,x.occurred_at,x.phone,x.peer_key,x.duration_seconds
 from jsonb_to_recordset(p_events) as x(external_id text,occurred_at timestamptz,status text,phone text,peer_key text,duration_seconds integer)
 where x.occurred_at>=cfg.created_at
 order by x.external_id,x.occurred_at desc
 on conflict(event_key) do update set status=excluded.status,duration_seconds=excluded.duration_seconds,
   phone=coalesce(excluded.phone,live_comm_events.phone),peer_key=coalesce(excluded.peer_key,live_comm_events.peer_key)
 where live_comm_events.channel='calls' and live_comm_events.connection_id=excluded.connection_id
   and live_comm_events.occurred_at=excluded.occurred_at
   and (live_comm_events.status,live_comm_events.duration_seconds,live_comm_events.phone,live_comm_events.peer_key)
       is distinct from (excluded.status,excluded.duration_seconds,coalesce(excluded.phone,live_comm_events.phone),coalesce(excluded.peer_key,live_comm_events.peer_key));
 get diagnostics stored_count=row_count;
 select max(x.occurred_at) into newest from jsonb_to_recordset(p_events) as x(occurred_at timestamptz) where x.occurred_at>=cfg.created_at;
 old_from:=cfg.covered_from; old_through:=cfg.covered_through;
 if cfg.channel='calls' and p_complete and p_to>=cfg.created_at then
   effective_from:=greatest(p_from,cfg.created_at); effective_through:=least(p_to,now());
   if effective_through>=effective_from then
     if old_through is not null and effective_from<=old_through and old_from<=effective_through then
       effective_from:=least(old_from,effective_from); effective_through:=greatest(old_through,effective_through);
     elsif old_through is not null and effective_through<old_through then
       effective_from:=old_from; effective_through:=old_through;
     end if;
     old_from:=effective_from; old_through:=effective_through;
   end if;
 end if;
 update samascan_crm.live_comm_connections set last_sync_at=now(),last_event_at=greatest(last_event_at,newest),
  covered_from=old_from,covered_through=old_through,last_complete=case when cfg.channel='calls' then p_complete else last_complete end where id=cfg.id;
 return jsonb_build_object('ok',true,'stored',stored_count);
exception when data_exception or check_violation then return jsonb_build_object('ok',false,'code','invalid');
end; $$;
revoke all on function public.samascan_live_comms_admin(text,text,jsonb),public.samascan_live_comms_webhook_config(uuid),
 public.samascan_live_comms_ingest(uuid,text,text,timestamptz,timestamptz,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.samascan_live_comms_admin(text,text,jsonb),public.samascan_live_comms_webhook_config(uuid),
 public.samascan_live_comms_ingest(uuid,text,text,timestamptz,timestamptz,boolean,jsonb) to service_role;
