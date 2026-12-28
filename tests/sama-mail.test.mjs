import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../lib/sama-mail/gateway.mjs';
import { compose,mailbox,listPage } from '../lib/sama-mail/provider.mjs';
import { gateway } from '../backend/samascan-mail/index.mjs';
const endpoint="https://example.org/mail/api";
const profile={ok:true,address:'one@example.org',display:'First',expires:Date.now()+3600000,ticket:'b'.repeat(64),mustChange:false};
const config=JSON.stringify({gateway:'testing-secret',accounts:{'one@example.org':'temporary-1','two@example.org':'temporary-2'}});
const request=(body,cookie="",origin="https://example.org")=>new Request(endpoint,{method:"POST",headers:{"x-sama-mail":"1",origin,"content-type":"application/json",cookie},body:JSON.stringify(body)});
test('cookies, address overrides, locked accounts, cross-session checks, CSRF and logout',async()=>{
 const auth=async()=>profile;
 const reply=await handle(request({action:'login',name:'first',password:'test-credentials'}),config,auth);
 assert.equal(reply.status,200);
 const cookie=reply.headers.get('set-cookie');assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
 const result=await reply.json();assert.doesNotMatch(JSON.stringify(result),/temporary|secret|ticket/);
 const scope=result.profile.scope;
 const cmd={action:'list',folder:'inbox',scope};let calls=0;
 async function run(person){calls++;assert.equal(person.secret,'temporary-1');return {items:[]}}
 for(const req of [request(cmd),request(cmd,cookie,'https://other.invalid'),request({...cmd,address:'two@example.org'},cookie),request({...cmd,scope:'stale'},cookie)]){
  assert.ok((await handle(req,config,auth,run)).status>=400);
 }
 assert.equal((await handle(request(cmd,cookie),config,async()=>({...profile,mustChange:true}),run)).status,403);
 assert.equal(calls,0);
 assert.equal((await handle(request(cmd,cookie),config,auth,run)).status,200);
 assert.equal(calls,1);
 assert.equal((await handle(request(cmd,cookie),config,async()=>({ok:false,code:'credentials'}),run)).status,401);
 assert.equal(calls,1);
 assert.match((await handle(request({action:'logout',scope},cookie),config,auth)).headers.get('set-cookie'),/Max-Age=0/);
});
test('fixed sender, safe attachments, client can select only known mailboxes', async()=>{
 const draft={action:'send',to:'user@example.org',from:'hacker@example.org',text:'ok',subject:'intro',files:[{name:'note.txt',data:'c2FmZQ==',path:'file:///tmp/never',href:'https://example.org'}]};
 const msg=compose(profile,draft);
 assert.equal(msg.from.address,profile.address);
 assert.equal(msg.attachments[0].content.toString(),'safe');
 assert.equal(msg.attachments[0].path,undefined);assert.ok(msg.disableFileAccess&&msg.disableUrlAccess);
 assert.throws(()=>compose(profile,{...draft,to:'hello@site.com\r\nBCC: third@example.org'}));
 assert.throws(()=>compose(profile,{...draft,subject:'hi\nfrom:'}));
 assert.throws(()=>compose(profile,{...draft,files:[{name:"a",data:"a".repeat(4200000)}]}));
 await assert.rejects(mailbox({},'another_user'));
 assert.equal(await mailbox({list:async()=>[{path:'LarkSent',specialUse:'\\Sent'}]},'sent'),'LarkSent');
});
test('gateway rejects unauthenticated direct calls',async()=>{
 const worker=gateway({},()=>assert.fail('should not call the database'));
 assert.equal((await worker(request({op:"login"}))).status,403);
});

test("first IMAP page is bounded, with UID cursor, search, and a deleted-message fallback",async()=>{
 const b={folder:"inbox"},calls=[];
 const make=uid=>({uid,flags:new Set()});
 const recent=Array.from({length:23},(_,i)=>make(200+i*2));
 const c={mailbox:{exists:100000},status:async()=>({unseen:5}),
   fetchAll:async(range,props,opts)=>{
    calls.push(range);assert.equal(props.uid,true);
    return opts?.uid?range.split(",").map(n=>make(Number(n))):recent.slice()
   },
   search:async query=>{calls.push(query);return [1,2,3]}
 };
 const r=await listPage(c,b,"INBOX",19);
 assert.deepEqual(calls,["99978:100000"]);assert.equal(r.items.length,22);assert.equal(r.unread,5);
 assert.equal(r.items[0].id,"19-244");assert.equal(r.before,202);
 const older=await listPage(c,{...b,before:3},"INBOX",19);
 assert.equal(calls[1].uid,"1:2");assert.deepEqual(older.items.map(m=>m.id),["19-2","19-1"]);
 assert.equal(older.before,null);
 recent[10].flags.add("\\Deleted");
 await listPage(c,b,"INBOX",19);assert.deepEqual(calls.at(-2),{deleted:false});
 await listPage(c,{...b,filter:"starred"},"INBOX",19);assert.equal(calls.at(-2).flagged,true);
 await listPage(c,{...b,filter:"unread",query:"agenda"},"INBOX",19);assert.equal(calls.at(-2).seen,false);assert.equal(calls.at(-2).or[0].subject,"agenda");
 c.mailbox.exists=0;
 assert.deepEqual((await listPage(c,b,"INBOX",19)).items,[]);
});
