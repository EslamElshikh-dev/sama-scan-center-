// Signed inbound metadata only. Never sends WhatsApp messages, records audio,
// logs webhook bodies or manufactures CRM inquiries / advertising conversions.
const responseHeaders = { "Content-Type": "application/json", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: responseHeaders });
const statuses = { credentials:401, forbidden:403, invalid:400, conflict:409, not_found:404, unavailable:503 };
const fail = code => reply({ok:false,code}, statuses[code] || 503);
const result = value => value?.ok === true ? reply(value) : fail(Object.hasOwn(statuses,value?.code) ? value.code : "unavailable");
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,"0")).join("");
const unhex = text => Uint8Array.from(text.match(/../g), x => Number.parseInt(x,16));
const utf8 = new TextEncoder();
const decoder = new TextDecoder("utf-8", {fatal:true});
const hash = async text => hex(await crypto.subtle.digest("SHA-256",utf8.encode(text)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const tokenPattern = /^[a-f0-9]{64}$/;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const phoneIdPattern = /^[0-9]{5,32}$/;
const obj = value => value !== null && typeof value === "object" && !Array.isArray(value);
const allowedActions = new Set(["report","pair_calls","pair_whatsapp","revoke"]);
const callTypes = new Map([[1,"answered"],[2,"outgoing"],[3,"missed"],[5,"rejected"],[6,"blocked"],[7,"answered_elsewhere"]]);

class Invalid extends Error {}
function requireOK(condition) { if(!condition) throw new Invalid(); }
function numberValue(value) {
  requireOK(typeof value === "number" || typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value));
  const n=Number(value); requireOK(Number.isFinite(n)); return n;
}
function integer(value) { const n=numberValue(value); requireOK(Number.isSafeInteger(n)); return n; }
function iso(ms) { const date=new Date(ms); requireOK(Number.isFinite(date.getTime())); return date.toISOString(); }
async function rawBody(request,max) {
  requireOK(!(Number(request.headers.get("content-length"))>max));
  requireOK(request.body);
  const reader=request.body.getReader(); const chunks=[]; let count=0;
  try {
    while(true){
      const {done,value}=await reader.read(); if(done) break;
      count+=value.byteLength;
      if(count>max){await reader.cancel();throw new Invalid();}
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const raw=new Uint8Array(count); let offset=0;
  for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength;}
  return raw;
}
function parse(raw) { try {return JSON.parse(decoder.decode(raw));} catch {throw new Invalid();} }

export function normalizePhone(input, international=false) {
  if(typeof input!=="string" || input.length>64) return null;
  let text=input.trim().replace(/[\s().-]/g,"").replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
  if(/^00\d+$/.test(text)) text="+"+text.slice(2);
  else if(/^\d+$/.test(text)) {
    if(!international && /^0[15]\d{8}$/.test(text)) text="+966"+text.slice(1);
    else if(!international && /^[15]\d{8}$/.test(text)) text="+966"+text;
    else if(international || /^966[15]\d{8}$/.test(text)) text="+"+text;
    else return null; // short/local/withheld or ambiguous country.
  }
  return /^\+[1-9][0-9]{7,14}$/.test(text)?text:null;
}
export function parseCalls(body,now=Date.now()) {
  requireOK(obj(body)&&Array.isArray(body.rows)&&body.rows.length<=500);
  const from=numberValue(body.from)*1000, to=numberValue(body.to)*1000;
  requireOK(from<=to && to<=now+300000 && from>=now-8*86400000 && to-from<=7*86400000+300000);
  const events=new Map();
  for(const row of body.rows) {
    requireOK(obj(row));
    const id=integer(row._id), date=integer(row.date), duration=integer(row.duration), type=integer(row.type);
    requireOK(id>=0 && date>=Math.floor(from) && date<=Math.floor(to) && duration>=0 && duration<=604800 && callTypes.has(type));
    requireOK(row.subscription_id==null || typeof row.subscription_id==="string" && row.subscription_id.length<=128);
    const phone=normalizePhone(row.number);
    const external_id=String(id)+":"+String(date);
    const event={external_id,occurred_at:iso(date),status:callTypes.get(type),phone,peer_key:phone?"p:"+phone:null,
      duration_seconds:duration,account_id:row.subscription_id??null};
    if(events.has(external_id)) requireOK(JSON.stringify(events.get(external_id))===JSON.stringify(event));
    else events.set(external_id,event);
  }
  // 500 rows means the log may have reached its query limit: never call it complete.
  return {p_from:iso(Math.floor(from)),p_to:iso(Math.floor(to)),p_complete:body.rows.length<500,p_events:[...events.values()]};
}

export async function parseWhatsApp(body,phoneID) {
  requireOK(obj(body)&&body.object==="whatsapp_business_account"&&Array.isArray(body.entry));
  let observed=false; const events=new Map();
  for(const entry of body.entry) {
    requireOK(obj(entry)&&Array.isArray(entry.changes));
    for(const change of entry.changes) {
      requireOK(obj(change));
      if(change.field!=="messages"&&change.field!=="smb_message_echoes") continue;
      const value=change.value; requireOK(obj(value)&&obj(value.metadata));
      // Ignore requests for all other phone numbers, rather than mixing accounts.
      if(value.metadata.phone_number_id!==phoneID) return {wrongPhone:true};
      observed=true;
      const incoming=change.field==="messages";
      const list=incoming?value.messages:value.message_echoes;
      if(list==null) continue; // delivery/read status callbacks are not messages.
      requireOK(Array.isArray(list));
      for(const message of list) {
        requireOK(obj(message));
        if(["system","protocol","request_welcome"].includes(message.type)) continue;
        requireOK(typeof message.id==="string"&&message.id.length>0&&message.id.length<=350);
        const stamp=integer(message.timestamp);
        requireOK(stamp>0 && stamp*1000<=Date.now()+300000);
        const phone=normalizePhone(incoming?message.from:message.to,true);
        const alternate=incoming?(message.from_user_id??message.from_id):(message.to_user_id??message.to_id);
        const peer=typeof alternate==="string"&&alternate.length>0&&alternate.length<=256?"u:"+await hash(alternate):phone?"p:"+phone:null;
        const event={external_id:message.id,occurred_at:iso(stamp*1000),status:incoming?"inbound":"outbound",
          phone,peer_key:peer,duration_seconds:null};
        if(events.has(message.id)) requireOK(JSON.stringify(events.get(message.id))===JSON.stringify(event));
        else events.set(message.id,event);
        requireOK(events.size<=500);
      }
    }
  }
  return {observed,events:[...events.values()]};
}
async function sealKey(secret) {
  const bytes=await crypto.subtle.digest("SHA-256",utf8.encode("samascan-live-comms-seal-v1:"+secret));
  return crypto.subtle.importKey("raw",bytes,{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function seal(key,text) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,utf8.encode(text));
  return hex(iv)+hex(cipher);
}
async function unseal(key,text) {
  requireOK(typeof text==="string" && /^[a-f0-9]+$/.test(text) && text.length>=80 && text.length<=1200 && text.length%2===0);
  const raw=unhex(text);
  return decoder.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:raw.slice(0,12)},key,raw.slice(12)));
}
async function verifySignature(secret,raw,signature) {
  if(!tokenPattern.test(signature||"")) return false;
  const key=await crypto.subtle.importKey("raw",utf8.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  return crypto.subtle.verify("HMAC",key,unhex(signature),raw);
}

export function createHandler(env,fetcher=fetch) {
 return async request => {
  try {
    const url=new URL(request.url);
    // Supabase forwards the function slug (and may include /functions/v1).
    const route=url.pathname.match(/(?:^|\/)samascan-live-comms\/(admin|calls\/[a-f0-9-]+|whatsapp\/[a-f0-9-]+)\/?$/);
    if(!route) return fail("not_found");
    const [channel,id]=route[1].split("/");
    if(channel!=="admin" && !uuidPattern.test(id)) return fail("not_found");
    const secretKeys=JSON.parse(env.get("SUPABASE_SECRET_KEYS")||"{}");
    const serverSecret=secretKeys.default||env.get("SUPABASE_SERVICE_ROLE_KEY");
    const origin=env.get("SUPABASE_URL");
    if(!serverSecret||!origin) return fail("unavailable");
    async function rpc(name,args) {
      const headers={"Content-Type":"application/json",apikey:serverSecret};
      if(!secretKeys.default) headers.Authorization="Bearer "+serverSecret;
      const upstream=await fetcher(origin+"/rest/v1/rpc/"+name,{method:"POST",headers,body:JSON.stringify(args),signal:AbortSignal.timeout(12000)});
      if(!upstream.ok) return {ok:false,code:"unavailable"};
      return upstream.json();
    }
    if(channel==="admin") {
      if(request.method!=="POST") return reply({ok:false,code:"method_not_allowed"},405);
      const publicKeys=Object.values(JSON.parse(env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}"));
      const anon=env.get("SUPABASE_ANON_KEY"); if(anon) publicKeys.push(anon);
      if(!publicKeys.includes(request.headers.get("apikey"))) return fail("credentials");
      const input=parse(await rawBody(request,8192));
      requireOK(obj(input)&&allowedActions.has(input.action)&&obj(input.payload));
      if(typeof input.token!=="string"||!tokenPattern.test(input.token)) return fail("credentials");
      const payload=input.payload; let args=payload, credentials=null;
      if(input.action==="pair_calls") {
        requireOK(payload.confirmed===true&&["dedicated","sim"].includes(payload.scope));
        if(payload.scope==="sim") requireOK(typeof payload.simAccountId==="string"&&payload.simAccountId.length>0&&payload.simAccountId.length<=128);
        const token=random();
        args={confirmed:true,scope:payload.scope,simAccountId:payload.scope==="sim"?payload.simAccountId:null,hash:await hash(token)};
        credentials={token};
      } else if(input.action==="pair_whatsapp"){
        requireOK(payload.confirmed===true&&["kapso","meta"].includes(payload.provider)&&typeof payload.phoneNumberId==="string"&&phoneIdPattern.test(payload.phoneNumberId));
        // External providers may receive healthcare message bodies before we strip
        // them. Kapso's current free terms default to model improvement, so it
        // is disabled unless a separate provider/privacy review explicitly enables it.
        if(payload.provider==="kapso"&&env.get("SAMASCAN_APPROVED_KAPSO")!=="true")return fail("forbidden");
        if(payload.provider==="meta") requireOK(typeof payload.appSecret==="string"&&/^[a-fA-F0-9]{32,128}$/.test(payload.appSecret));
        const signingSecret=payload.provider==="kapso"?random():payload.appSecret;
        const verifyToken=payload.provider==="meta"?random():null;
        args={confirmed:true,provider:payload.provider,phoneNumberId:payload.phoneNumberId,
          sealed:await seal(await sealKey(serverSecret),signingSecret),verifyHash:verifyToken?await hash(verifyToken):null};
        credentials=payload.provider==="kapso"?{signingSecret}:{verifyToken};
      }
      const value=await rpc("samascan_live_comms_admin",{p_action:input.action,p_session:input.token,p_payload:args});
      if(value?.ok===true&&credentials) return reply({...value,credentials});
      return result(value);
    }
    if(channel==="calls"){
      if(request.method!=="POST") return reply({ok:false,code:"method_not_allowed"},405);
      const auth=request.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/);
      if(!auth) return fail("credentials");
      const body=parse(await rawBody(request,192000));
      const args=parseCalls(body);
      return result(await rpc("samascan_live_comms_ingest",{p_id:id,p_hash:await hash(auth[1]),p_phone_number_id:null,...args}));
    }
    if(request.method!=="GET"&&request.method!=="POST") return reply({ok:false,code:"method_not_allowed"},405);
    // For POST, the signature is checked against the ORIGINAL bytes before parsing.
    const meta=request.headers.get("x-hub-signature-256");
    const kapso=request.headers.get("x-webhook-signature");
    if(request.method==="POST"&&!tokenPattern.test(kapso||"")&&!/^sha256=[a-f0-9]{64}$/.test(meta||"")) return fail("credentials");
    const config=await rpc("samascan_live_comms_webhook_config",{p_id:id});
    if(config?.ok!==true) return result(config);
    if(request.method==="GET"){
      const token=url.searchParams.get("hub.verify_token"), challenge=url.searchParams.get("hub.challenge");
      if(config.provider!=="meta"||url.searchParams.get("hub.mode")!=="subscribe"||!tokenPattern.test(token||"")||
        await hash(token)!==config.verifyHash||!/^\d{1,128}$/.test(challenge||""))return fail("credentials");
      return new Response(challenge,{headers:{...responseHeaders,"Content-Type":"text/plain"}});
    }
    const signature=config.provider==="kapso"?kapso:meta?.match(/^sha256=([a-f0-9]{64})$/)?.[1];
    const raw=await rawBody(request,512000);
    const secret=await unseal(await sealKey(serverSecret),config.sealed);
    if(!await verifySignature(secret,raw,signature)) return fail("credentials");
    const observed=await parseWhatsApp(parse(raw),config.phoneNumberId);
    if(observed.wrongPhone) return fail("forbidden");
    if(!observed.observed) return reply({ok:true,ignored:true});
    return result(await rpc("samascan_live_comms_ingest",{p_id:id,p_hash:null,p_phone_number_id:config.phoneNumberId,
      p_from:null,p_to:null,p_complete:null,p_events:observed.events}));
  } catch(error) { return fail(error instanceof Invalid?"invalid":"unavailable"); }
 };
}
const runtime=globalThis.Deno;
if(runtime) runtime.serve(createHandler(runtime.env));
