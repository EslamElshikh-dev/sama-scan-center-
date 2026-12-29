// The shared store contains only short-lived, sealed inbox rows. Never use it
// to authenticate a session, and never put account identifiers in its keys.
import {createHmac,createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {getCache} from "@vercel/functions";

const ttl=360,refreshAfter=180000;
export function regionalStore(){
  if(process.env.VERCEL_ENV!=="production")return null;
  try{return getCache({namespace:"sama-inbox-v1"})}catch{return null}
}
function binding(config,address){
  if(!config.gateway||!Object.hasOwn(config.accounts,address)||!config.accounts[address])throw Error("unbound");
  const key=createHmac("sha256",config.gateway).update(JSON.stringify(["sama-mail-v1",address,config.accounts[address]])).digest();
  const slot=createHmac("sha256",key).update("slot").digest("hex");
  return {key,slot};
}
function compact(page,at){
  const items=page.items.slice(0,12).map(m=>({
    id:m.id,folder:"inbox",time:m.time,name:m.name,subject:m.subject,
    unread:!!m.unread,starred:!!m.starred,attachment:!!m.attachment
  }));
  return {items,unread:page.unread,before:page.items.length>12?Number(items.at(-1).id.split("-")[1]):page.before,at};
}
async function within(promise,ms){
  let timer;
  try{return await Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),ms)})])}
  finally{clearTimeout(timer)}
}
export async function savePreview(config,address,page,store=regionalStore(),at=Date.now()){
  if(!store)return false;
  try{
    const {key,slot}=binding(config,address);
    const nonce=randomBytes(12);
    const cipher=createCipheriv("aes-256-gcm",key,nonce);
    cipher.setAAD(Buffer.from(slot));
    const raw=Buffer.from(JSON.stringify(compact(page,at)));
    if(raw.length>48000)return false;
    const bytes=Buffer.concat([cipher.update(raw),cipher.final()]);
    const sealed=Buffer.concat([nonce,cipher.getAuthTag(),bytes]).toString("base64url");
    return !!await within(store.set(slot,sealed,{ttl,name:"mail-inbox"}).then(()=>true),500);
  }catch{return false}
}
export async function getPreview(config,address,store=regionalStore()){
  if(!store)return null;
  try{
    const {key,slot}=binding(config,address);
    const value=await within(store.get(slot),180);
    if(typeof value!=="string"||value.length>66000)return null;
    const bytes=Buffer.from(value,"base64url");
    const dec=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
    dec.setAAD(Buffer.from(slot));dec.setAuthTag(bytes.subarray(12,28));
    const {at,...page}=JSON.parse(Buffer.concat([dec.update(bytes.subarray(28)),dec.final()]).toString());
    const age=Date.now()-at;
    return Number.isSafeInteger(age)&&age>=0&&age<ttl*1000?{...page,age}:null;
  }catch{return null}
}
export async function dropPreview(config,address,store=regionalStore()){
  if(!store)return;
  try{await within(store.delete(binding(config,address).slot),180)}catch{/* bounded TTL */}
}

// Run only on the existing authenticated cron, after notification delivery.
// No user request can select the mailbox or trigger a background sweep.
export async function prime(config,read,store=regionalStore()){
  const counts={ready:0,updated:0,failed:0};
  if(!store)return counts;
  await Promise.all(Object.entries(config.accounts).map(async([address,secret])=>{
    try{
      const page=await getPreview(config,address,store);
      if(page&&page.age<refreshAfter){counts.ready++;return}
      const at=Date.now();
      const latest=await read({address,secret});
      if(await savePreview(config,address,latest,store,at)){counts.updated++;return}
    }catch{/* An unavailable mailbox cannot interrupt other checks. */}
    counts.failed++;
  }));
  return counts;
}
