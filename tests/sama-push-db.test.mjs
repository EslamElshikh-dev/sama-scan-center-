import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
test('notifications require a live binding, scoped subscriptions, leases, and consent',async()=>{
 const db=new PGlite({extensions:{pgcrypto}});
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema extensions;create extension pgcrypto with schema extensions;grant usage on schema extensions to service_role;grant execute on all functions in schema extensions to service_role;");
  await db.exec(fs.readFileSync('docs/supabase-auth.sql','utf8'));
  await db.exec("insert into samascan_auth.admins(username,password_hash) values('admin',extensions.crypt('test-fixture-pass',extensions.gen_salt('bf',4)));");
  for(const name of ['crm','mail','mail-push']) await db.exec(fs.readFileSync('docs/supabase-'+name+'.sql','utf8'));
  await db.exec("insert into samascan_auth.mail_gateway(key_hash) values(extensions.digest('isolated','sha256')); insert into samascan_auth.mail_accounts (username,crm_username,address,display_name) values('admin','admin','admin@samascanksa.com','first'); insert into samascan_auth.mail_accounts(username,password_hash,must_change,address,display_name) values('reader',extensions.crypt('test-fixture-reader',extensions.gen_salt('bf',4)),true,'reader@samascanksa.com','second');");
  async function api(op,ticket=null,user=null,pass=null,id=null,gateway='isolated'){
    return (await db.query('select public.samascan_mail_session($1,$2,$3,$4,$5,$6) as data',[gateway,op,ticket,user,pass,id])).rows[0].data;
  }
  async function push(task,ticket=null,payload={},key='isolated'){
   return (await db.query("select public.samascan_mail_push($1,$2,$3,$4::jsonb) as data",[key,task,ticket,JSON.stringify(payload)])).rows[0].data;
  }
  const reg={endpointId:'b'.repeat(64),envelope:'x'.repeat(160),epoch:300,next:12};
  await db.exec("set role anon");
  await assert.rejects(push('poll'),/permission/i);
  await db.exec("reset role;set role service_role");
  assert.equal((await push("poll",null,{},"wrong")).ok,false);
  const a=await api("login",null,"admin","test-fixture-pass"),b=await api("login",null,"reader","test-fixture-reader");
  assert.equal((await push("remember",b.ticket)).ok,false);
  assert.equal((await push("register",b.ticket,reg)).ok,false);
  assert.equal((await push("remember",a.ticket)).expires>a.expires,true);
  assert.deepEqual(await push("register",a.ticket,reg),{ok:true});
  assert.equal((await push("status",a.ticket,reg)).enabled,true);
  assert.equal((await push("test",a.ticket,reg)).ok,true);
  assert.equal((await push("test",a.ticket,reg)).ok,false);
  const [job]=(await push("poll")).jobs;
  assert.equal(job.address,a.address);
  assert.equal((await push("poll")).jobs.length,0);
  assert.equal((await push("confirm",null,job)).ok,true);
  assert.equal((await push("complete",null,{...job,outcome:"ok",next:23})).ok,true);
  assert.equal((await push("confirm",null,job)).ok,false);
  assert.equal((await db.query("select next_uid from samascan_auth.mail_devices")).rows[0].next_uid,23);
  const arrival={arrival:a.address,epoch:300,uid:23};
  assert.equal((await push("poll")).jobs.length,0);
  for(const data of [{...arrival,uid:22},{...arrival,epoch:301},{...arrival,arrival:"other@example.org"}])
    assert.equal((await push("poll",null,data)).jobs.length,0);
  const [wake]=(await push("poll",null,arrival)).jobs;
  assert.equal(wake.next,23);
  assert.equal((await push("poll",null,arrival)).jobs.length,0);
  assert.equal((await push("confirm",null,wake)).ok,true);
  await push("complete",null,{...wake,outcome:"retry"});
  assert.equal((await push("poll",null,arrival)).jobs.length,0);
  await push("disable",a.ticket);
  assert.equal((await push("status",a.ticket,reg)).enabled,false);
  await push("register",a.ticket,reg);
  await api("change",b.ticket,null,"changed-fixture-pass");
  const c=await api("login",null,"reader","changed-fixture-pass");
  await push("register",c.ticket,reg);
  assert.equal((await push("status",a.ticket,reg)).enabled,false);
  const [moved]=(await push("poll")).jobs;
  assert.equal(moved.address,c.address);
  await api("logout",c.ticket);
  assert.equal((await push("confirm",null,moved)).ok,false);
  assert.equal((await db.query("select count(*) as n from samascan_auth.mail_devices")).rows[0].n,0);
  await push("register",a.ticket,reg);
  const [later]=(await push("poll")).jobs;
  await db.exec("update samascan_auth.admins set active=false where username='admin'");
  assert.equal((await push("confirm",null,later)).ok,false);
  assert.equal((await push("poll")).jobs.length,0);
 }finally{await db.close()}
});
