import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {handle} from "../lib/sama-mail/gateway.mjs";
import {scheduled,dispatchOutbox} from "../lib/sama-mail/outbox.mjs";
import {initializeOutbox,outboxStore} from "../lib/sama-mail/outbox-store.mjs";

const a={address:"a@example.org",username:"a",display:"First"},b={address:"b@example.org",username:"b",display:"Second"};
const letter=()=>({action:"schedule",key:randomUUID(),at:Math.ceil((Date.now()+180000)/60000)*60000,
  to:"friend@example.org",subject:"private subject",text:"سما",cc:"",files:[{name:"private.txt",data:"YWJj",size:3}],
  rich:[[2,0,[["سما",7,2,4,3]]]]});
async function fixture(){
 const rows=new Map(),reserved=new Set(),config={gateway:randomUUID(),accounts:{[a.address]:"one",[b.address]:"two"}};
 let now=Date.now();
 const clock=()=>now;
 const db={
   read:async path=>rows.get(path),
   async write(path,text,etag){
     if(rows.get(path)?.etag!==etag)return false;
     rows.set(path,{text,etag:randomUUID()});return true;
   },
   async remove(path){rows.delete(path)},
   async *bodies(){for(const pathname of rows.keys())if(pathname.includes("payload/"))yield {pathname,uploadedAt:new Date(0)}}
 };
 const reserve=async id=>{
   if(reserved.has(id))return {ok:false,code:"schedule_changed"};
   reserved.add(id);
   return {ok:true};
 };
 await initializeOutbox(config,db);
 const queue=person=>outboxStore(config,person,reserve,db,clock);
 return {db,rows,reserved,config,queue,clock,travel:t=>{now=t},api:(user,data)=>scheduled(config,user,data,queue(user))};
}
test("private queue enforces revision, owner, authenticated ciphertext and irreversible cancellation",async()=>{
 const {rows,api,queue,travel}=await fixture(),doc=letter();
 await api(a,doc);
 const key={id:doc.key,version:1};
 assert.doesNotMatch(JSON.stringify([...rows]),/private|سما|friend|example\.org|First|YWJj/);
 assert.deepEqual((await api(b,{action:"scheduledList"})).items,[]);
 for(const action of ["scheduledRead","reschedule","cancelSchedule"]){
   await assert.rejects(api(b,{...doc,...key,action}),/schedule_changed/);
 }
 assert.equal((await api(a,{action:"scheduledList"})).items[0].attachment,true);
 assert.deepEqual((await api(a,{action:"scheduledRead",...key})).letter.rich,doc.rich);
 await api(a,{...doc,...key,action:"reschedule",at:doc.at+60000});
 assert.equal(rows.size,2);
 await assert.rejects(api(a,{action:"cancelSchedule",...key}),/schedule_changed/);
 await api(a,{action:"cancelSchedule",...key,version:2});
 assert.equal(rows.size,1);
 await assert.rejects(api(a,doc),/schedule_changed/);
 travel(doc.at+70000);
 assert.equal((await queue()("claim")).job,undefined);
 const index=rows.get("mail/v1/queue.bin");
 index.text=index.text.slice(0,12)+"aaaaaa"+index.text.slice(18);
 await assert.rejects(queue()("claim"));
});
test("competing schedulers lease once, persist the original ID and retry only the IMAP copy",async()=>{
 const {config,api,queue,travel,reserved,rows}=await fixture(),doc=letter();
 await api(a,doc);
 assert.ok(reserved.has(doc.key));
 assert.equal((await queue()("claim")).job,undefined);
 let smtp=0,copies=0,mid;
 const fake=async(person,content,claim,state,stats,options)=>{
   assert.equal(person.address,a.address);
   assert.equal(content.to,doc.to);
   assert.equal(content.files[0].data,"YWJj");
   if(options.archiveOnly){
     copies++;assert.equal(options.messageId,mid);
     return {saved:true};
   }
   await claim();smtp++;mid=options.messageId;
   return {saved:false};
 };
 travel(doc.at);
 await Promise.all(Array.from({length:5},()=>dispatchOutbox(config,queue(),fake)));
 assert.equal(smtp,1);assert.equal(copies,0);
 assert.equal((await api(a,{action:"scheduledList"})).items[0].status,"copy");
 travel(doc.at+61000);
 await dispatchOutbox(config,queue(),fake);
 assert.equal(smtp,1);assert.equal(copies,1);
 assert.equal(rows.size,1);
 assert.deepEqual((await api(a,{action:"scheduledList"})).items,[]);
});
test("claim versus cancel, late SMTP settlements, stale workers and rotated mailbox credentials",async()=>{
 const {api,queue,travel,config}=await fixture(),doc=letter(),cron=queue();
 await api(a,doc);travel(doc.at);
 const [taken,cancelled]=await Promise.all([cron("claim"),queue(a)("cancel",{id:doc.key,version:1})]);
 assert.notEqual(!!taken.job,cancelled.ok);
 if(taken.job){
   assert.equal((await cron("finish",{id:doc.key,result:"done",lease:randomUUID()})).ok,false);
   travel(doc.at+301000);
   assert.equal((await cron("claim")).job,undefined);
   assert.equal((await api(a,{action:"scheduledList"})).items[0].status,"unknown");
   assert.equal((await cron("finish",{id:doc.key,lease:taken.job.lease,result:"copy"})).ok,false);
 }
 const next={...letter(),at:doc.at+600000};
 await api(b,next);
 config.accounts[b.address]="changed";
 travel(next.at);
 assert.equal((await cron("claim")).skipped,true);
 assert.equal((await api(b,{action:"scheduledList"})).items[0].status,"failed");
});
test("the gateway binds identity and dispatch key to the live session and never accepts a worker operation",async()=>{
 const {db,config,clock}=await fixture(),ticket="a".repeat(64);
 const scope=createHash("sha256").update("mail-scope:"+ticket).digest("hex").slice(0,24);
 let current=a;
 const reserved=[],invoked=[];
 const auth=async(c,body)=>{
   invoked.push(body.op);
   if(!current)return {ok:false,code:"credentials"};
   if(body.op==="dispatch")reserved.push(body.key);
   return {ok:true,...current,expires:Date.now()+60000,mustChange:false};
 };
 const url="https://example.org/mail/api",call=async data=>{
   const req=new Request(url,{method:"POST",headers:{"content-type":"application/json",origin:"https://example.org",
     "x-sama-mail":"1",cookie:"__Host-samasc_mail="+ticket},body:JSON.stringify({...data,scope})});
   const response=await handle(req,JSON.stringify(config),auth,()=>assert.fail("no SMTP"),null,
     (c,who,reserve)=>outboxStore(c,who,reserve,db,clock));
   return response.json();
 };
 const d=letter();
 assert.equal((await call({action:"claim"})).ok,false);
 assert.equal((await call({...d,from:b.address})).ok,false);
 assert.equal((await call(d)).ok,true);
 assert.equal((await call(d)).ok,false);
 assert.deepEqual(reserved,[d.key]);
 current=b;
 assert.deepEqual((await call({action:"scheduledList"})).items,[]);
 assert.equal((await call({action:"scheduledRead",id:d.key,version:1})).ok,false);
 current=null;
 assert.equal((await call({action:"scheduledList"})).code,"credentials");
 assert.equal(invoked.includes("login"),false);
});
