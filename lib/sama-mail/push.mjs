import * as webpush from "web-push";
import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual,ECDH} from "node:crypto";
import {primeNavigation} from "./preview.mjs";
import {monitor} from "./watch.mjs";
import {connect,MailError,previewFolders} from "./provider.mjs";

const digest=s=>createHash("sha256").update(s).digest("hex");
const fail=reason=>{throw new MailError(reason)};
const valid64=(value,n)=>typeof value==="string"&&/^[A-Za-z0-9_-]+$/.test(value)&&
  Buffer.from(value,"base64url").length===n&&Buffer.from(value,"base64url").toString("base64url")===value;
export function pushConfig(src) {
  try{
    const conf=JSON.parse(src);
    if(valid64(conf.publicKey,65)&&valid64(conf.privateKey,32)&&valid64(conf.deviceKey,32))return conf;
  }catch{/* Disable notifications without affecting mail. */}
  return null;
}
function allowedEndpoint(s){
  if(typeof s!=="string"||s.length>2500||!/^https:\/\/[a-zA-Z0-9.-]+\/[^\s\\#]+$/.test(s))return false;
  try{
    const url=new URL(s),host=url.hostname;
    if(url.href!==s||url.port||url.username||url.password||url.hash)return false;
    if(host==="fcm.googleapis.com")return /^\/(fcm\/send|wp)\/[a-zA-Z0-9_:-]+$/.test(url.pathname);
    return host==="updates.push.services.mozilla.com"||host==="push.services.mozilla.com"||
      host==="web.push.apple.com"||host.endsWith(".web.push.apple.com")||
      host.endsWith(".notify.windows.com")||host.endsWith(".notify.windows.net");
  }catch{return false}
}
export function registration(input){
  const endpoint=input?.endpoint,auth=input?.keys?.auth,p256dh=input?.keys?.p256dh;
  if(!allowedEndpoint(endpoint)||!valid64(auth,16)||!valid64(p256dh,65))fail("push_invalid");
  try{ECDH.convertKey(Buffer.from(p256dh,"base64url"),"prime256v1")}catch{fail("push_invalid")}
  return {endpoint,keys:{auth,p256dh}};
}
// Encrypt device capabilities before they leave the application server.
export function seal(conf,sub,scope,address){
  const endpointId=digest(sub.endpoint);
  const nonce=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",Buffer.from(conf.deviceKey,"base64url"),nonce);
  cipher.setAAD(Buffer.from(endpointId+"|"+address));
  const data=Buffer.concat([cipher.update(JSON.stringify({sub,scope})),cipher.final()]);
  return {endpointId,envelope:Buffer.concat([nonce,cipher.getAuthTag(),data]).toString("base64url")};
}
export function unseal(conf,{endpointId,envelope,address}){
  const bytes=Buffer.from(envelope,"base64url");
  const decipher=createDecipheriv("aes-256-gcm",Buffer.from(conf.deviceKey,"base64url"),bytes.subarray(0,12));
  decipher.setAuthTag(bytes.subarray(12,28));
  decipher.setAAD(Buffer.from(endpointId+"|"+address));
  const msg=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString());
  const sub=registration(msg.sub);
  if(digest(sub.endpoint)!==endpointId||!/^[a-f0-9]{24}$/.test(msg.scope))fail("push_invalid");
  return {sub,scope:msg.scope};
}
export function notificationOptions(conf,kind){
  return {TTL:kind==="test"?45:120,urgency:"high",topic:"sama-"+kind,timeout:8000,
    vapidDetails:{subject:"https://www.samascanksa.com/mail",publicKey:conf.publicKey,privateKey:conf.privateKey}};
}
export async function deliver(conf,job,kind="new",meta={}){
  const {sub,scope}=unseal(conf,job);
  // Never put addresses, message IDs, medical data, subjects or content in a notification.
  const payload={kind,scope};
  if(kind==="new"){
    if(Number.isSafeInteger(meta.unread)&&meta.unread>0)payload.unread=meta.unread;
    if(meta.eventId)payload.eventId=meta.eventId;
  }
  await webpush.sendNotification(sub,JSON.stringify(payload),notificationOptions(conf,kind));
}
function position(s){
  const epoch=Number(s?.uidValidity),next=Number(s?.uidNext);
  if(!Number.isSafeInteger(epoch)||!Number.isSafeInteger(next)||epoch<1||next<1)fail("provider");
  return {epoch,next};
}
export function baseline(person){
  return connect(person,async c=>position(await c.status("INBOX",{uidValidity:true,uidNext:true})));
}
export function scan(person,jobs){
  return connect(person,c=>scanOn(c,jobs));
}
async function scanOn(c,jobs){
    const snapshot=await c.status("INBOX",{uidValidity:true,uidNext:true,unseen:true});
    const current={...position(snapshot),unread:snapshot.unseen};
    const low=Math.min(current.next,...jobs.filter(j=>j.epoch===current.epoch).map(j=>j.next));
    if(low>=current.next)return {...current,last:0};
    const lock=await c.getMailboxLock("INBOX",{readOnly:true});
    try{
      if(Number(c.mailbox.uidValidity)!==current.epoch)fail("provider");
      const found=await c.search({uid:low+":"+(current.next-1),seen:false,deleted:false},{uid:true});
      if(!Array.isArray(found))fail("provider");
      return {...current,last:found.reduce((n,u)=>u>=low&&u<current.next?Math.max(n,u):n,0)};
    }finally{lock.release()}
}
export async function control({action,body,person,scope,conf,invoke,getPosition=baseline,send=deliver}){
  if(action==="pushDisable")return invoke("disable",{});
  if(!conf)fail("unavailable");
  if(action==="pushEnable"){
    const sub=registration(body.subscription);
    const packet=seal(conf,sub,scope,person.address);
    return invoke("register",{...packet,...await getPosition(person)});
  }
  if(!allowedEndpoint(body.endpoint))fail("push_invalid");
  const endpointId=digest(body.endpoint);
  if(action==="pushStatus")return invoke("status",{endpointId});
  if(action!=="pushTest")fail("invalid");
  const r=await invoke("test",{endpointId});
  if(!r.ok)fail(r.code==="wait"?"test_wait":"push_invalid");
  try{await send(conf,{endpointId,envelope:r.envelope,address:person.address},"test")}
  catch(e){
    if([404,410].includes(e.statusCode)){await invoke("disable",{});fail("subscription_expired")}
    fail("push_failed");
  }
  return {ok:true};
}

export async function dispatch(config,conf,invoke,read=scan,send=deliver,poll={}){
  const result=await invoke("poll",poll);
  if(!result?.ok||!Array.isArray(result.jobs))throw Error("poll");
  const totals={checked:0,delivered:0,expired:0,failed:0};
  const groups=new Map();
  for(const job of result.jobs){
    if(!groups.has(job.address))groups.set(job.address,[]);
    groups.get(job.address).push(job);
  }
  await Promise.all([...groups.entries()].map(async ([address,jobs])=>{
    let state=null;
    try{
      if(!Object.hasOwn(config.accounts,address)||!config.accounts[address])throw Error("unbound");
      state=await read({address,secret:config.accounts[address]},jobs);
      totals.checked++;
    }catch{/* Never expose a provider error to the log or client. */}
    await Promise.all(jobs.map(async job=>{
      const chk={lease:job.lease,endpointId:job.endpointId};
      let outcome=state?"ok":"retry";
      try{
        if(state&&job.epoch===state.epoch&&state.last>=job.next&&state.last<state.next){
          if(!(await invoke("confirm",chk))?.ok)return;
          // Retries for the same recipient and batch carry the same opaque identifier.
          const eventId=digest([job.endpointId,state.epoch,state.last].join("|")).slice(0,24);
          await send(conf,job,"new",{eventId,unread:state.unread});
          totals.delivered++;
        }
      }catch(e){
        if([404,410].includes(e.statusCode)){outcome="expired";totals.expired++}
        else outcome="retry";
      }
      if(outcome==="retry")totals.failed++;
      try{await invoke("complete",{...chk,outcome,epoch:state?.epoch,next:state?.next})}
      catch{totals.failed++}
    }));
  }));
  return totals;
}
// The full, fresh page already contains all flags in small inboxes. With
// pagination or a changed epoch the normal UID search remains authoritative.
export async function arrivalState(c,page,jobs){
  const epoch=Number(c.mailbox.uidValidity);
  const rows=page.items;
  if(!page.before&&rows.length===c.mailbox.exists&&rows.length&&
     rows.every(row=>row.id.startsWith(String(epoch)+"-"))&&jobs.every(j=>j.epoch===epoch)){
    const next=Number(rows[0].id.split("-")[1])+1;
    const last=Number(rows.find(r=>r.unread)?.id.split("-")[1]||0);
    if(Number.isSafeInteger(next)&&next>1&&Number.isSafeInteger(last)&&last<next)return {epoch,next,last,unread:page.unread};
  }
  return scanOn(c,jobs);
}
export async function cron(request,env,auth,runner=dispatch){
  const respond=(status,body)=>Response.json(body,{status,headers:{"cache-control":"private, no-store","x-robots-tag":"noindex"}});
  const expected=Buffer.from("Bearer "+env.CRON_SECRET),given=Buffer.from(request.headers.get("authorization")||"");
  if(request.method!=="GET"||!env.CRON_SECRET||env.CRON_SECRET.length<24||expected.length!==given.length||!timingSafeEqual(expected,given))return respond(401,{ok:false});
  try{
    const conf=pushConfig(env.SAMA_MAIL_PUSH),config=JSON.parse(env.SAMA_MAIL_CONFIG);
    if(!conf||!config.gateway||!config.accounts)throw Error("configuration");
    const invoke=(task,payload)=>auth(config,{op:"notify",task,payload});
    const production=env.VERCEL_ENV==="production"&&runner===dispatch;
    const until=Date.now()+68000;
    const onArrival=async(person,c,page)=>{
      const started=performance.now();
      const [epoch,uid]=page.items[0].id.split("-").map(Number);
      let checkedArrival=false;
      const totals=await dispatch(config,conf,invoke,(target,jobs)=>{
        if(target.address!==person.address)return scan(target,jobs);
        checkedArrival=true;
        return arrivalState(c,page,jobs);
      },deliver,{arrival:person.address,epoch,uid});
      if(totals.checked||totals.failed)console.info("Sama Mail arrival",JSON.stringify({...totals,ms:Math.round(performance.now()-started)}));
      return checkedArrival&&!totals.failed;
    };
    // Start EXAMINE alongside the fallback poll to overlap the previous
    // scheduled listener even when the provider is slow to connect.
    const watching=production?monitor(config,until,onArrival).then(counts=>console.info("Sama Mail watch",JSON.stringify(counts))).catch(()=>console.warn("Sama Mail watch unavailable")):null;
    const results=await runner(config,conf,invoke);
    if(production)console.info("Sama Mail poll",JSON.stringify({region:env.VERCEL_REGION,checked:results.checked,delivered:results.delivered,expired:results.expired,failed:results.failed}));
    if(results.failed)console.warn("Sama Mail delayed notification checks",results.failed);
    if(production){
      await Promise.allSettled([
        watching,
        primeNavigation(config,previewFolders).then(counts=>console.info("Sama Mail folders",JSON.stringify(counts)))
      ]);
    }
    return respond(200,{ok:true,...results});
  }catch{return respond(503,{ok:false})}
}
