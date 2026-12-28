import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
test('separate mail identity, limited login, dispatch and CRM revocation',async()=>{
 const db=new PGlite({extensions:{pgcrypto}});
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema extensions;create extension pgcrypto with schema extensions;grant usage on schema extensions to service_role;grant execute on all functions in schema extensions to service_role;");
  await db.exec(fs.readFileSync('docs/supabase-auth.sql','utf8'));
  await db.exec("insert into samascan_auth.admins(username,password_hash) values('admin',extensions.crypt('test-fixture-pass',extensions.gen_salt('bf',4)));");
  for(const name of ['crm','mail']) await db.exec(fs.readFileSync('docs/supabase-'+name+'.sql','utf8'));
  await db.exec("insert into samascan_auth.mail_gateway(key_hash) values(extensions.digest('isolated','sha256')); insert into samascan_auth.mail_accounts (username,crm_username,address,display_name) values('admin','admin','admin@samascanksa.com','first'); insert into samascan_auth.mail_accounts(username,password_hash,must_change,address,display_name) values('reader',extensions.crypt('test-fixture-reader',extensions.gen_salt('bf',4)),true,'reader@samascanksa.com','second');");
  async function api(op,ticket=null,user=null,pass=null,id=null,gateway='isolated'){
    return (await db.query('select public.samascan_mail_session($1,$2,$3,$4,$5,$6) as data',[gateway,op,ticket,user,pass,id])).rows[0].data;
  }
  await db.exec("set role anon");
  await assert.rejects(api('login',null,'admin','test-fixture-pass'),/permission/i);
  await db.exec("reset role;set role service_role");
  assert.equal((await api('login',null,'admin','test-fixture-pass',null,'wrong')).ok,false);
  const a=await api('login',null,'admin','test-fixture-pass');
  const b=await api('login',null,'reader','test-fixture-reader');
  assert.equal(a.address,'admin@samascanksa.com');assert.equal(b.mustChange,true);
  assert.equal((await api('verify',a.ticket,'reader')).address,a.address);
  const key=crypto.randomUUID();
  assert.equal((await api('dispatch',b.ticket,null,null,key)).ok,false);
  assert.equal((await api('dispatch',a.ticket,null,null,key)).ok,true);
  assert.equal((await api('dispatch',a.ticket,null,null,key)).code,'duplicate');
  assert.equal((await api('change',b.ticket,null,'replacement-test-pass')).ok,true);
  assert.equal((await api('verify',b.ticket)).ok,false);
  assert.equal((await api('login',null,'reader','test-fixture-reader')).ok,false);
  const c=await api('login',null,'reader','replacement-test-pass');
  assert.equal(c.mustChange,false);assert.equal(c.address,'reader@samascanksa.com');
  assert.equal((await db.query("select count(*)::int as hits from samascan_auth.sessions")).rows[0].hits,0);
  await db.exec("update samascan_auth.admins set active=false where username='admin'");
  assert.equal((await api('verify',a.ticket)).ok,false);
  assert.ok((await api('logout',c.ticket)).ok);
  assert.equal((await api('verify',c.ticket)).ok,false);
 }finally{await db.close()}
});
