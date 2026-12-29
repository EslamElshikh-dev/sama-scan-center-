import {pushConfig,control,cron} from "./push.mjs";
import { createHash } from "node:crypto";
import { MailError,runMail,closeSession } from "./provider.mjs";

const url="https://vddoeiggfcwllfxpirep.supabase.co/functions/v1/samascan-mail";
const key="sb_publishable_ZpjxAzWkEPl2jfJg17iRVg_XYdIs2pO";
const cookie="__Host-samasc_mail";
const headers={"cache-control":"private, no-store, max-age=0","x-content-type-options":"nosniff","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer"};
const policy="; Path=/; HttpOnly; Secure; SameSite=Strict";
const expire=cookie+"=; Max-Age=0"+policy;
const reply=(data,status=200,session=null)=>Response.json(data,{status,headers:{...headers,...(session?{"set-cookie":session}:{})}});
const fail=(code,status,clear=false)=>reply({ok:false,code},status,clear?expire:null);
const sessionScope=ticket=>createHash("sha256").update("mail-scope:"+ticket).digest("hex").slice(0,24);
const operations=new Set(["pushStatus","pushEnable","pushTest","pushDisable","me","login","logout","change","list","read","flag","file","send","save"]);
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
// Deliver the profile as soon as it is verified. The first page follows on the
// same request so opening mail doesn't pay for another round trip and RPC.
function inboxStream(profile,session,person,execute){
  const encoder=new TextEncoder();
  const line=data=>encoder.encode(JSON.stringify(data)+"\n");
  const stream=new ReadableStream({
    async start(controller){
      controller.enqueue(line({ok:true,profile}));
      let next;
      try{
        const page=await execute(person,{action:"list",folder:"inbox",query:"",filter:"",before:null});
        next=Date.now()<profile.expires?{ok:true,...page}:{ok:false,code:"credentials"};
      }catch{next={ok:false,code:"provider"}}
      if(controller.desiredSize!==null){
        controller.enqueue(line(next));
        controller.close();
      }
    }
  });
  return new Response(stream,{headers:{...headers,"content-type":"application/x-ndjson; charset=utf-8",
    ...(session?{"set-cookie":session}:{})}});
}
export async function handle(req,configText,auth=authorize,execute=runMail){
  if(req.method!=="POST"||req.headers.get("origin")!==new URL(req.url).origin||
     req.headers.get("x-sama-mail")!=="1"||req.headers.get("content-type")?.split(";")[0]!=="application/json")return fail("blocked",403);
  let action="";
  try{
    const data=await body(req);
    action=data?.action;
    if(!operations.has(action))return fail("invalid",400);
    const ticket=(req.headers.get("cookie")||"").split(/;\s*/).find(v=>v.startsWith(cookie+"="))?.slice(cookie.length+1);
    const active=/^[0-9a-f]{64}$/.test(ticket||"");
    if(action==="logout"){
      if(active&&data.scope===sessionScope(ticket)){
        closeSession(data.scope);
        try{await auth(JSON.parse(configText),{op:"logout",ticket});}catch{/* lock locally even when offline */}
      }else if(active)return fail("different",409);
      return reply({ok:true},200,expire);
    }
    if(!active&&action!=="login")return fail("credentials",401);
    if(!configText)return fail("service",503);
    const config=JSON.parse(configText);
    if(!config?.gateway||!config?.accounts)return fail("service",503);
    const logging=action==="login";
    if(!logging&&action!=="me"&&data.scope!==sessionScope(ticket))return fail("different",409);
    if(logging&&(!/^[A-Za-z\d_.-]{3,40}$/.test(data.name)||typeof data.name!=="string"||typeof data.password!=="string"||!data.password||Buffer.byteLength(data.password)>72||data.password.includes("\0")))return fail("credentials",401);
    if(action==="change"&&(typeof data.password!=="string"||data.password.trim().length<12||Buffer.byteLength(data.password)>72||data.password.includes("\0")))return fail("password",400);
    const identity=await auth(config,logging?{op:"login",name:data.name,password:data.password}:action==="change"?{op:"change",ticket,password:data.password}:{op:"verify",ticket});
    if(!identity?.ok){
      if(!logging&&identity?.code==="credentials")closeSession(sessionScope(ticket));
      return error(identity?.code,logging);
    }
    if(action==="change"){closeSession(sessionScope(ticket));return reply({ok:true},200,expire)}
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
      if(logging&&active&&ticket!==id)try{closeSession(sessionScope(ticket));await auth(config,{op:"logout",ticket});}catch{/* previous session expires on the server */}
      const session=logging?cookie+"="+id+"; Max-Age="+Math.max(1,Math.min(1209600,Math.floor((identity.expires-Date.now())/1000)))+policy:null;
      if(!identity.mustChange&&data.preload==="inbox"&&(!data.scope||data.scope===profile.scope)&&req.headers.get("accept")==="application/x-ndjson"){
        return inboxStream(profile,session,{address:identity.address,secret:config.accounts[identity.address],
          display:identity.display,scope:profile.scope,expires:identity.expires},execute);
      }
      return reply({ok:true,profile},200,session);
    }
    if(identity.mustChange)return fail("change",403);
    if(["username","name","address","account","from","secret","ticket","password"].some(k=>Object.hasOwn(data,k)))return fail("invalid",400);
    const person={address:identity.address,display:identity.display,secret:config.accounts[identity.address],scope:sessionScope(ticket),expires:identity.expires};
    if(action.startsWith("push")){
      const r=await control({action,body:data,person,scope:sessionScope(ticket),conf:pushConfig(process.env.SAMA_MAIL_PUSH),
        invoke:(task,payload)=>auth(config,{op:"notify",task,ticket,payload})});
      if(!r?.ok)return error(r?.code);
      return reply({ok:true,...(action==="pushStatus"?{enabled:r.enabled===true}:{})});
    }
    const result=await execute(person,data,async()=>{
      if(typeof data.key!=="string"||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(data.key))throw new MailError("invalid");
      const check=await auth(config,{op:"dispatch",ticket,key:data.key});
      if(!check.ok||check.address!==person.address)throw new MailError(safeCodes.has(check.code)?check.code:"credentials");
    });
    return reply({ok:true,...result});
  }catch(e){
    if(e instanceof MailError)return safeCodes.has(e.message)?error(e.message):fail(e.message,400);
    return fail(["me","login","change"].includes(action)?"service":"provider",503);
  }
}

export function checkMail(request){return cron(request,process.env,authorize)}
