import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { createHandler, normalizePhone, parseCalls } from "../backend/samascan-live-comms/index.mjs";

const endpoint="https://example.invalid/functions/v1/samascan-live-comms";
const id="00000000-0000-4000-8000-000000000001";
const phoneId="123456789012345";
const adminToken="a".repeat(64);
const sha=text=>createHash("sha256").update(text).digest("hex");
const hmac=(secret,raw)=>createHmac("sha256",secret).update(raw).digest("hex");
function harness(approvedKapso=true){
 const calls=[];let config=null;let pairResult={ok:true,id,createdAt:new Date().toISOString()};
 const env=new Map([["SUPABASE_URL","https://db.invalid"],["SUPABASE_PUBLISHABLE_KEYS",JSON.stringify({default:"public-key"})],["SUPABASE_SECRET_KEYS",JSON.stringify({default:"isolated-service-secret"})]]);
 if(approvedKapso)env.set("SAMASCAN_APPROVED_KAPSO","true");
 const handler=createHandler(env,async(url,options)=>{
  assert.equal(options.headers.apikey,"isolated-service-secret");
  const name=url.split("/").pop(),args=JSON.parse(options.body);
  calls.push({name,args});
  if(name==="samascan_live_comms_webhook_config")return Response.json(config||{ok:false,code:"credentials"});
  if(name==="samascan_live_comms_admin"){
   if(args.p_session!==adminToken)return Response.json({ok:false,code:"credentials"});
   if(args.p_action==="pair_whatsapp"&&pairResult.ok)config={ok:true,provider:args.p_payload.provider,sealed:args.p_payload.sealed,verifyHash:args.p_payload.verifyHash,phoneNumberId:args.p_payload.phoneNumberId};
   return Response.json(pairResult);
  }
  if(name==="samascan_live_comms_ingest")return Response.json({ok:true,stored:args.p_events.length});
  throw new Error("unexpected RPC");
 });
 const post=(path,body,headers={})=>handler(new Request(endpoint+path,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:typeof body==="string"?body:JSON.stringify(body)}));
 const admin=(action,payload,token=adminToken)=>post("/admin",{action,payload,token},{apikey:"public-key"});
 const paired=async(provider="kapso")=>{
  const appSecret="b".repeat(32);
  const response=await admin("pair_whatsapp",{provider,phoneNumberId:phoneId,confirmed:true,...(provider==="meta"?{appSecret}:{})});
  assert.equal(response.status,200);const value=await response.json();
  return {...value,secret:provider==="kapso"?value.credentials.signingSecret:appSecret};
 };
 return {calls,post,admin,handler,paired,setPairResult:value=>{pairResult=value;}};
}
const wa=(changes)=>({object:"whatsapp_business_account",entry:[{id:"WABA_TEST",changes}]});
const payload=(field,events,number=phoneId)=>({field,value:{messaging_product:"whatsapp",metadata:{phone_number_id:number},[field==="messages"?"messages":"message_echoes"]:events}});
const stamp=()=>String(Math.floor(Date.now()/1000)-5);
const message=(extra={})=>({id:"wamid.isolated",from:"966500000888",timestamp:stamp(),type:"text",text:{body:"DO NOT PERSIST CONTENT"},...extra});
const callRow=(extra={})=>({_id:3,number:"0500000888",date:Date.now()-1000,duration:31,type:1,subscription_id:"test-sim",...extra});
test("Saudi phone normalization never guesses short, private or ambiguous international numbers",()=>{
 assert.equal(normalizePhone("٠٥٠٠٠٠٠٨٨٨"),"+966500000888");
 assert.equal(normalizePhone("011 222 3344"),"+966112223344");
 assert.equal(normalizePhone("00966500000888"),"+966500000888");
 assert.equal(normalizePhone("201234567890",true),"+201234567890");
 assert.equal(normalizePhone("-1"),null);assert.equal(normalizePhone("999"),null);
});
test("Android snapshots preserve real timestamps, status and device account and collapse duplicate rows",async()=>{
 const h=harness(),row=callRow();
 const response=await h.post("/calls/"+id,{from:Date.now()/1000-3600,to:Date.now()/1000,rows:[row,row,callRow({_id:4,date:row.date,number:"-1",type:3,duration:0})]},{Authorization:"Bearer "+"d".repeat(64)});
 assert.equal(response.status,200);
 const args=h.calls.at(-1).args;
 assert.equal(args.p_hash,sha("d".repeat(64)));
 assert.equal(args.p_events.length,2);assert.equal(args.p_events[0].external_id,"3:"+row.date);
 assert.equal(args.p_events[0].occurred_at,new Date(row.date).toISOString());
 assert.equal(args.p_events[0].phone,"+966500000888");assert.equal(args.p_events[0].status,"answered");
 assert.equal(args.p_events[0].account_id,"test-sim");
 assert.equal(args.p_events[1].phone,null);assert.equal(args.p_events[1].status,"missed");
 assert.equal(args.p_complete,true);
});
test("500-row query is not falsely marked complete; empty heartbeat is supported",()=>{
 const to=Math.floor(Date.now()/1000);const row=callRow({date:to*1000-1000});
 assert.equal(parseCalls({from:to-60,to,rows:[]}).p_complete,true);
 assert.equal(parseCalls({from:to-60,to,rows:Array.from({length:500},(_,i)=>({...row,_id:i}))}).p_complete,false);
 assert.throws(()=>parseCalls({from:to-60,to,rows:[{...row,type:999}]}));
 assert.throws(()=>parseCalls({from:to-60,to,rows:[row,{...row,type:2}]}));
 assert.throws(()=>parseCalls({from:to-60,to,rows:[{...row,date:(to-61)*1000}]}));
});
test("missing bearer, invalid route and oversize body never reach the database",async()=>{
 const h=harness();
 assert.equal((await h.post("/calls/"+id,{})).status,401);
 assert.equal((await h.post("/calls/not-a-uuid",{})).status,404);
 assert.equal((await h.post("/calls/"+id,"x".repeat(200000),{Authorization:"Bearer "+"b".repeat(64)})).status,400);
 assert.equal(h.calls.length,0);
});
test("pairing uses authenticated admin RPC, hashes bearer, and returns key only on successful creation",async()=>{
 const h=harness();
 const params={scope:"dedicated",confirmed:true};
 assert.equal((await h.post("/admin",{action:"pair_calls",payload:params,token:adminToken})).status,401);
 assert.equal((await h.admin("pair_calls",{...params,confirmed:false})).status,400);
 assert.equal((await h.admin("pair_calls",params,"b".repeat(64))).status,401);
 const response=await h.admin("pair_calls",params),value=await response.json();
 assert.match(value.credentials.token,/^[a-f0-9]{64}$/);
 assert.equal(h.calls.at(-1).args.p_payload.hash,sha(value.credentials.token));
 assert.ok(!JSON.stringify(h.calls.at(-1)).includes(value.credentials.token));
 h.setPairResult({ok:false,code:"conflict"});
 const duplicate=await h.admin("pair_calls",params);
 assert.equal(duplicate.status,409);assert.equal((await duplicate.json()).credentials,undefined);
});
test("external Kapso pairing is disabled by default pending explicit healthcare provider/privacy approval",async()=>{
 const h=harness(false);
 const response=await h.admin("pair_whatsapp",{provider:"kapso",phoneNumberId:phoneId,confirmed:true});
 assert.equal(response.status,403);assert.equal(h.calls.length,0);
});
test("Kapso signed raw inbound and app echoes map to metadata only; no bodies or statuses enter CRM",async()=>{
 const h=harness(),p=await h.paired();
 assert.ok(!JSON.stringify(h.calls.at(-1)).includes(p.secret),"HMAC key sealed before database write");
 const raw=JSON.stringify(wa([payload("messages",[message(),message()]),payload("smb_message_echoes",[message({id:"wamid.out",to:"966500000888",from:undefined})]),{field:"history",value:{messages:[message({id:"history"})]}},{field:"messages",value:{metadata:{phone_number_id:phoneId},statuses:[{id:"delivery",status:"read"}]}}]));
 const response=await h.post("/whatsapp/"+id,raw,{"X-Webhook-Signature":hmac(p.secret,raw)});
 assert.equal(response.status,200);const args=h.calls.at(-1).args;
 assert.equal(args.p_phone_number_id,phoneId);assert.equal(args.p_events.length,2);
 assert.deepEqual(args.p_events.map(e=>e.status),["inbound","outbound"]);
 assert.ok(!JSON.stringify(args).includes("DO NOT PERSIST CONTENT"));assert.equal(args.p_events[0].peer_key,"p:+966500000888");
});
test("invalid, tampered, wrong-account, or history-only webhook cannot create actual contacts",async()=>{
 const h=harness(),p=await h.paired(),raw=JSON.stringify(wa([payload("messages",[message()])]));
 assert.equal((await h.post("/whatsapp/"+id,raw,{})).status,401);
 assert.equal((await h.post("/whatsapp/"+id,raw+" ",{"X-Webhook-Signature":hmac(p.secret,raw)})).status,401);
 const wrong=JSON.stringify(wa([payload("messages",[message()],"99999999")]));
 assert.equal((await h.post("/whatsapp/"+id,wrong,{"X-Webhook-Signature":hmac(p.secret,wrong)})).status,403);
 const history=JSON.stringify(wa([{field:"history",value:{messages:[message()]}}]));
 assert.equal((await h.post("/whatsapp/"+id,history,{"X-Webhook-Signature":hmac(p.secret,history)})).status,200);
 assert.equal(h.calls.filter(r=>r.name==="samascan_live_comms_ingest").length,0);
});
test("unknown sender remains unknown, and business-scoped ID can be counted without storing it verbatim",async()=>{
 const h=harness(),p=await h.paired();
 const raw=JSON.stringify(wa([payload("messages",[message({from:undefined,from_user_id:"business-scoped-ID"}),message({id:"wamid.2",from:undefined})])]));
 assert.equal((await h.post("/whatsapp/"+id,raw,{"X-Webhook-Signature":hmac(p.secret,raw)})).status,200);
 const events=h.calls.at(-1).args.p_events;
 assert.equal(events[0].phone,null);assert.equal(events[0].peer_key,"u:"+sha("business-scoped-ID"));
 assert.equal(events[1].phone,null);assert.equal(events[1].peer_key,null);
});
test("Meta direct challenge matches only its random verification token and validates the original HMAC",async()=>{
 const h=harness(),p=await h.paired("meta"),token=p.credentials.verifyToken;
 assert.equal(h.calls.at(-1).args.p_payload.verifyHash,sha(token));
 const get=verify=>h.handler(new Request(endpoint+"/whatsapp/"+id+"?hub.mode=subscribe&hub.challenge=1234&hub.verify_token="+verify));
 assert.equal((await get("c".repeat(64))).status,401);
 const challenge=await get(token);assert.equal(challenge.status,200);assert.equal(await challenge.text(),"1234");
 const raw=JSON.stringify(wa([payload("messages",[message()])]));
 assert.equal((await h.post("/whatsapp/"+id,raw,{"X-Webhook-Signature":hmac(p.secret,raw)})).status,401);
 assert.equal((await h.post("/whatsapp/"+id,raw,{"X-Hub-Signature-256":"sha256="+hmac(p.secret,raw)})).status,200);
});
