import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import * as wp from "web-push";
import {registration,seal,unseal,pushConfig,notificationOptions,cron,control,dispatch} from "../lib/sama-mail/push.mjs";
import {gateway} from "../backend/samascan-mail/index.mjs";
const conf=pushConfig(JSON.stringify({...wp.generateVAPIDKeys(),deviceKey:randomBytes(32).toString("base64url")}));
const scope="a".repeat(24),address="inbox@example.org",person={address,secret:"fixture"};
const sub={endpoint:"https://fcm.googleapis.com/fcm/send/test:fixture",keys:{p256dh:wp.generateVAPIDKeys().publicKey,auth:randomBytes(16).toString("base64url")}};
test("register a fresh baseline, verify device-only capabilities and generate an encrypted Web Push request offline",async()=>{
 assert.deepEqual(registration(sub),sub);
 for(const endpoint of ["http://fcm.googleapis.com/wp/a","https://localhost/private","https://fcm.googleapis.com.evil.invalid/fcm/send/a","https://web.push.apple.com@untrusted.invalid/a","https://fcm.googleapis.com:444/wp/a"]){
  assert.throws(()=>registration({...sub,endpoint}));
 }
 assert.throws(()=>registration({...sub,keys:{...sub.keys,p256dh:"x"}}));
 const s=seal(conf,sub,scope,address);
 assert.ok(!s.envelope.includes("fcm.googleapis.com"));
 assert.deepEqual(unseal(conf,{...s,address}),{sub,scope});
 assert.throws(()=>unseal(conf,{...s,address:"other@example.org"}));
 const packet=wp.generateRequestDetails(sub,JSON.stringify({kind:"new",scope}),notificationOptions(conf,"new"));
 assert.equal(packet.method,"POST");
 assert.ok(packet.headers.Authorization);assert.ok(packet.body.length>80);
 let recorded;
 const result=await control({action:"pushEnable",person,scope,conf,body:{subscription:sub},invoke:(task,data)=>{recorded=[task,data];return {ok:true}},getPosition:async()=>({epoch:9,next:45})});
 assert.deepEqual(result,{ok:true});assert.equal(recorded[0],"register");assert.equal(recorded[1].next,45);
 assert.equal(recorded[1].endpointId,s.endpointId);
});
test("batch one IMAP read per mailbox, notify only matching live registrations and handle stale or unreachable devices",async()=>{
 const jobs=[22,25,24,22,22].map((next,i)=>({address,epoch:i===4?20:19,next,lease:i,endpointId:String(i)}));
 let scans=0;const completed=[],sent=[];
 const invoke=async(task,data)=>{
  if(task==="poll")return {ok:true,jobs};
  if(task==="confirm")return {ok:data.lease!==3};
  if(task==="complete")completed.push(data);
  return {ok:true};
 };
 const report=await dispatch({accounts:{[address]:"fixture"}},conf,invoke,async user=>{
  scans++;assert.equal(user.address,address);return {last:24,next:25,epoch:19,unread:7};
 },async(c,j,kind,meta)=>{assert.equal(kind,"new");assert.equal(meta.unread,7);assert.match(meta.eventId,/^[a-f0-9]{24}$/);assert.deepEqual(Object.keys(meta).sort(),["eventId","unread"]);if(j.lease===2)throw Object.assign(new Error("gone"),{statusCode:410});sent.push(j.lease)});
 assert.equal(scans,1);assert.deepEqual(sent,[0]);assert.equal(report.expired,1);assert.equal(report.delivered,1);
 assert.equal(completed.find(d=>d.lease===2).outcome,"expired");
 assert.equal(completed.find(d=>d.lease===4).outcome,"ok");
 assert.equal(completed.some(d=>d.lease===3),false);
 const retry=await dispatch({accounts:{[address]:"fixture"}},conf,invoke,async()=>{throw Error("offline")});
 assert.equal(retry.failed,5);
});
test("scheduler requires the production secret and private RPC gateway",async()=>{
 const env={CRON_SECRET:randomBytes(32).toString("hex"),SAMA_MAIL_CONFIG:JSON.stringify({gateway:"fixture",accounts:{}}),SAMA_MAIL_PUSH:JSON.stringify(conf)};
 const request=x=>new Request("https://example.org/mail/notify",{headers:{authorization:"Bearer "+x}});
 let calls=0;
 const invoke=async(c,op)=>{calls++;assert.equal(op.task,"poll");return {ok:true,jobs:[]}};
 assert.equal((await cron(request("bad"),env,invoke)).status,401);
 assert.equal(calls,0);
 assert.equal((await cron(request(env.CRON_SECRET),env,invoke)).status,200);
 assert.equal(calls,1);
 const worker=gateway({get:()=>"https://fixture.invalid"},async (r,opts)=>{
  assert.ok(r.endsWith("/rpc/samascan_mail_push"));const p=JSON.parse(opts.body);
  assert.equal(p.task,"status");assert.deepEqual(p.payload,{endpointId:"fixture"});return Response.json({ok:true});
 });
 const req=new Request("https://example.org",{method:"POST",headers:{"x-mail-gateway":"a".repeat(64)},body:JSON.stringify({op:"notify",task:"status",payload:{endpointId:"fixture"}})});
 assert.equal((await worker(req)).status,200);
});
import {readFileSync} from "node:fs";
import vm from "node:vm";
test("web app alerts show no email data, reject stale bindings and reuse an open mail tab",async()=>{
 const events={},notifications=[],messages=[];
 let focused=false;
 const tab={url:"https://example.org/mail",postMessage:m=>messages.push(m),focus:async()=>{focused=true}};
 const self={
   location:{origin:"https://example.org"},navigator:{},
   addEventListener:(name,action)=>{events[name]=action},
   registration:{showNotification:async (title,options)=>notifications.push({title,options})},
   clients:{matchAll:async()=>[tab],openWindow:()=>assert.fail("should preserve the existing mail session")}
 };
 const state={scope,expires:Date.now()+800000};
 const caches={open:async()=>({match:async()=>({json:async()=>state})})};
 vm.runInNewContext(readFileSync("public/mail/sw.js","utf8"),{self,URL,caches});
 async function fire(name,value){
  let work;
  events[name]({...value,waitUntil:p=>{work=p}});await work;
 }
 const firePush=(s,kind="new")=>fire("push",{data:{json:()=>({kind,scope:s,subject:"confidential data"})}});
 await firePush("invalid-scope");assert.equal(notifications.length,0);
 await firePush(scope);assert.equal(notifications.length,1);
 assert.equal(messages[0].type,"new-mail");
 assert.doesNotMatch(JSON.stringify(notifications),/confidential/);
 const n={...notifications[0].options,close(){}};
 await fire("notificationclick",{notification:n});
 assert.equal(focused,true);assert.equal(messages[1].type,"open-inbox");
 await firePush(scope,"test");assert.equal(notifications.length,2);
 state.expires=0;await firePush(scope);assert.equal(notifications.length,2);
});

test("retry deduplication, numeric badge and test receipt are isolated from demo and CRM tabs",async()=>{
 const events={},shown=[],posted=[],badges=[],memory=new Map();
 const state={scope,expires:Date.now()+600000};
 const cache={
  match:async k=>k.endsWith("binding")?Response.json(state):memory.get(k)?.clone(),
  put:async(k,v)=>memory.set(k,v)
 };
 const origin="https://example.org";
 const tabs=["/mail?preview=1","/mail","/crm","/mail/install"].map(url=>({url:origin+url,postMessage:m=>posted.push({url,m})}));
 const self={location:{origin},navigator:{setAppBadge:async n=>badges.push(n)},
   registration:{showNotification:async(title,n)=>shown.push(n)},clients:{matchAll:async()=>tabs},
   addEventListener:(name,fn)=>{events[name]=fn}};
 vm.runInNewContext(readFileSync("public/mail/sw.js","utf8"),{self,URL,Response,caches:{open:async()=>cache}});
 function fire(kind,eventId,unread=3){
   let task;events.push({data:{json:()=>({kind,eventId,unread,scope,subject:"private"})},waitUntil:t=>{task=t}});return task;
 }
 const id="c".repeat(24);
 await Promise.all([fire("new",id),fire("new",id)]);
 assert.equal(shown.length,1);assert.deepEqual(badges,[3]);assert.equal(posted.length,1);
 assert.equal(posted[0].url,"/mail");assert.equal(posted[0].m.unread,3);
 await fire("new","b".repeat(24),5);await fire("test",null);
 assert.deepEqual(badges,[3,5]);assert.equal(posted[2].m.type,"test-shown");
 assert.doesNotMatch(JSON.stringify(shown),/private|unread|eventId/);
 assert.equal(memory.size,1);
 for(const path of ["/mail/api","/mail/notify","/mail","/mail/install","/crm","/mail/client.js?v=other","/mail/.notification-binding"]){
   events.fetch({request:{url:origin+path,method:"GET",mode:"cors"},respondWith:()=>assert.fail("Unexpected cache path "+path)});
 }
});

test("installed shell only precaches anonymous public resources, and never an authenticated navigation",async()=>{
 const events={},memory=new Map(),calls=[];
 const self={location:{origin:"https://example.org"},navigator:{onLine:true},skipWaiting:async()=>{},addEventListener:(name,fn)=>{events[name]=fn}};
 const cache={match:async key=>memory.get(key)?.clone(),put:async(key,value)=>memory.set(key,value)};
 const fetch=async(path,opts)=>{
   calls.push(path);assert.equal(opts.credentials,"omit");
   if(path==="/mail/shell?v=6")return new Response("public layout",{headers:{"x-sama-shell":"6","content-type":"text/html","content-security-policy":"default-src 'none'"}});
   return new Response("asset",{headers:{"content-type":"application/javascript"}});
 };
 vm.runInNewContext(readFileSync("public/mail/sw.js","utf8"),{self,URL,Response,fetch,caches:{open:async()=>cache}});
 let done;
 events.install({waitUntil:p=>{done=p}});await done;
 assert.equal(calls.includes("/mail"),false);assert.equal(calls.includes("/mail/api"),false);
 assert.equal(memory.has("/mail/client.js?v=6"),true);
 events.fetch({request:{url:self.location.origin+"/mail",mode:"navigate",method:"GET"},respondWith:p=>{done=p}});
 assert.equal(await (await done).text(),"public layout");
 events.fetch({request:{url:self.location.origin+"/mail/api",mode:"cors",method:"POST"},respondWith:()=>assert.fail("API intercepted")});
});
