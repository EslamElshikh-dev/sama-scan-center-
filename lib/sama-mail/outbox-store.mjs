import {get,put,del,list,BlobPreconditionFailedError} from "@vercel/blob";
import {createHmac,randomUUID} from "node:crypto";
import {setTimeout as pause} from "node:timers/promises";
import {sealBox} from "./seal.mjs";

const indexPath="mail/v1/queue.bin", prefix="mail/v1/payload/";
const day=86400000, limit=30;
const terminal=new Set(["cancelled","done","partial","unknown","failed","unfiled"]);
const changed={ok:false,code:"schedule_changed"}, ok={ok:true};
const indexKey=config=>sealBox(config,"index","mail/v1");
const keyOf=(config,address)=>createHmac("sha256",config.gateway)
 .update(JSON.stringify(["mailbox",address,config.accounts[address]])).digest("base64url");
const options=()=>({access:"private",abortSignal:AbortSignal.timeout(10000)});

// Private origin reads bypass the CDN. Overwrites require the exact revision
// read by this worker. An ambiguous write never grants permission to send.
const storage={
 async read(path){
   const r=await get(path,{...options(),useCache:false});
   if(!r)return null;
   if(r.statusCode!==200||!r.blob.etag)throw Error("read");
   return {etag:r.blob.etag,text:await new Response(r.stream).text()};
 },
 async write(path,text,etag){
   try{
     await put(path,text,{...options(),contentType:"application/octet-stream",addRandomSuffix:false,
       ...(etag?{allowOverwrite:true,ifMatch:etag}:{allowOverwrite:false})});
     return true;
   }catch(e){if(etag&&e instanceof BlobPreconditionFailedError)return false;throw e}
 },
 async remove(path){await del(path,{abortSignal:AbortSignal.timeout(8000)})},
 async *bodies(){
   let cursor;
   do{
     const page=await list({prefix,cursor,limit:500,abortSignal:AbortSignal.timeout(8000)});
     yield* page.blobs;
     cursor=page.hasMore?page.cursor:null;
   }while(cursor);
 }
};

// Only the release check can initialize an absent manifest. The runtime
// always fails closed if private storage is missing, unreadable or corrupt.
export async function initializeOutbox(config,store=storage){
 const key=indexKey(config);
 if(!await store.read(indexPath)){
   await store.write(indexPath,key.seal("index",{jobs:[],swept:Date.now()}));
 }
 const current=await store.read(indexPath);
 if(!Array.isArray(key.open("index",current.text).jobs))throw Error("manifest");
 // Prove read-after-write and conditional conflict handling with inert data.
 const probe="mail/v1/check/"+randomUUID()+".bin";
 try{
   await store.write(probe,randomUUID());
   const before=await store.read(probe),after=randomUUID();
   if(!before?.etag||!await store.write(probe,after,before.etag))throw Error("write");
   if(await store.write(probe,randomUUID(),before.etag))throw Error("stale");
   if((await store.read(probe))?.text!==after)throw Error("origin");
 }finally{await store.remove(probe)}
}

function transition(row,status,now){
 row.version++;row.updated=now;row.status=status;delete row.lease;
 if(["done","cancelled","partial"].includes(status))delete row.path;
 if(status==="done"||status==="cancelled")delete row.summary;
}

function take(index,config,now){
 const all=index.jobs;
 for(const job of all){
   if((job.status==="sending"||job.status==="filing")&&now-job.updated>300000){
     // A lost SMTP response is ambiguous. A lost IMAP response can safely
     // be reconciled by looking for the exact Message-ID on the next lease.
     transition(job,job.status==="sending"?"unknown":job.attempts>=6?"unfiled":"copy",now);
   }
 }
 index.jobs=all.filter(j=>!terminal.has(j.status)||now-j.updated<7*day);
 const job=index.jobs.filter(j=>["copy","pending"].includes(j.status)&&j.next<=now&&j.at<=now)
  .sort((a,b)=>a.next-b.next)[0];
 if(!job)return ok;
 const copy=job.status==="copy",address=job.address;
 if(!Object.hasOwn(config.accounts,address)||!config.accounts[address]||keyOf(config,address)!==job.binding||
    (!copy&&now-job.at>day)){
   transition(job,copy?"unfiled":"failed",now);
   return {ok:true,skipped:true};
 }
 if(!copy){
   // The initial dispatch key was reserved while the user's session was
   // live. Throttle due sends again in case many were set for one minute.
   if(index.jobs.filter(j=>j.address===address&&j.sentAt>now-900000).length>=20){
     job.next=now+60000;return {ok:true,skipped:true};
   }
   job.sentAt=now;
 }
 transition(job,copy?"filing":"sending",now);
 job.attempts++;job.lease=randomUUID();
 return {ok:true,job:{id:job.id,address,display:job.display,lease:job.lease,
  sentAt:job.sentAt,copy,partial:job.partial,path:job.path}};
}

function finish(job,p,now){
 if(!job||!job.lease||job.lease!==p.lease||!["sending","filing"].includes(job.status))return changed;
 let outcome=p.result;
 if(!["done","copy","failed","unknown"].includes(outcome)||
    (job.status==="filing"&&!["done","copy"].includes(outcome)))return changed;
 job.partial=job.partial||!!p.partial;
 if(outcome==="done"&&job.partial)outcome="partial";
 if(outcome==="copy"){
   if(job.attempts>=6)outcome="unfiled";
   job.next=now+Math.min(1800000,30000*2**job.attempts);
 }
 transition(job,outcome,now);
 return ok;
}

function update(index,config,identity,task,p,path,now){
 const found=index.jobs.find(j=>j.id===p.id);
 if(!identity){
   if(task==="claim")return take(index,config,now);
   if(task==="finish")return finish(found,p,now);
   return changed;
 }
 const {username,address,display}=identity;
 const own=j=>j.address===address&&j.username===username;
 if(task==="list"){
   const items=index.jobs.filter(j=>own(j)&&!["done","cancelled"].includes(j.status))
     .map(({id,at,status,version,summary,partial})=>({id,at,status,version,summary,partial}))
     .sort((a,b)=>a.at-b.at);
   return {ok:true,items};
 }
 if((task==="create"||task==="edit")&&(p.at<=now||p.at>now+366*day))return {ok:false,code:"schedule_time"};
 if(task==="create"||task==="copy"){
   if(found)return changed;
   if(task==="create"&&index.jobs.filter(j=>own(j)&&j.status==="pending").length>=limit)
     return {ok:false,code:"queue_full"};
   const at=task==="copy"?now:p.at;
   index.jobs.push({id:p.id,version:1,username,address,display,binding:keyOf(config,address),
     status:task==="copy"?"copy":"pending",partial:!!p.partial,at,next:at,
     attempts:0,updated:now,summary:p.summary,path});
   return ok;
 }
 if(!found||!own(found)||found.version!==p.version)return changed;
 if(task==="cancel"&&["pending","failed","unknown","partial","unfiled"].includes(found.status)){
   transition(found,"cancelled",now);
   return ok;
 }
 if(task==="retryCopy"&&found.status==="unfiled"){
   transition(found,"copy",now);
   found.attempts=0;found.next=now;found.binding=keyOf(config,address);
   return ok;
 }
 if(found.status!=="pending")return changed;
 if(task==="get")return {ok:true,path:found.path,at:found.at};
 if(task==="edit"){
   transition(found,"pending",now);
   Object.assign(found,{at:p.at,next:p.at,summary:p.summary,path,binding:keyOf(config,address),display});
   return ok;
 }
 return changed;
}

async function sweep(store,live,now){
 // Clean up interrupted uploads, only after a full day. Payloads use
 // single-use random paths, so no future commit can adopt an old object.
 for await(const item of store.bodies()){
   if(!live.has(item.pathname)&&item.uploadedAt.getTime()<now-day)await store.remove(item.pathname);
 }
}

export function outboxStore(config,identity,reserve,store=storage,clock=Date.now){
 const key=indexKey(config);
 return async(task,p={})=>{
   if(store===storage&&process.env.VERCEL_ENV!=="production")throw Error("environment");
   if(identity&&(!identity.username||identity.mustChange||!Object.hasOwn(config.accounts,identity.address)))
     return {ok:false,code:"credentials"};
   const path=["create","edit","copy"].includes(task)&&p.body?prefix+randomUUID()+".bin":undefined;
   let uploaded=false;
   for(let i=0;i<10;i++){
     const row=await store.read(indexPath);
     if(!row?.etag)throw Error("manifest");
     const index=key.open("index",row.text);
     const old=new Set(index.jobs.map(j=>j.path).filter(Boolean));
     const before=JSON.stringify(index),now=clock();
     const result=update(index,config,identity,task,p,path,now);
     if(!result.ok){
       if(uploaded)await store.remove(path).catch(()=>{});
       return result;
     }
     const cleanup=task==="claim"&&now-index.swept>=day;
     if(cleanup)index.swept=now;
     if(before!==JSON.stringify(index)){
       if(path&&!uploaded){
         if(task==="create"){
           const authorized=await reserve(p.id);
           if(!authorized?.ok)return authorized||changed;
         }
         if(!await store.write(path,p.body))throw Error("upload");
         uploaded=true;
       }
       if(!await store.write(indexPath,key.seal("index",index),row.etag)){
         await pause(10+i*12+Math.random()*30);continue;
       }
       const live=new Set(index.jobs.map(j=>j.path).filter(Boolean));
       for(const prior of old)if(!live.has(prior))await store.remove(prior).catch(()=>{});
       if(cleanup)await sweep(store,live,now).catch(()=>{});
     }
     const target=result.job||result;
     if(target.path){
       const body=await store.read(target.path);
       if(!body)throw Error("missing payload");
       target.body=body.text;delete target.path;
     }
     return result;
   }
   throw Error("busy");
 };
}
