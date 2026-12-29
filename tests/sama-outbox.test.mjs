import {test} from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import {compose,persist,runMail} from "../lib/sama-mail/provider.mjs";
import {restore,formatted} from "../lib/sama-mail/format.mjs";
import {parse} from "../lib/sama-mail/parts.mjs";
import {scheduled,dispatchOutbox,queueCopy,scheduledCron} from "../lib/sama-mail/outbox.mjs";
const person={address:"fixture@example.org",display:"Test"};
const config={gateway:"isolated",accounts:{[person.address]:"stub"}};
const letter=()=>({key:crypto.randomUUID(),at:Math.ceil((Date.now()+120000)/60000)*60000,action:"schedule",subject:"confidential",
 to:"friend@example.org",cc:"",text:"نص تجريبي",files:[{name:"fixture.txt",data:"dGVzdA==",size:4}]});

test("rich Arabic and Latin MIME round trip with plain text, lists and no active HTML",async()=>{
 const rich=[[2,0,[["Hello <img src=x> & السلام",7,1,5,2]]],[1,1,[["عنصر",0,0,0,0]]],[3,2,[["One",1,3,4,5]]]];
 const mail=compose(person,{...letter(),action:"send",rich});
 assert.match(mail.html,/font-weight:bold;font-style:italic;text-decoration:underline/);
 assert.match(mail.html,/color:#006f7e/);assert.match(mail.html,/text-align:center/);
 assert.doesNotMatch(mail.html,/<img/);assert.match(mail.text,/• عنصر\n1\. One/);
 const raw=await nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows"}).sendMail(mail);
 const parsed=await parse(raw.message);
 assert.deepEqual(restore(parsed.html,parsed.text),rich);
 assert.equal(restore(parsed.html.replace("bold","invalid"),parsed.text),undefined);
 assert.equal(restore(parsed.html,"unrelated"),undefined);
 assert.equal(parsed.attachments[0].filename,"fixture.txt");
 assert.throws(()=>formatted([[1,1,[["bad",8,9,6,1]]]]));
 assert.throws(()=>compose(person,{...letter(),rich:[[1,1,[["<script>",1,0,0,"url(...)"]]]]}));
});

test("Sent verifies a real Message-ID, survives unsupported SEARCH and ignores draft cleanup errors",async()=>{
 let count=0,rows=[];
 const c={mailbox:{exists:0},list:async()=>[{path:"Sent"},{path:"Drafts"}],capabilities:new Map([["UIDPLUS",true]]),
 getMailboxLock:async path=>{if(path==="Drafts")throw Error("cleanup failed");return {release(){}}},
 fetchAll:async()=>rows,append:async()=>{count++;return true}};
 const meta={messageId:"<fixture@example.org>"};
 await persist(c,"sent",meta,"raw","9-1");assert.equal(count,1);
 rows=[{uid:4,envelope:meta}];c.mailbox.exists=1;
 await persist(c,"sent",meta,"raw");assert.equal(count,1);
 rows=[{uid:4,envelope:{messageId:"<another>"}}];
 await persist(c,"sent",meta,"raw");assert.equal(count,2);
});
test("retrying a lost Sent copy never opens an SMTP transport or claims another send",async t=>{
 let smtp=0,appends=0;
 const original=nodemailer.createTransport;
 t.mock.method(nodemailer,"createTransport",opts=>{
   if(!opts.streamTransport){smtp++;throw Error("SMTP forbidden")}
   return original(opts);
 });
 const c={usable:true,mailbox:{exists:0},list:async()=>[{path:"Sent"}],getMailboxLock:async()=>({release(){}}),
  append:async()=>{appends++;return true},close(){}};
 const state={until:Date.now()+5000,idle:{until:Date.now()+5000,client:c}};
 await runMail(person,{...letter(),action:"send"},()=>assert.fail("claim"),state,{}, {archiveOnly:true,messageId:"<test@example.org>"});
 assert.equal(appends,1);assert.equal(smtp,0);state.idle?.dispose();
});

test("sealed scheduling, owner and version isolation, disabled early send and copy-only recovery",async()=>{
 let payload;
 const b=letter();
 await scheduled(config,person,b,async(task,p)=>{assert.equal(task,"create");payload=p;return {ok:true}});
 assert.doesNotMatch(JSON.stringify(payload),/confidential|friend@|نص تجريبي|fixture\.txt|dGVzdA/);
 const read={action:"scheduledRead",id:b.key,version:1};
 const fetch=async()=>({ok:true,...payload});
 assert.equal((await scheduled(config,person,read,fetch)).letter.files[0].data,b.files[0].data);
 await assert.rejects(scheduled(config,{address:"other@example.org"},read,fetch));
 await assert.rejects(scheduled(config,person,{...read,id:crypto.randomUUID()},fetch));
 await assert.rejects(scheduled(config,person,{...b,at:0},fetch),/schedule_time/);
 await assert.rejects(scheduled(config,person,{...b,to:"bad"},fetch),/address/);
 const job={id:b.key,address:person.address,display:"Name",lease:crypto.randomUUID(),body:payload.body};
 let finished,first=true,sends=0,files=0;
 async function rpc(task,p){
   if(task==="finish"){finished=p;return {ok:true}}
   if(first){first=false;return {ok:true,job}}
   return {ok:true};
 }
 const deliver=async(p,doc,claim,state,stats,opts)=>{
   assert.equal(doc.to,b.to);assert.equal(p.address,person.address);
   if(opts.archiveOnly){files++;return {saved:true}}
   await claim();sends++;return {sent:true,saved:false};
 };
 await dispatchOutbox(config,rpc,deliver);
 assert.equal(finished.result,"copy");assert.equal(sends,1);
 first=true;job.copy=true;await dispatchOutbox(config,rpc,deliver);
 assert.equal(finished.result,"done");assert.equal(files,1);assert.equal(sends,1);
 first=true;job.copy=false;
 await dispatchOutbox(config,rpc,async(p,d,claim)=>{await claim();throw Error("disconnect")});
 assert.equal(finished.result,"unknown");
 const lost={saved:false,filing:{messageId:"<test@example.org>",date:Date.now()}};
 await queueCopy(config,person,b,lost,async(task,p)=>{assert.equal(task,"copy");assert.equal(p.id,b.key);return {ok:true}});
 assert.equal(lost.retrying,true);assert.equal(lost.filing,undefined);
});

test("production-only cron with valid server credential",async()=>{
 const secret="t".repeat(32),env={VERCEL_ENV:"production",CRON_SECRET:secret,SAMA_MAIL_CONFIG:JSON.stringify(config)};
 const url="https://example.org/mail/dispatch";
 const req=new Request(url,{headers:{authorization:"Bearer "+secret}});
 const invoke=()=>async()=>({ok:true});
 assert.equal((await scheduledCron(new Request(url),env,invoke)).status,401);
 assert.equal((await scheduledCron(req,{...env,VERCEL_ENV:"preview"},invoke)).status,401);
 assert.equal((await scheduledCron(req,env,invoke)).status,200);
});
