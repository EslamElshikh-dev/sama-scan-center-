import {outboxStore} from "./outbox-store.mjs";
import {isScheduled,scheduled,queueCopy,scheduledCron} from "./outbox.mjs";
import {regionalStore,getPreview,savePreview,dropPreview,navigation} from "./preview.mjs";
import {session,forget,cachedHead,firstPage} from "./session.mjs";
import {pushConfig,control,cron} from "./push.mjs";
import { createHash } from "node:crypto";
import { MailError,runMail } from "./provider.mjs";

const url="https://vddoeiggfcwllfxpirep.supabase.co/functions/v1/samascan-mail";
const key="sb_publishable_ZpjxAzWkEPl2jfJg17iRVg_XYdIs2pO";
const cookie="__Host-samasc_mail";
const headers={"cache-control":"private, no-store, max-age=0","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer"};
const policy="; Path=/; HttpOnly; Secure; SameSite=Strict";
const expire=cookie+"=; Max-Age=0"+policy;
const reply=(data,status=200,session=null)=>Response.json(data,{status,headers:{...headers,...(session?{"set-cookie":session}:{})}});
const fail=(code,status,clear=false)=>reply({ok:false,code},status,clear?expire:null);
const sessionScope=ticket=>createHash("sha256").update("mail-scope:"+ticket).digest("hex").slice(0,24);
const operations=new Set(["prepare","measure","pushStatus","pushEnable","pushTest","pushDisable","me","login","logout","change","list","read","flag","file","send","save"]);
const safeCodes=new Set(["rate_limit","password","duplicate","credentials"]);
const error=(code,isLogin=false)=>code==="credentials"?fail(code,401,!isLogin):code==="rate_limit"?fail(code,429):
  safeCodes.has(code)?fail(code,400):fail("service",503);
export async function authorize(config,input){
  const resp=await fetch(url,{method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000),
    headers:{"content-type":"application/json",apikey:key,"x-mail-gateway":config.gateway},
    body:JSON.stringify(input)});
  if(!resp.ok) throw new Error("gateway");
  return resp.json();
}
async function body(req){
  if(!req.body||Number(req.headers.get("content-length"))>4470000)throw new MailError("large");
  const chunks=[];let length=0;
  for await(const c of req.body){
    length+=c.length;if(length>4470000)throw new MailError("large");chunks.push(c);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{throw new MailError("invalid");}
}
export async function handle(req,configText,auth=authorize,execute=runMail,store=regionalStore(),makeQueue=outboxStore){
  const started=performance.now(),stats={};
  const timedAuth=async(...args)=>{
    const t=performance.now();
    try{return await auth(...args)}
    finally{stats.auth=(stats.auth||0)+Math.round(performance.now()-t)}
  };
  const response=await processRequest(req,configText,timedAuth,execute,stats,store,makeQueue);
  stats.total=Math.round(performance.now()-started);
  response.headers.set("Server-Timing",["auth","connect","total"].filter(k=>stats[k]!=null).map(k=>k+";dur="+stats[k]).join(", "));
  if(stats.action)report(stats,response.status);
  return response;
}
// Only fixed operation names, counters and timings. No identifiers, paths,
// request data, message metadata, endpoint values or provider errors.
function report(stats,status){
  if(process.env.VERCEL_ENV==="production"){
    const {action,auth,connect,reused,total,hit,source,prepared,age,paint,request,firstByte}=stats;
    console.info("Sama Mail timing",JSON.stringify({action,status,auth,connect,reused,total,hit,source,prepared,age,paint,request,firstByte,region:process.env.VERCEL_REGION}));
  }
}
function startInbox(profile,cookieHeader,state,load,stats,folders){
  const cached=cachedHead(state),encoder=new TextEncoder(),started=performance.now();

  stats.hit=!!cached;
  let cancelled=false;
  // The profile is available without waiting for IMAP. Preserve a successful
  // sign-in even when the mailbox provider is temporarily inaccessible.
  const stream=new ReadableStream({
    async start(controller){
      const line=data=>controller.enqueue(encoder.encode(JSON.stringify(data)+"\n"));
      line({ok:true,profile,cached,folders});
      let result;
      try{
        const page=await firstPage(state,load);
        result=state?.revoked||profile.expires<=Date.now()?{ok:false,code:"credentials"}:{ok:true,...page};
      }catch{result={ok:false,code:"provider"}}
      report({...stats,action:"initialList",total:Math.round(performance.now()-started)},result.ok?200:503);
      if(!cancelled){line(result);controller.close()}
    },
    cancel(){cancelled=true}
  });
  return new Response(stream,{headers:{...headers,"content-type":"application/x-ndjson; charset=utf-8",
    ...(cookieHeader?{"set-cookie":cookieHeader}:{})}});
}
async function processRequest(req,configText,auth,execute,stats,store,makeQueue){
  if(req.method!=="POST"||req.headers.get("origin")!==new URL(req.url).origin||
     req.headers.get("x-sama-mail")!=="1"||req.headers.get("content-type")?.split(";")[0]!=="application/json")return fail("blocked",403);
  let action="";
  try{
    const data=await body(req);
    action=data?.action;
    if(!operations.has(action)&&!isScheduled(action))return fail("invalid",400);
    stats.action=action;
    const ticket=(req.headers.get("cookie")||"").split(/;\s*/).find(v=>v.startsWith(cookie+"="))?.slice(cookie.length+1);
    const active=/^[0-9a-f]{64}$/.test(ticket||"");
    if(action==="logout"){
      if(active&&data.scope===sessionScope(ticket)){
        forget(data.scope);
        try{await auth(JSON.parse(configText),{op:"logout",ticket});}catch{/* lock locally even when offline */}
      }else if(active)return fail("different",409);
      return reply({ok:true},200,expire);
    }
    if(!active&&action!=="login")return fail("credentials",401);
    if(!configText)return fail("service",503);
    const config=JSON.parse(configText);
    if(!config?.gateway||!config?.accounts)return fail("service",503);
    const logging=action==="login";
    if(!logging&&(action!=="me"||data.scope!=null)&&data.scope!==sessionScope(ticket))return fail("different",409);
    if(logging&&(!/^[A-Za-z\d_.-]{3,40}$/.test(data.name)||typeof data.name!=="string"||typeof data.password!=="string"||!data.password||Buffer.byteLength(data.password)>72||data.password.includes("\0")))return fail("credentials",401);
    if(action==="change"&&(typeof data.password!=="string"||data.password.trim().length<12||Buffer.byteLength(data.password)>72||data.password.includes("\0")))return fail("password",400);
    const identity=await auth(config,logging?{op:"login",name:data.name,password:data.password}:action==="change"?{op:"change",ticket,password:data.password}:{op:"verify",ticket});
    if(!logging&&(!identity?.ok||identity.mustChange||action==="change"||!Object.hasOwn(config.accounts,identity.address)))forget(sessionScope(ticket));
    if(!identity?.ok)return error(identity?.code,logging);
    if(!logging&&action!=="change"&&(!Number.isSafeInteger(identity.expires)||identity.expires<=Date.now())){forget(sessionScope(ticket));return fail("credentials",401,true)}
    if(action==="change")return reply({ok:true},200,expire);
    if(!Object.hasOwn(config.accounts,identity.address)||typeof config.accounts[identity.address]!=="string")return fail("unbound",403,true);
    if(logging||action==="me"){
      const id=logging?identity.ticket:ticket;
      if(logging&&data.remember===true&&!identity.mustChange){
        const saved=await auth(config,{op:"notify",task:"remember",ticket:id});
        if(!saved?.ok||!Number.isSafeInteger(saved.expires))return fail("service",503);
        identity.expires=saved.expires;
      }
      if(!/^[a-f0-9]{64}$/.test(id)||!(identity.expires>Date.now()))return fail("service",503);
      const profile={address:identity.address,display:identity.display,mustChange:identity.mustChange,expires:identity.expires,scope:sessionScope(id),pushKey:identity.mustChange?null:pushConfig(process.env.SAMA_MAIL_PUSH)?.publicKey??null};
      if(logging&&active&&ticket!==id){
        forget(sessionScope(ticket));
        try{await auth(config,{op:"logout",ticket});}catch{/* previous session expires on the server */}
      }
      const cookieHeader=logging?cookie+"="+id+"; Max-Age="+Math.max(1,Math.min(1209600,Math.floor((identity.expires-Date.now())/1000)))+policy:null;
      if(!identity.mustChange&&data.inbox===true){
        const state=session(profile.scope,identity.address,identity.expires,config.accounts[identity.address]);
        const person={address:identity.address,display:identity.display,secret:config.accounts[identity.address]};
        // Check the server-verified binding first. A cold worker can now
        // respond without opening IMAP or keeping a streaming response open.
        let folders;
        if(data.quick===true){
          const memory=cachedHead(state);
          const [regional,boxes]=await Promise.all([getPreview(config,identity.address,store),navigation(config,identity.address,store)]);
          folders=boxes;
          const cached=memory&&(!regional||memory.age<regional.age)?memory:regional;
          if(state?.revoked||profile.expires<=Date.now())return fail("credentials",401);
          stats.source=cached&&cached===memory?"session":cached?.live?"watch":cached?"regional":"live";
          if(cached){
            stats.hit=true;
            return reply({ok:true,profile,cached,folders,quick:true},200,cookieHeader);
          }
        }
        return startInbox(profile,cookieHeader,state,async()=>{
          const page=await execute(person,{action:"list",folder:"inbox"},null,state,stats);
          if(!state?.revoked)await savePreview(config,identity.address,page,store);
          return page;
        },stats,folders);
      }
      return reply({ok:true,profile},200,cookieHeader);
    }
    if(identity.mustChange)return fail("change",403);
    if(["username","name","address","account","from","secret","ticket","password"].some(k=>Object.hasOwn(data,k)))return fail("invalid",400);
    const person={address:identity.address,display:identity.display,secret:config.accounts[identity.address]};
    const queue=()=>makeQueue(config,identity,async key=>{
      const check=await auth(config,{op:"dispatch",ticket,key});
      if(!check?.ok||check.address!==identity.address)return {ok:false,code:check?.code==="rate_limit"?"rate_limit":"schedule_changed"};
      return {ok:true};
    });
    if(isScheduled(action)){
      const result=await scheduled(config,person,data,queue());
      if(identity.expires<=Date.now())return fail("credentials",401);
      return reply({ok:true,...result});
    }
    if(action==="measure"){
      if(!["read","folder","sync","receipt"].includes(data.kind)||!Number.isSafeInteger(data.ms)||data.ms<0||data.ms>120000)return fail("invalid",400);
      stats.source=data.kind;
      stats.paint=data.ms;
      stats.hit=data.hit===true;
      return reply({ok:true});
    }
    if(action.startsWith("push")){
      const r=await control({action,body:data,person,scope:sessionScope(ticket),conf:pushConfig(process.env.SAMA_MAIL_PUSH),
        invoke:(task,payload)=>auth(config,{op:"notify",task,ticket,payload})});
      if(!r?.ok)return error(r?.code);
      return reply({ok:true,...(action==="pushStatus"?{enabled:r.enabled===true}:{})});
    }
    const state=session(sessionScope(ticket),identity.address,identity.expires,config.accounts[identity.address]);
    const head=action==="list"&&data.folder==="inbox"&&!data.before&&!data.query&&!data.filter;
    if(head&&data.timing){
      for(const k of ["paint","request","firstByte"]){
        const n=data.timing[k];
        if(Number.isSafeInteger(n)&&n>=0&&n<120000)stats[k]=n;
      }
    }
    if(head&&data.sync===true){
      const fresh=await getPreview(config,identity.address,store);
      if(state?.revoked||identity.expires<=Date.now())return fail("credentials",401);
      if(fresh?.live&&fresh.age<12000&&(!data.after||fresh.items.length&&fresh.items[0].id!==data.after)){
        stats.source="watch";stats.hit=true;stats.age=fresh.age;
        return reply({ok:true,...fresh});
      }
    }
    const changesInbox=state&&data.folder==="inbox"&&(action==="read"&&data.peek!==true||action==="flag");
    if(changesInbox)state.head=null;
    const run=()=>execute(person,data,async()=>{
      if(typeof data.key!=="string"||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(data.key))throw new MailError("invalid");
      const check=await auth(config,{op:"dispatch",ticket,key:data.key});
      if(!check.ok||check.address!==person.address)throw new MailError(safeCodes.has(check.code)?check.code:"credentials");
    },state,stats);
    const result=await (head?firstPage(state,run):run());
    if(action==="prepare")stats.prepared=result.messages?.length;
    if(changesInbox)state.head=null;
    if(action==="flag"||action==="read"&&result.changed)await dropPreview(config,identity.address,store,data.folder);
    if(action==="save"||action==="send"){
      await dropPreview(config,identity.address,store,"drafts");
      if(action==="send"){
        await dropPreview(config,identity.address,store,"sent");
        await queueCopy(config,person,data,result,(task,payload)=>queue()(task,payload));
        stats.source=result.saved?"filed":result.retrying?"copyPending":"copyFailed";
      }
    }
    if(action==="list"&&!data.before&&!data.query&&!data.filter&&!state?.revoked){
      await savePreview(config,identity.address,result,store,Date.now(),data.folder,head);
    }
    if(state?.revoked||identity.expires<=Date.now())return fail("credentials",401);
    return reply({ok:true,...result});
  }catch(e){
    if(e instanceof MailError)return safeCodes.has(e.message)?error(e.message):fail(e.message,400);
    return fail(["me","login","change"].includes(action)?"service":"provider",503);
  }
}

export function checkMail(request){return cron(request,process.env,authorize)}

export function checkOutbox(request){return scheduledCron(request,process.env,outboxStore)}
