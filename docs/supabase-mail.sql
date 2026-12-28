-- Additive CRM extension. No new dashboard roles or access to patient records.
-- Install before enabling the mail gateway. Account bindings are private deployment data.
create table samascan_auth.mail_accounts (
  username text primary key check (username ~ '^[a-zA-Z0-9_.-]{3,40}$'),
  crm_username text unique references samascan_auth.admins(username) on delete cascade,
  address text unique not null check(address ~ '^[a-z0-9._-]+@samascanksa\.com$'),
  display_name text not null check(length(display_name) between 2 and 80),
  password_hash text,
  must_change boolean not null default false,
  active boolean not null default true,
  changed_at timestamptz not null default now(),
  check ((crm_username is null and password_hash is not null) or
         (crm_username is not null and username=crm_username and password_hash is null and not must_change))
);
create unique index sama_mail_lower on samascan_auth.mail_accounts(lower(username));
create table samascan_auth.mail_gateway (
  singleton boolean primary key default true check(singleton),
  key_hash bytea not null
);
create table samascan_auth.mail_sessions (
  token_hash bytea primary key, username text not null references samascan_auth.mail_accounts on delete cascade,
  bound_address text not null, changed_at timestamptz not null, crm_changed_at timestamptz,
  expires_at timestamptz not null
);
create index sama_mail_sessions_user on samascan_auth.mail_sessions(username);
create table samascan_auth.mail_dispatch (
  username text not null references samascan_auth.mail_accounts on delete cascade,
  request_key uuid not null, created_at timestamptz not null default now(),
  primary key (username, request_key)
);
create index sama_dispatch_time on samascan_auth.mail_dispatch(created_at);
alter table samascan_auth.mail_accounts enable row level security;
alter table samascan_auth.mail_gateway enable row level security;
alter table samascan_auth.mail_sessions enable row level security;
alter table samascan_auth.mail_dispatch enable row level security;
revoke all on samascan_auth.mail_accounts,samascan_auth.mail_sessions,samascan_auth.mail_gateway,samascan_auth.mail_dispatch from public,anon,authenticated;
grant select on samascan_auth.mail_accounts,samascan_auth.mail_gateway to service_role;
grant update (must_change,password_hash,changed_at) on samascan_auth.mail_accounts to service_role;
grant select, insert, delete on samascan_auth.mail_sessions,samascan_auth.mail_dispatch to service_role;

create function public.samascan_mail_session(gateway text, op text, ticket text default null,
  login_name text default null, passphrase text default null, request_key uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
  member samascan_auth.mail_accounts%rowtype;
  person samascan_auth.admins%rowtype;
  current_session samascan_auth.mail_sessions%rowtype;
  secret text; issued text; until_at timestamptz; counter_key text; attempts_count integer;
  denied constant jsonb := '{"ok":false,"code":"credentials"}';
begin
  if not exists(select 1 from samascan_auth.mail_gateway g where g.key_hash=extensions.digest(gateway,'sha256'))
    then return denied; end if;
  if op='login' then
    if login_name is null or login_name !~ '^[a-zA-Z0-9_.-]{3,40}$' or passphrase is null
       or octet_length(passphrase) not between 1 and 72 then return denied; end if;
    perform pg_advisory_xact_lock(hashtext('samascan-mail-login'));
    foreach counter_key in array array['mail-global','mail-login:'||lower(login_name)] loop
      insert into samascan_auth.attempts(bucket,started_at,hits) values(counter_key,now(),1)
      on conflict(bucket) do update set
      hits=case when samascan_auth.attempts.started_at<now()-interval '15 minutes' then 1 else samascan_auth.attempts.hits+1 end,
      started_at=case when samascan_auth.attempts.started_at<now()-interval '15 minutes' then now() else samascan_auth.attempts.started_at end
      returning hits into attempts_count;
      if attempts_count>(case when counter_key='mail-global' then 90 else 10 end) then
         return '{"ok":false,"code":"rate_limit"}'::jsonb;
      end if;
    end loop;
    select * into member from samascan_auth.mail_accounts a where lower(a.username)=lower(login_name) and a.active;
    if not found then return denied; end if;
    if member.crm_username is not null then
      select * into person from samascan_auth.admins a where a.username=member.crm_username and a.active;
      if not found then return denied; end if;
      secret:=person.password_hash;
    else
      secret:=member.password_hash;
    end if;
    if secret is null or extensions.crypt(passphrase,secret) is distinct from secret then return denied; end if;
    update samascan_auth.attempts set hits=0 where bucket='mail-login:'||lower(login_name);
    delete from samascan_auth.mail_sessions where expires_at<=now();
    delete from samascan_auth.mail_dispatch where created_at<now()-interval '2 days';
    delete from samascan_auth.attempts where bucket like 'mail-login:%' and started_at<now()-interval '1 day';
    issued:=encode(extensions.gen_random_bytes(32),'hex');
    until_at:=now()+case when member.must_change then interval '15 minutes' else interval '8 hours' end;
    insert into samascan_auth.mail_sessions values
      (extensions.digest(issued,'sha256'),member.username,member.address,member.changed_at,person.updated_at,until_at);
  elsif op in ('verify','logout','change','dispatch') then
    if ticket is null or ticket !~ '^[0-9a-f]{64}$' then return denied; end if;
    if op='logout' then
       delete from samascan_auth.mail_sessions where token_hash=extensions.digest(ticket,'sha256');
       return '{"ok":true}'::jsonb;
    end if;
    select * into current_session from samascan_auth.mail_sessions where token_hash=extensions.digest(ticket,'sha256') and expires_at>now();
    if not found then return denied; end if;
    select * into member from samascan_auth.mail_accounts a where a.username=current_session.username and a.active
       and a.address=current_session.bound_address and a.changed_at=current_session.changed_at;
    if not found then return denied; end if;
    if member.crm_username is not null and not exists(select 1 from samascan_auth.admins a
      where a.username=member.crm_username and a.active and a.updated_at=current_session.crm_changed_at) then return denied; end if;
    until_at:=current_session.expires_at;
    if op='change' then
       if member.crm_username is not null or not member.must_change or passphrase is null or length(passphrase)<12 or
         octet_length(passphrase)>72 or extensions.crypt(passphrase,member.password_hash)=member.password_hash
         then return '{"ok":false,"code":"password"}'::jsonb; end if;
       update samascan_auth.mail_accounts set password_hash=extensions.crypt(passphrase,extensions.gen_salt('bf',12)),must_change=false,changed_at=clock_timestamp()
         where username=member.username and must_change and changed_at=member.changed_at;
       if not found then return denied; end if;
       delete from samascan_auth.mail_sessions where username=member.username;
       return '{"ok":true,"signedOut":true}'::jsonb;
    elsif op='dispatch' then
       if member.must_change or request_key is null then return denied;end if;
       perform pg_advisory_xact_lock(hashtext('mail-delivery:'||member.username));
       if (select count(*) from samascan_auth.mail_dispatch d where d.username=member.username and d.created_at>now()-interval '15 minutes')>=20
         then return '{"ok":false,"code":"rate_limit"}'::jsonb; end if;
       insert into samascan_auth.mail_dispatch values(member.username,request_key,now()) on conflict do nothing;
       if not found then return '{"ok":false,"code":"duplicate"}'::jsonb; end if;
    end if;
  else return denied;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('ok',true,'username',member.username,'address',member.address,
    'display',member.display_name,'mustChange',member.must_change,'ticket',issued,'expires',floor(extract(epoch from until_at)*1000)));
end $fn$;
revoke all on function public.samascan_mail_session(text,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.samascan_mail_session(text,text,text,text,text,uuid) to service_role;
