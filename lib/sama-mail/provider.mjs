import { ImapFlow } from "imapflow";
import { connectionPool } from "./connections.mjs";
import nodemailer from "nodemailer";
import PostalMime from "postal-mime";
import { randomUUID } from "node:crypto";

export const limit = 3 * 1024 * 1024;
const maxRead = 16 * 1024 * 1024;
const uid = {uid:true};
const folderTags = {sent:"\\Sent",drafts:"\\Drafts"};
const trim = (s,n=300) => typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,n) : "";
const filename = s => trim(s,125).replace(/[\\/:*?"<>|]/g,"_") || "attachment";
export class MailError extends Error {}
const fail = c=>{throw new MailError(c)};
const auth = person => ({user:person.address,pass:person.secret});
function transport(person) {
  return nodemailer.createTransport({
    host:"smtp.larksuite.com",port:465,secure:true,tls:{minVersion:"TLSv1.2",rejectUnauthorized:true},
    auth:auth(person),logger:false,debug:false,disableFileAccess:true,disableUrlAccess:true,
    connectionTimeout:11000,greetingTimeout:9000,socketTimeout:23000
  });
}
function createClient(person) {
  const client = new ImapFlow({
    host:"imap.larksuite.com",port:993,secure:true,tls:{minVersion:"TLSv1.2",rejectUnauthorized:true},
    auth:auth(person),logger:false,logRaw:false,disableAutoIdle:true,disableCompression:true,
    connectionTimeout:11000,greetingTimeout:9000,socketTimeout:20000,
    maxLiteralSize:maxRead,maxResponseSize:maxRead+1048576
  });
  client.on("error",()=>client.close());
  return client;
}
const sessions=connectionPool(createClient);
export const connect=sessions.fresh;
export const closeSession=sessions.forget;
export async function mailbox(client,folder) {
  if(folder==="inbox") return "INBOX";
  if(!Object.hasOwn(folderTags,folder))fail("invalid");
  const boxes=await client.list();
  const names=folder==="sent"?["sent","sent items","sent messages","已发送","المرسلة"]:["drafts","draft","草稿箱","المسودات"];
  return boxes.find(x=>x.specialUse===folderTags[folder]||x.flags?.has(folderTags[folder]))?.path ||
    boxes.find(x=>names.includes(x.path.toLowerCase()))?.path || fail("folder");
}
// Opt-in deployment check. Never retrieve messages or send a test email.
export async function probe(person) {
  const result = {imap:false,folders:false,smtp:false};
  const scope=randomUUID(),check={...person,scope,expires:Date.now()+60000};
  const status=c=>c.status("INBOX",{messages:true,unseen:true});
  const incoming=(async()=>{
    const start=performance.now();
    let original;
    result.imap=!!await sessions.use(check,c=>{original=c;return status(c)});
    result.firstMs=performance.now()-start;
    await sessions.use(check,async c=>{
      const t=performance.now();
      if(await status(c)){
        result.repeatMs=performance.now()-t;
        result.reused=c===original;
      }
      await mailbox(c,"sent");await mailbox(c,"drafts");
      result.folders=true;
    },()=>true);
  })().finally(()=>sessions.forget(scope));
  const smtp=transport(person);
  const outgoing=smtp.verify().then(ok=>{result.smtp=!!ok}).finally(()=>smtp.close());
  await Promise.allSettled([incoming,outgoing]);
  return result;
}

function emails(entries) {
  return (entries||[]).slice(0,25).map(e=>({address:trim(e.address,255),name:trim(e.name,130)})).filter(x=>x.address);
}
function info(m,folder,validity) {
  const e=m.envelope||{},people=emails(folder==="inbox"?e.from:e.to);
  const dt=new Date(m.internalDate||e.date||0);
  const hasFile = p=> !!p && (p.disposition==="attachment"||!!p.dispositionParameters?.filename||!!p.childNodes?.some(hasFile));
  return {id:String(validity)+"-"+m.uid,folder,from:emails(e.from),to:emails(e.to),reply:emails(e.replyTo),
    name:people[0]?.name||people[0]?.address||"",subject:trim(e.subject,400),time:dt.getTime()||0,
    unread:!m.flags?.has("\\Seen"),starred:!!m.flags?.has("\\Flagged"),attachment:hasFile(m.bodyStructure)};
}
// Only retain byte counts from the last page on this socket. Message size
// cannot change for the same folder, UIDVALIDITY and UID.
const pageSizes=new WeakMap();
const details = {uid:true,envelope:true,internalDate:true,flags:true,bodyStructure:true,size:true};
// Sequence numbers are short-lived. Use them only inside the lock, never as persistent IDs.
export async function listPage(c,b,path,validity) {
  const q=trim(b.query,100), before=Number(b.before)||0;
  if(before && (!Number.isSafeInteger(before)||before<1||before>4294967295))fail("invalid");
  const pageSize=22, total=c.mailbox.exists;
  let found=null,more=false;
  if(!c.uidOnly&&!q&&!b.filter&&!before&&Number.isSafeInteger(total)&&total>=0){
    // Bound the first fetch regardless of mailbox size. Include a sentinel for pagination.
    const start=Math.max(1,total-pageSize);
    const rows=total?await c.fetchAll(start+":"+total,details):[];
    const recent=rows.filter(m=>!m.flags?.has("\\Deleted")).sort((a,b)=>b.uid-a.uid);
    if(start===1||recent.length>pageSize){
      found=recent.slice(0,pageSize);
      more=recent.length>pageSize;
    }
  }
  if(!found){
    const criteria={deleted:false};
    if(before>1)criteria.uid="1:"+(before-1);
    if(q)criteria.or=[{subject:q},{from:q},{to:q},{body:q}];
    if(b.filter==="unread")criteria.seen=false;
    if(b.filter==="starred")criteria.flagged=true;
    const ids=before===1?[]:await c.search(criteria,uid);
    if(!Array.isArray(ids))fail("provider");
    const matches=ids.filter(v=>!before||v<before).sort((a,b)=>b-a);
    const page=matches.slice(0,pageSize);
    more=matches.length>pageSize;
    found=page.length?await c.fetchAll(page.join(","),details,uid):[];
  }
  const items=found.sort((a,b)=>b.uid-a.uid).map(m=>info(m,b.folder,validity));
  const sizes=new Map();
  for(const m of found)if(Number.isSafeInteger(m.size)&&m.size>=0)sizes.set(String(m.uid),m.size);
  pageSizes.set(c,{path,validity,sizes});
  const complete=!q&&!b.filter&&!before&&total===found.length&&total===c.mailbox.exists&&found.every(m=>m.flags instanceof Set);
  const state=b.folder!=="inbox"?null:complete?{unseen:items.filter(m=>m.unread).length}:await c.status(path,{unseen:true});
  return {items,before:more?found.at(-1)?.uid??null:null,unread:state?.unseen??null};
}
function messageNumber(id,validity) {
  const r=/^(\d{1,10})-([1-9]\d{0,9})$/.exec(id||"");
  if(!r||r[1]!==String(validity)||Number(r[2])>4294967295)fail("missing");
  return r[2];
}
async function operate(c,b,writing) {
  const path=await mailbox(c,b.folder);
  // Bring EXISTS up to date before relying on sequence numbers in a reused selection.
  if(b.action==="list"&&c.mailbox?.path===path)await c.noop();
  const lock=await c.getMailboxLock(path);
  try{
    const validity=c.mailbox.uidValidity;
    if(b.action==="list")return await listPage(c,b,path,validity);
    const n=messageNumber(b.id,validity);
    if(b.action==="flag"){
      if(!["unread","starred"].includes(b.kind)||typeof b.value!=="boolean")fail("invalid");
      const on=b.kind==="starred"?b.value:!b.value;
      await c[on?"messageFlagsAdd":"messageFlagsRemove"](n,[b.kind==="starred"?"\\Flagged":"\\Seen"],uid);
      return {};
    }
    const page=pageSizes.get(c);
    const known=page?.path===path&&page.validity===validity?page.sizes.get(n):undefined;
    if(known>maxRead)fail("large_read");
    const m=await c.fetchOne(n,known===undefined?details:{...details,source:true,bodyStructure:false},uid);
    if(!m||String(m.uid)!==n)fail("missing");
    if(m.size>maxRead)fail("large_read");
    const raw=known===undefined?await c.fetchOne(n,{source:true,uid:true},uid):m;
    if(!raw?.source||String(raw.uid)!==n)fail("missing");
    if(raw.source.byteLength>maxRead)fail("large_read");
    const parsed=await PostalMime.parse(raw.source,{maxNestingDepth:28,maxHeadersSize:256000,maxPartCount:250,maxRfc822NestingDepth:3});
    const attachments=parsed.attachments||[];
    if(b.action==="file"){
      if(!Number.isInteger(b.index)||b.index<0||!attachments[b.index])fail("invalid");
      const file=attachments[b.index];
      if(file.content.byteLength>limit)fail("large");
      return {file:Buffer.from(file.content).toString("base64"),name:filename(file.filename)};
    }
    if(b.action!=="read") fail("invalid");
    const row=info(m,b.folder,validity);
    if(row.unread&&b.folder==="inbox"){
      writing();
      await c.messageFlagsAdd(n,["\\Seen"],uid);
    }
    const plain=parsed.text||"";
    return {message:{...row,attachment:row.attachment||attachments.length>0,unread:false,cc:emails(m.envelope?.cc),mid:trim(parsed.messageId),text:plain.slice(0,350000),shortened:plain.length>350000,
      files:attachments.map((a,i)=>({name:filename(a.filename),size:a.content.byteLength,index:i}))}};
  } finally {lock.release();}
}
function recipients(value) {
  if(typeof value!=="string"||/[\r\n]/.test(value)) fail("address");
  const entries=[...new Set(value.split(/[,;،]/).map(s=>s.trim()).filter(Boolean))];
  if(entries.length>10||entries.some(s=>s.length>254||!/^[\w.!#$%&'*+/=?^_\x60{|}~-]+@[\w-]+(?:\.[\w-]+)+$/i.test(s)))fail("address");
  return entries.map(address=>({address}));
}
export function compose(person,b) {
  const to=recipients(b.to),cc=recipients(b.cc||"");
  if(b.action==="send"&&!to.length)fail("address");
  if(typeof b.text!=="string"||b.text.length>100000||typeof b.subject!=="string"||b.subject.length>250||/[\r\n]/.test(b.subject))fail("invalid");
  if(!Array.isArray(b.files)||b.files.length>5)fail("large");
  let size=0;
  const attachments=b.files.map(f=>{
    if(!f||typeof f.data!=="string"||!/^[a-zA-Z0-9+/]*={0,2}$/.test(f.data))fail("invalid");
    const content=Buffer.from(f.data,"base64");size+=content.length;
    if(size>limit)fail("large");
    return {filename:filename(f.name),content,contentDisposition:"attachment"};
  });
  if(!b.text.trim()&&!b.subject.trim()&&!attachments.length)fail("empty");
  const result={from:{address:person.address,name:person.display},to,cc,subject:b.subject.trim(),text:b.text,
    attachments,messageId:"<"+randomUUID()+"@samascanksa.com>",disableUrlAccess:true,disableFileAccess:true};
  if(typeof b.inReplyTo==="string"&&/^<[^<>\s]{1,245}>$/.test(b.inReplyTo)){
    result.inReplyTo=b.inReplyTo;result.references=[b.inReplyTo];
  }
  return result;
}
async function persist(c,folder,meta,raw,draftId){
  const path=await mailbox(c,folder);
  if(folder==="sent"){
    const lock=await c.getMailboxLock(path);
    try{if((await c.search({header:{"message-id":meta.messageId}},uid))?.length)return;}
    finally{lock.release();}
  }
  const flags=folder==="sent"?["\\Seen"]:["\\Seen","\\Draft"];
  const saved=await c.append(path,raw,flags);
  if(!saved)fail("save");
  if(draftId&&c.capabilities.has("UIDPLUS")){
    const draft=await mailbox(c,"drafts"),lock=await c.getMailboxLock(draft);
    try{
      const n=messageNumber(draftId,c.mailbox.uidValidity);
      const m=await c.fetchOne(n,{uid:true,flags:true},uid);
      if(m&&String(m.uid)===n&&m.flags.has("\\Draft"))await c.messageDelete(n,uid);
    }finally{lock.release();}
  }
}
export async function runMail(person,b,claim) {
  if(!["send","save"].includes(b.action)){
    let retrySafe=["list","read","file"].includes(b.action);
    return sessions.use(person,c=>operate(c,b,()=>{retrySafe=false}),()=>retrySafe);
  }
  const meta=compose(person,b);
  const packet=await nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows",disableUrlAccess:true,disableFileAccess:true}).sendMail(meta);
  const raw=packet.message;
  if(b.action==="save"){
    await connect(person,c=>persist(c,"drafts",meta,raw,b.draftId));
    return {};
  }
  const smtp=transport(person);let receipt;
  try{
    await claim();
    receipt=await smtp.sendMail({envelope:packet.envelope,raw,disableUrlAccess:true,disableFileAccess:true});
  }catch(e){
    if(e instanceof MailError)throw e;
    fail(e?.responseCode>=400||["EAUTH","EENVELOPE","ECONNECTION","EDNS"].includes(e?.code)?"refused":"uncertain");
  }finally{smtp.close();}
  let saved=true;
  try{await connect(person,c=>persist(c,"sent",meta,raw,b.draftId));}catch{saved=false;}
  return {sent:true,saved,rejected:receipt.rejected?.map(x=>trim(String(x)))||[]};
}
