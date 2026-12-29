-- Private device registrations. A revoked session removes its registration immediately.
create table samascan_auth.mail_devices (
  session_hash bytea primary key references samascan_auth.mail_sessions(token_hash) on delete cascade,
  endpoint_id text not null unique check(endpoint_id ~ '^[a-f0-9]{64}$'),
  envelope text not null check(length(envelope) between 32 and 5200),
  uid_epoch bigint not null check(uid_epoch between 1 and 4294967295),
  next_uid bigint not null check(next_uid between 1 and 4294967296),
  due_at timestamptz not null default now(),
  lease uuid,
  failures smallint not null default 0,
  tested_at timestamptz
);
alter table samascan_auth.mail_devices enable row level security;
revoke all on samascan_auth.mail_devices from public,anon,authenticated;
grant select,insert,update,delete on samascan_auth.mail_devices to service_role;
grant update(expires_at) on samascan_auth.mail_sessions to service_role;

create view samascan_auth.live_mail_devices with (security_invoker=true) as
  select d.*,s.bound_address,s.expires_at
  from samascan_auth.mail_devices d
  join samascan_auth.mail_sessions s on s.token_hash=d.session_hash and s.expires_at>now()
  join samascan_auth.mail_accounts a on a.username=s.username and a.active and not a.must_change
    and a.address=s.bound_address and s.changed_at=a.changed_at
  left join samascan_auth.admins u on u.username=a.crm_username and u.active and u.updated_at=s.crm_changed_at
  where a.crm_username is null or u.username is not null;
revoke all on samascan_auth.live_mail_devices from public,anon,authenticated;
grant select on samascan_auth.live_mail_devices to service_role;

create function public.samascan_mail_push(gateway text,task text,ticket text default null,payload jsonb default '{}')
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
  denied constant jsonb := '{"ok":false,"code":"credentials"}';
  good constant jsonb := '{"ok":true}';
  ident jsonb; token bytea; results jsonb; until_at timestamptz;
  device samascan_auth.mail_devices%rowtype;
  dest text := payload->>'endpointId';
begin
  if not exists(select 1 from samascan_auth.mail_gateway g where g.key_hash=extensions.digest(gateway,'sha256')) then return denied;end if;
  if task='health' then return good;end if;
  if task='poll' then
    delete from samascan_auth.mail_devices d where not exists
      (select 1 from samascan_auth.live_mail_devices v where v.session_hash=d.session_hash);
    with chosen as (
      select d.session_hash from samascan_auth.mail_devices d
      join samascan_auth.live_mail_devices v on v.session_hash=d.session_hash
      -- Arrival signals can wake the matching mailbox during the normal
      -- cooldown only for a new UID. Honor existing leases and retry backoff.
      where case when payload ? 'arrival' then
        v.bound_address=payload->>'arrival' and d.uid_epoch=(payload->>'epoch')::bigint
        and d.next_uid<=(payload->>'uid')::bigint
        and (d.due_at<=now() or (d.lease is null and d.failures=0))
      else d.due_at<=now() end
      order by d.due_at limit 30 for update of d skip locked
    ), leased as (
      update samascan_auth.mail_devices d set due_at=now()+interval '100 seconds',lease=gen_random_uuid()
      from chosen c where d.session_hash=c.session_hash returning d.*
    )
    select coalesce(jsonb_agg(jsonb_build_object('lease',d.lease,'address',s.bound_address,
      'endpointId',d.endpoint_id,'envelope',d.envelope,'epoch',d.uid_epoch,'next',d.next_uid)), '[]'::jsonb)
      into results from leased d join samascan_auth.mail_sessions s on s.token_hash=d.session_hash;
    return jsonb_build_object('ok',true,'jobs',results);
  elsif task in ('confirm','complete') then
    select d.* into device from samascan_auth.mail_devices d where d.endpoint_id=dest
      and d.lease=(payload->>'lease')::uuid and d.due_at>now()
      and exists(select 1 from samascan_auth.live_mail_devices v where v.session_hash=d.session_hash)
      for update;
    if not found then return '{"ok":false,"code":"stale"}'::jsonb;end if;
    if task='confirm' then return good;end if;
    if payload->>'outcome'='expired' then
      delete from samascan_auth.mail_devices where session_hash=device.session_hash;
    elsif payload->>'outcome'='ok' then
      update samascan_auth.mail_devices set uid_epoch=(payload->>'epoch')::bigint,
        next_uid=case when uid_epoch=(payload->>'epoch')::bigint then greatest(next_uid,(payload->>'next')::bigint)
          else (payload->>'next')::bigint end,
        lease=null,due_at=now()+interval '15 seconds',failures=0 where session_hash=device.session_hash;
    else
      update samascan_auth.mail_devices set lease=null,failures=least(failures+1,5),
        due_at=now()+interval '45 seconds'*(1<<failures) where session_hash=device.session_hash;
    end if;
    return good;
  end if;
  -- Every device action is tied to the verified HTTP-only mail session.
  ident:=public.samascan_mail_session(gateway,'verify',ticket);
  if not coalesce((ident->>'ok')::boolean,false) or coalesce((ident->>'mustChange')::boolean,true) then return denied; end if;
  token:=extensions.digest(ticket,'sha256');
  if task='remember' then
    update samascan_auth.mail_sessions set expires_at=now()+interval '14 days' where token_hash=token and expires_at>now()
      returning expires_at into until_at;
    if not found then return denied;end if;
    return jsonb_build_object('ok',true,'expires',floor(extract(epoch from until_at)*1000));
  elsif task='disable' then
    delete from samascan_auth.mail_devices where session_hash=token;
    return good;
  elsif task='status' then
    return jsonb_build_object('ok',true,'enabled',exists(
      select 1 from samascan_auth.live_mail_devices where session_hash=token and endpoint_id=dest));
  elsif task='register' then
    if dest is null or dest !~ '^[a-f0-9]{64}$' or length(payload->>'envelope') not between 32 and 5200 then return denied;end if;
    perform pg_advisory_xact_lock(hashtext('samascan-mail-device'));
    delete from samascan_auth.mail_devices where endpoint_id=dest or session_hash=token;
    insert into samascan_auth.mail_devices(session_hash,endpoint_id,envelope,uid_epoch,next_uid)
      values(token,dest,payload->>'envelope',(payload->>'epoch')::bigint,(payload->>'next')::bigint);
    return good;
  elsif task='test' then
    update samascan_auth.mail_devices set tested_at=now() where session_hash=token and endpoint_id=dest
      and (tested_at is null or tested_at<now()-interval '30 seconds') returning * into device;
    if not found then return '{"ok":false,"code":"wait"}'::jsonb;end if;
    return jsonb_build_object('ok',true,'envelope',device.envelope);
  end if;
  return denied;
end $fn$;
revoke all on function public.samascan_mail_push(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.samascan_mail_push(text,text,text,jsonb) to service_role;
