import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import { connectionPool } from '../lib/sama-mail/connections.mjs';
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

test("startup streams only a verified profile, then its inbox with no additional auth call",async()=>{
 let release,executed=0,checks=0;
 const pending=new Promise(resolve=>{release=resolve});
 const auth=async()=>{checks++;return profile};
 const accept=req=>{req.headers.set("accept","application/x-ndjson");return req};
 const run=async(person,b)=>{
   executed++;
   assert.equal(person.address,profile.address);
   assert.equal(person.secret,"temporary-1");
   assert.deepEqual(b,{action:"list",folder:"inbox",filter:"",query:"",before:null});
   await pending;
   return {items:[{id:"1-1"}],before:null,unread:1};
 };
 const req=accept(request({action:"login",preload:"inbox",folder:"sent",address:"two@example.org",name:"first",password:"test-credentials"}));
 const res=await handle(req,config,auth,run);
 assert.match(res.headers.get("cache-control"),/no-store/);
 assert.match(res.headers.get("content-type"),/x-ndjson/);
 const cookie=res.headers.get("set-cookie");
 assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
 const reader=res.body.getReader(),decode=new TextDecoder();
 const first=decode.decode((await reader.read()).value);
 const {scope,address}=JSON.parse(first).profile;
 assert.equal(address,profile.address);
 assert.doesNotMatch(first,/temporary|secret|ticket/);
 release();
 assert.deepEqual(JSON.parse(decode.decode((await reader.read()).value)),{ok:true,items:[{id:"1-1"}],before:null,unread:1});
 assert.equal((await reader.read()).done,true);assert.equal(checks,1);
 const me={action:"me",preload:"inbox"};
 for(const r of [
  await handle(accept(request(me)),config,auth,run),
  await handle(accept(request(me,cookie)),config,async()=>({...profile,mustChange:true}),run),
  await handle(accept(request({...me,scope:"other"},cookie)),config,auth,run),
  await handle(request(me,cookie),config,auth,run)
 ])assert.match(r.headers.get("content-type"),/application\/json/);
 assert.equal(executed,1);
 const resumed=await handle(accept(request({...me,scope},cookie)),config,auth,async()=>{throw new Error("private details")});
 const result=(await resumed.text()).trim().split("\n").map(line=>JSON.parse(line));
 assert.equal(result[0].profile.scope,scope);
 assert.deepEqual(result[1],{ok:false,code:"provider"});
});

function fakePool(){
 let now=0;
 const clients=[];
 const pool=connectionPool(()=>{
   const c=Object.assign(new EventEmitter(),{
     async connect(){this.usable=true},
     close(){this.usable=false;this.emit("close")}
   });
   clients.push(c);
   return c;
 },()=>now);
 const person={address:profile.address,secret:"one",scope:"a",expires:100000};
 return {pool,clients,person,tick:n=>{now+=n}};
}
test("IMAP reuse is bounded by session, credentials, time and exclusive ownership",async()=>{
 const {pool,clients,person,tick}=fakePool(),run=(p=person)=>pool.use(p,c=>c);
 const first=await run();
 assert.equal(await run(),first);
 const other=await run({...person,scope:"b"});
 assert.notEqual(other,first);
 await pool.use(person,async active=>{
   assert.equal(active,first);
   const nested=await run();
   assert.notEqual(nested,active);assert.equal(nested.usable,false);
 });
 const changed=await run({...person,secret:"two"});
 assert.equal(first.usable,false);assert.notEqual(changed,first);
 const switched=await run({...person,address:"two@example.org",secret:"two"});
 assert.equal(changed.usable,false);
 pool.forget(person.scope);
 assert.equal(switched.usable,false);
 tick(16000);
 await run();
 assert.equal(other.usable,false);
 assert.equal((await run({...person,scope:null})).usable,false);
 for(let i=0;i<10;i++)await run({...person,scope:"s"+i});
 assert.equal(clients.filter(c=>c.usable).length,4);
 tick(100000);
 assert.equal((await run({...person,scope:"expired"})).usable,false);
 for(let i=0;i<10;i++)pool.forget("s"+i);
 pool.forget(person.scope);
 assert.ok(clients.every(c=>!c.usable));
});
test("only a disconnected, reused read retries once and never after session removal",async()=>{
 const {pool,person}=fakePool();
 const noop=()=>{};
 await pool.use(person,noop);
 let calls=0;
 const read=c=>{
   if(++calls===1){c.close();throw Error("disconnected")}
   return true;
 };
 assert.equal(await pool.use(person,read,()=>true),true);assert.equal(calls,2);
 for(const revoke of [true,false]){
   await pool.use(person,noop);
   calls=0;
   await assert.rejects(pool.use(person,c=>{
     calls++;
     if(revoke)pool.forget(person.scope);
     c.close();throw Error("lost");
   },()=>revoke),/lost/);
   assert.equal(calls,1);
 }
});
test("a complete small inbox counts unread directly, filtered pages still request the total",async()=>{
 let status=0;
 const c={mailbox:{exists:2},status:async()=>{status++;return {unseen:4}},search:async()=>[1,2],
   fetchAll:async()=>[{uid:2,size:24,flags:new Set(["\\Seen"])},{uid:1,size:9,flags:new Set()}]};
 const b={folder:"inbox"};
 assert.equal((await listPage(c,b,"INBOX",11)).unread,1);assert.equal(status,0);
 assert.equal((await listPage(c,{...b,query:"x"},"INBOX",11)).unread,4);assert.equal(status,1);
});
