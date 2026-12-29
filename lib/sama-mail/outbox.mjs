import {randomUUID,timingSafeEqual} from "node:crypto";
import {compose,MailError,runMail} from "./provider.mjs";
import {sealBox} from "./seal.mjs";
import {dropPreview} from "./preview.mjs";

const tasks={schedule:"create",scheduledList:"list",scheduledRead:"get",reschedule:"edit",cancelSchedule:"cancel",retryCopy:"retryCopy"};
export const isScheduled=action=>Object.hasOwn(tasks,action);
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const reject=reason=>{throw new MailError(reason)};

// Only opaque ciphertext goes to private storage. Each envelope is authenticated
// against the exact account, immutable job ID and field it belongs to.
function letter(data){
 const {to,cc,subject,text,rich,files,draftId,inReplyTo}=data;
 if(to?.length>700||cc?.length>700)reject("address");
 if(draftId!=null&&(typeof draftId!=="string"||!/^\d{1,10}-\d{1,10}$/.test(draftId)))reject("invalid");
 return {action:"send",to,cc,subject,text,rich,files,draftId,inReplyTo};
}
function pack(config,person,id,data,filing){
 const box=sealBox(config,person.address,id);
 const doc=letter(data);
 const parsed=compose(person,doc);
 const body=box.seal("body",{doc,filing:filing||{messageId:"<"+randomUUID()+"@samascanksa.com>"}});
 if(body.length>6100000)reject("large");
 return {id,body,summary:box.seal("summary",{to:doc.to,subject:parsed.subject,attachment:!!doc.files.length})};
}
export async function scheduled(config,person,data,invoke){
 const task=tasks[data.action];
 if(!task)reject("invalid");
 const id=task==="create"?data.key:data.id;
 if(task!=="list"&&(typeof id!=="string"||!uuid.test(id)))reject("invalid");
 if(!["list","create"].includes(task)&&(!Number.isSafeInteger(data.version)||data.version<1))reject("invalid");
 let params=task==="list"?{}:{id,version:data.version};
 if(task==="create"||task==="edit"){
   const at=data.at;
   if(!Number.isSafeInteger(at)||at%60000||at<=Date.now()||at>Date.now()+366*86400000)reject("schedule_time");
   params={...params,at,...pack(config,person,id,data)};
 }
 const res=await invoke(task,params);
 if(!res?.ok)reject(["credentials","queue_full","schedule_changed","schedule_time","rate_limit"].includes(res?.code)?res.code:"service");
 if(task==="list"){
   const items=res.items.map(({id,version,at,status,partial,summary})=>{
     const box=sealBox(config,person.address,id);
     try{return {id,version,at,status,partial,...box.open("summary",summary)}}
     catch{return {id,version,at,status,partial,locked:true}}
   });
   return {items};
 }
 if(task==="get"){
   const {doc}=sealBox(config,person.address,id).open("body",res.body);
   return {letter:doc,at:res.at};
 }
 return {id};
}
export async function queueCopy(config,person,data,result,invoke){
 const filing=result.filing;
 delete result.filing;
 if(result.saved||!filing)return;
 try{
   const payload=pack(config,person,data.key,data,filing);
   const r=await invoke("copy",{...payload,address:person.address,partial:!!result.rejected?.length});
   result.retrying=r?.ok===true;
 }catch{result.retrying=false}
}

async function processJob(job,config,invoke,deliver){
 let result=job.copy?"copy":"failed",partial=!!job.partial,started=false;
 try{
   if(!Object.hasOwn(config.accounts,job.address)||!config.accounts[job.address])throw Error("unbound");
   const person={address:job.address,display:job.display,secret:config.accounts[job.address]};
   const {doc,filing}=sealBox(config,job.address,job.id).open("body",job.body);
   if(doc.action!=="send"||!filing.messageId)throw Error("bad envelope");
   // The worker holds an exclusive lease acquired by conditional write.
   // A copy job can only append via IMAP, even after worker restarts.
   const response=await deliver(person,doc,async()=>{
     if(job.copy||started)reject("duplicate");
     started=true;
   },null,{}, {...filing,date:filing.date||job.sentAt,archiveOnly:job.copy});
   partial=partial||!!response.rejected?.length;
   result=response.saved?"done":"copy";
   await Promise.all(["drafts","sent"].map(box=>dropPreview(config,job.address,undefined,box)));
 }catch(e){
   if(!job.copy&&started)result=e.message==="refused"?"failed":"unknown";
 }
 const settled=await invoke("finish",{id:job.id,lease:job.lease,result,partial});
 if(!settled?.ok)throw Error("settlement");
 return result;
}
export async function dispatchOutbox(config,invoke,deliver=runMail){
 const counts={claimed:0,done:0,copy:0,failed:0,unknown:0,skipped:0};
 const first=await invoke("claim",{});
 if(!first?.ok)throw Error("queue");
 if(!first.job&&!first.skipped)return counts;
 // Take work only when a worker is free. Never pre-claim a long sequential batch.
 const deadline=Date.now()+65000;
 async function worker(next){
   for(let i=0;i<6&&Date.now()<deadline;i++){
     const r=next||await invoke("claim",{});next=null;
     if(!r?.ok)throw Error("claim");
     if(r.skipped){counts.skipped++;continue}
     if(!r.job)return;
     counts.claimed++;
     counts[await processJob(r.job,config,invoke,deliver)]++;
   }
 }
 const outcomes=await Promise.allSettled([worker(first),worker(),worker(),worker()]);
 if(outcomes.some(r=>r.status==="rejected"))throw Error("incomplete");
 return counts;
}
export async function scheduledCron(req,env,queue,runner=dispatchOutbox){
 const response=(status,body)=>Response.json(body,{status,headers:{"cache-control":"private, no-store","x-robots-tag":"noindex"}});
 const expected=Buffer.from("Bearer "+env.CRON_SECRET),given=Buffer.from(req.headers.get("authorization")||"");
 if(req.method!=="GET"||env.VERCEL_ENV!=="production"||!env.CRON_SECRET||env.CRON_SECRET.length<24||
    expected.length!==given.length||!timingSafeEqual(expected,given))return response(401,{ok:false});
 try{
   const config=JSON.parse(env.SAMA_MAIL_CONFIG);
   if(!config.gateway||!config.accounts)throw Error("configuration");
   const counts=await runner(config,queue(config));
   console.info("Sama Mail outbox",JSON.stringify(counts));
   return response(200,{ok:true,...counts});
 }catch{console.warn("Sama Mail outbox unavailable");return response(503,{ok:false})}
}
