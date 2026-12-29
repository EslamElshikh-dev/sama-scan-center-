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

import {session,forget,firstPage,cachedHead,withConnection} from "../lib/sama-mail/session.mjs";
import {operate} from "../lib/sama-mail/provider.mjs";
import {planParts} from "../lib/sama-mail/parts.mjs";

test("stream the verified profile first, isolate snapshots by session, and revalidate every read",async()=>{
 const start=async(ticket,auth,execute)=>handle(request({action:"me",inbox:true},"__Host-samasc_mail="+ticket),config,auth,execute);
 let release,checks=0;
 const wait=new Promise(resolve=>{release=resolve});
 const page={items:[{subject:"private fixture"}],before:null,unread:1};
 const auth=async()=>{checks++;return profile};
 const reply=await start(profile.ticket,auth,async(person,data)=>{
   assert.equal(person.address,profile.address);
   assert.deepEqual(data,{action:"list",folder:"inbox"});
   await wait;return page;
 });
 assert.match(reply.headers.get("cache-control"),/no-store/);
 assert.match(reply.headers.get("Server-Timing"),/auth;dur=/);
 const reader=reply.body.getReader();
 const head=JSON.parse(new TextDecoder().decode((await reader.read()).value));
 assert.equal(head.cached,null);
 release();
 assert.deepEqual(JSON.parse(new TextDecoder().decode((await reader.read()).value)),{ok:true,...page});
 const again=await start(profile.ticket,auth,async()=>page);
 const [snapshot,fresh]=(await again.text()).trim().split("\n").map(JSON.parse);
 assert.equal(snapshot.cached.items[0].subject,page.items[0].subject);
 assert.equal(fresh.ok,true);assert.equal(checks,2);
 const other=await start("c".repeat(64),async()=>({...profile,address:"two@example.org"}),async()=>({items:[]}));
 assert.doesNotMatch(await other.text(),/private fixture|one@example|temporary/);
 const secondDevice=await start("d".repeat(64),auth,async()=>({items:[]}));
 assert.doesNotMatch(await secondDevice.text(),/private fixture/);
 const invalid=await start(profile.ticket,async()=>({ok:false,code:"credentials"}),async()=>assert.fail());
 assert.equal(invalid.status,401);assert.doesNotMatch(await invalid.text(),/private fixture/);
 const locked=await start(profile.ticket,async()=>({...profile,mustChange:true}),async()=>assert.fail());
 assert.equal((await locked.json()).profile.mustChange,true);
});
test("logout invalidates in-flight lists and a server outage does not undo a successful login",async()=>{
 const cookie="__Host-samasc_mail="+profile.ticket;
 const auth=async()=>profile;
 const response=await handle(request({action:"login",name:"first",password:"fixture",inbox:true}),config,auth,async()=>{throw Error("sensitive")});
 assert.match(response.headers.get("set-cookie"),/HttpOnly/);
 const [head,failed]=(await response.text()).trim().split("\n").map(JSON.parse);
 assert.equal(head.ok,true);assert.deepEqual(failed,{ok:false,code:"provider"});
 const scope=head.profile.scope;
 let release;
 const pending=new Promise(resolve=>{release=resolve});
 const r=await handle(request({action:"me",inbox:true,scope},cookie),config,auth,async()=>pending);
 await handle(request({action:"logout",scope},cookie),config,auth);
 release({items:[{subject:"stale private data"}]});
 assert.doesNotMatch(await r.text(),/stale private data/);
});
test("coalesce only matching heads, discard old results after invalidation, and never share a busy socket",async()=>{
 const state=session("scoped","one",Date.now()+60000);
 let count=0;
 const get=()=>firstPage(state,async()=>({items:[++count]}));
 await Promise.all([get(),get()]);assert.equal(count,1);
 const old=get();state.head=null;await old;assert.equal(cachedHead(state),null);
 let opened=0,closed=0;
 const create=()=>({usable:true,async connect(){this.id=++opened},close(){closed++;this.usable=false}});
 const call=()=>withConnection(state,create,c=>c.id);
 assert.equal(await call(),1);
 assert.equal(await call(),1);
 assert.deepEqual(await Promise.all([call(),call()]),[1,2]);
 assert.equal(closed,1);
 const next=session("scoped","two",Date.now()+60000);
 assert.equal(closed,2);assert.equal(next.idle,null);assert.equal(state.closed,true);
 forget("scoped");
});
test("retry a disconnected read on a fresh socket, never replay a mutation",async()=>{
 const state=session("retry","one",Date.now()+60000);
 const create=()=>({usable:true,async connect(){},close(){this.usable=false}});
 const stale=(c,reused)=>{if(reused){c.usable=false;throw Error("offline")}return "ok"};
 await withConnection(state,create,stale);
 assert.equal(await withConnection(state,create,stale,true),"ok");
 await withConnection(state,create,stale);
 await assert.rejects(withConnection(state,create,stale,false),/offline/);
 forget("retry");
});
test("fetch only requested IMAP sections, prefer Arabic plain text, validate identity and preserve attachments",async()=>{
 const structure={type:"multipart/mixed",childNodes:[
   {type:"multipart/alternative",childNodes:[{type:"text/plain",part:"1.1",size:18},{type:"text/html",part:"1.2",size:45}]},
   {type:"application/pdf",part:"2",size:25000000,encoding:"base64",disposition:"attachment",dispositionParameters:{filename:"report.pdf"}},
   {type:"image/png",part:"3",size:100,disposition:"inline",parameters:{name:"image.png"}}
 ]};
 const body=Buffer.from("صباح الخير").toString("base64");
 let downloads=0,seen=0;
 const c={mailbox:{uidValidity:9},getMailboxLock:async()=>({release(){}}),
   async fetchOne(id,q,opts){
     assert.equal(id,"5");assert.equal(opts.uid,true);assert.equal(q.source,undefined);
     if(q.bodyStructure)return {uid:5,bodyStructure:structure,flags:new Set(),size:25000500,envelope:{messageId:"<a@b.test>"}};
     assert.deepEqual(q.bodyParts,["1.1.mime","1.1"]);
     return {uid:5,bodyParts:new Map([["1.1.mime",Buffer.from("Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n")],["1.1",Buffer.from(body)]])};
   },
   async downloadMany(id,parts,opts){
     downloads++;assert.deepEqual([id,parts,opts],["5",["3"],{uid:true}]);
     return {"3":{content:Buffer.from("picture")}};
   },async messageFlagsAdd(){seen++}
 };
 const req={action:"read",id:"9-5",folder:"inbox",parts:true};
 // A single-message fallback racing read-ahead must not change the flag.
 const peek=await operate(c,{...req,peek:true});
 assert.equal(peek.changed,false);assert.equal(seen,0);
 assert.equal(peek.message.text.trim(),"صباح الخير");
 const {message}=await operate(c,req);
 assert.equal(downloads,0);assert.equal(seen,1);
 assert.equal(message.text.trim(),"صباح الخير");assert.equal(message.mid,"<a@b.test>");
 assert.equal(message.files.length,2);assert.equal(message.files[0].name,"report.pdf");
 await assert.rejects(operate(c,{...req,action:"file",part:"1.1",index:1}),/missing/);
 await assert.rejects(operate(c,{...req,id:"10-5"}),/missing/);
 assert.equal(downloads,0);
 const result=await operate(c,{...req,action:"file",index:1,part:"3"});
 assert.equal(result.name,"image.png");assert.equal(Buffer.from(result.file,"base64").toString(),"picture");
 assert.equal(downloads,1);
 assert.equal(planParts({type:"multipart/mixed",childNodes:[{type:"message/rfc822",part:"1",size:89}]}),null);
});
test("refresh EXISTS on reused inbox sockets and avoid a redundant STATUS for a complete page",async()=>{
 const c={mailbox:{path:"INBOX",uidValidity:10,exists:0},getMailboxLock:async()=>({release(){}}),
  async noop(){this.mailbox.exists=1},async fetchAll(range){assert.equal(range,"1:1");return [{uid:34,flags:new Set()}]}};
 const page=await operate(c,{action:"list",folder:"inbox"},true);
 assert.equal(page.items[0].id,"10-34");assert.equal(page.unread,1);
});
test("rotation and expiration never expose a previous head, even with the same scope",async()=>{
 const a=session("rotation","same",Date.now()+60000,"old");
 await firstPage(a,async()=>({items:[{subject:"private"}]}));
 const b=session("rotation","same",Date.now()+60000,"replacement");
 assert.equal(a.revoked,true);assert.equal(cachedHead(b),null);
 assert.equal(session("rotation","same",Date.now()-1,"replacement"),null);
 assert.equal(b.closed,true);
});
test("simple text reuses the selected page size for one fetch, only in the same UID epoch",async()=>{
 const queries=[];
 const meta={uid:7,size:40,flags:new Set(["\\Seen"]),bodyStructure:{type:"text/plain"}};
 const c={mailbox:{path:"INBOX",uidValidity:9,exists:1},getMailboxLock:async()=>({release(){}}),
  fetchAll:async()=>[meta],async fetchOne(n,q){
    queries.push(q);
    return {...meta,...q.source?{source:Buffer.from("Content-Type: text/plain\r\n\r\nTest")}:{}};
  }};
 await operate(c,{action:"list",folder:"inbox"});
 const result=await operate(c,{action:"read",id:"9-7",folder:"inbox",parts:true},true);
 assert.equal(result.message.text.trim(),"Test");assert.equal(queries.length,1);
 c.mailbox.uidValidity=10;
 await operate(c,{action:"read",id:"10-7",folder:"inbox",parts:true},true);
 assert.equal(queries.length,3);assert.equal(queries[1].source,undefined);
});

import {getPreview,savePreview,prime,dropPreview} from "../lib/sama-mail/preview.mjs";
function fakeStore(){
 const map=new Map();
 return {map,get:async k=>map.get(k),delete:async k=>map.delete(k),
  set:async(k,v,opts)=>{assert.equal(opts.ttl,360);map.set(k,v)}};
}
const previewPage={items:Array.from({length:22},(_,i)=>({id:"8-"+(50-i),subject:"private title",name:"private sender",text:"private body",to:[{address:"private recipient"}],files:[{name:"secret.pdf"}]})),before:29,unread:3};
test("regional preview is bounded, sealed, credential-bound and expires even if the backing cache retains it",async()=>{
 const conf=JSON.parse(config),store=fakeStore(),a=profile.address;
 assert.equal(await savePreview(conf,a,previewPage,store),true);
 const [[key,sealed]]=store.map;
 assert.doesNotMatch(key+sealed,/private|example.org|temporary|secret.pdf/);
 const snap=await getPreview(conf,a,store);
 assert.equal(snap.items.length,12);assert.equal(snap.before,39);
 assert.equal(snap.items[0].subject,"private title");
 assert.doesNotMatch(JSON.stringify(snap),/body|recipient|secret.pdf/);
 const replay={get:async()=>sealed};
 assert.equal(await getPreview(conf,"two@example.org",replay),null);
 assert.equal(await getPreview({...conf,accounts:{[a]:"rotated"}},a,replay),null);
 store.map.set(key,"AA"+sealed.slice(2)+"AA");
 assert.equal(await getPreview(conf,a,store),null);
 await savePreview(conf,a,previewPage,store,Date.now()-370000);
 assert.equal(await getPreview(conf,a,store),null);
 await dropPreview(conf,a,store);assert.equal(store.map.size,0);
});
test("cold session uses only a verified mailbox preview, without waiting for IMAP; no preview on a revoked session",async()=>{
 const store=fakeStore(),conf=JSON.parse(config);
 let reads=0;
 const read=async person=>{reads++;if(person.address!==profile.address)throw Error("offline");return previewPage};
 assert.deepEqual(await prime(conf,read,store),{ready:0,updated:1,failed:1});
 assert.deepEqual(await prime(conf,read,store),{ready:1,updated:0,failed:1});
 assert.equal(reads,3);
 const open=auth=>handle(request({action:"me",inbox:true,quick:true},"__Host-samasc_mail="+"e".repeat(64)),config,auth,()=>assert.fail("cold start waited for IMAP"),store);
 const allowed=await open(async()=>profile);
 assert.match(allowed.headers.get("cache-control"),/no-store/);
 const data=await allowed.json();
 assert.equal(data.quick,true);assert.equal(data.cached.items.length,12);
 const locked=await open(async()=>({...profile,mustChange:true}));
 assert.equal((await locked.json()).cached,undefined);
 const denied=await open(async()=>({ok:false,code:"credentials"}));
 assert.equal(denied.status,401);assert.doesNotMatch(await denied.text(),/private/);
});
test("unavailable shared cache falls back to the authenticated provider stream",async()=>{
 const store={get:async()=>{throw Error("cache")},set:async()=>{throw Error("cache")}};
 const r=await handle(request({action:"me",inbox:true,quick:true},"__Host-samasc_mail="+"f".repeat(64)),config,async()=>profile,async()=>({items:[]}),store);
 const [first,second]=(await r.text()).trim().split("\n").map(JSON.parse);
 assert.equal(first.cached,null);assert.deepEqual(second,{ok:true,items:[]});
});

import {prepareText,reconcile} from "../lib/sama-mail/provider.mjs";
import {primeNavigation,navigation} from "../lib/sama-mail/preview.mjs";
test("verified, recent live summaries, separate folder keys, and an explicit fresh read",async()=>{
 const store=fakeStore(),conf=JSON.parse(config),a=profile.address;
 const warm=await primeNavigation(conf,async p=>{
   const page={items:[{id:"80-1",subject:p.address}],before:null};
   return {sent:page,drafts:{items:[],before:null}};
 },store);
 assert.equal(warm.updated,4);
 const folders=await navigation(conf,a,store);
 assert.equal(folders.sent.items[0].subject,a);
 assert.equal(folders.drafts.items.length,0);
 assert.equal(await getPreview(conf,a,store),null);
 const replay={get:async()=>store.map.values().next().value};
 assert.equal(await getPreview(conf,a,replay,"drafts"),null);
 await savePreview(conf,a,previewPage,store,Date.now(),"inbox",true);
 const cookie="__Host-samasc_mail="+"2".repeat(64);
 let calls=0;
 const call=(data,identity=profile)=>handle(request(data,cookie),config,async()=>identity,async()=>{calls++;return previewPage},store);
 const r=await (await call({action:"me",quick:true,inbox:true})).json(),scope=r.profile.scope;
 assert.ok(r.cached.live);
 assert.equal(r.folders.sent.items[0].subject,a);
 assert.equal(r.folders.drafts.items.length,0);
 const check={action:"list",scope,folder:"inbox",sync:true};
 assert.equal((await (await call(check)).json()).items.length,22);
 assert.equal(calls,0);
 assert.equal((await call(check,{ok:false,code:"credentials"})).status,401);
 assert.equal((await call({...check,action:"prepare"},{...profile,mustChange:true})).status,403);
 assert.equal((await call({...check,action:"measure",kind:"private",ms:1})).status,400);
 assert.equal(calls,0);
 await call({...check,sync:false});await call({...check,query:"fixture"});
 await savePreview(conf,a,previewPage,store,Date.now()-15000,"inbox",true);
 await call(check);assert.equal(calls,3);
});
test("bounded prepare reads text only, never sets flags or fetches attachments",async()=>{
 const parts={type:"multipart/mixed",childNodes:[
   {type:"text/plain",part:"1",size:10},{type:"application/pdf",part:"2",disposition:"attachment",size:1000000}
 ]};
 const read=[];
 const c={
   async fetchAll(range,q,options){
     assert.equal(options.uid,true);
     if(q.source){
       assert.equal(range,"5");
       return [{uid:5,source:Buffer.from("Subject: hello\r\nContent-Type: text/plain\r\n\r\nprepared")}];
     }
     return [{uid:5,size:74,bodyStructure:{type:"text/plain"}},{uid:7,size:200000,bodyStructure:{type:"text/plain"}},
       {uid:8,size:56,bodyStructure:{type:"text/plain"},flags:new Set(["\\Deleted"])},
       {uid:9,size:1000010,bodyStructure:parts},{uid:11,size:10,bodyStructure:{type:"text/plain"}}];
   },
   async fetchOne(id,q){
     read.push(q.bodyParts);
     return {uid:Number(id),bodyParts:new Map([["1.mime",Buffer.from("Content-Type: text/plain")],["1",Buffer.from("test")]])};
   }
 };
 const b={folder:"inbox",ids:["10-5","10-7","10-8","10-9"]};
 const {messages}=await prepareText(c,b,10n);
 assert.deepEqual(messages.map(m=>m.id),["10-5","10-9"]);
 assert.equal(messages[0].text.trim(),"prepared");assert.equal(messages[0].unread,true);
 assert.deepEqual(read,[["1.mime","1"]]);assert.equal(messages[1].files[0].part,"2");
 await assert.rejects(prepareText(c,b,11),/missing/);
 await assert.rejects(prepareText(c,{...b,ids:b.ids.concat(b.ids)},10),/invalid/);
});
test("flag reconciliation detects externally read, flagged and replaced messages",async()=>{
 const previous={items:[{id:"11-4",unread:true}],unread:1,before:null};
 const c={mailbox:{exists:1,uidValidity:11n},fetchAll:async()=>[{uid:4,flags:new Set(["\\Seen","\\Flagged"])}]};
 const fresh=await reconcile(c,previous);
 assert.equal(fresh.unread,0);assert.ok(fresh.items[0].starred);
 c.fetchAll=async()=>[{uid:8,flags:new Set()}];
 assert.equal((await reconcile(c,fresh)).items[0].id,"11-8");
});
