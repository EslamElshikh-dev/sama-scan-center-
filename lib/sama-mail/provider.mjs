import {formatted,restore} from "./format.mjs";
import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import {parse,planParts,readParts} from "./parts.mjs";
import {withConnection} from "./session.mjs";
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
function clientFor(person) {
  const client = new ImapFlow({
    host:"imap.larksuite.com",port:993,secure:true,tls:{minVersion:"TLSv1.2",rejectUnauthorized:true},
    auth:auth(person),logger:false,logRaw:false,disableAutoIdle:true,disableCompression:true,
    connectionTimeout:11000,greetingTimeout:9000,socketTimeout:20000,
    maxLiteralSize:maxRead,maxResponseSize:maxRead+1048576
  });
  client.on("error",()=>client.close());
  return client;
}
export function connect(person,callback,options={}){
  return withConnection(options.state,()=>clientFor(person),callback,options.retry,options.stats);
}
const folderLists=new WeakMap();
export async function mailbox(client,folder) {
  if(folder==="inbox") return "INBOX";
  if(!Object.hasOwn(folderTags,folder))fail("invalid");
  const boxes=folderLists.get(client)||await client.list();
  folderLists.set(client,boxes);
  const names=folder==="sent"?["sent","sent items","sent messages","已发送","المرسلة"]:["drafts","draft","草稿箱","المسودات"];
  return boxes.find(x=>x.specialUse===folderTags[folder]||x.flags?.has(folderTags[folder]))?.path ||
    boxes.find(x=>names.includes(x.path.toLowerCase()))?.path || fail("folder");
}
// Opt-in deployment check. Never retrieve messages or send a test email.
export async function probe(person) {
  const result = {imap:false,folders:false,smtp:false};
  const incoming = connect(person, async c=>{
    const status=await c.status("INBOX",{messages:true,unseen:true});
    result.imap=!!status;
    await mailbox(c,"sent");await mailbox(c,"drafts");
    result.folders=true;
  });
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
// Only cache UIDs and byte counts of small, single text parts. All attachment
// messages still use selective retrieval. Never accept a client-supplied size.
const plainSizes=new WeakMap();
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
  for(const m of found){
    const p=m.bodyStructure;
    if(["text/plain","text/html"].includes(p?.type)&&!p.childNodes?.length&&!p.parameters?.name&&p.disposition!=="attachment"&&
      Number.isSafeInteger(m.size)&&m.size>=0&&m.size<=maxRead)sizes.set(String(m.uid),m.size);
  }
  plainSizes.set(c,{path,validity,sizes});
  const complete=!q&&!b.filter&&!before&&items.length===total&&found.every(m=>m.flags instanceof Set);
  const state=b.folder!=="inbox"?null:complete?{unseen:items.filter(item=>item.unread).length}:await c.status(path,{unseen:true});
  return {items,before:more?found.at(-1)?.uid??null:null,unread:state?.unseen??null};
}
function messageNumber(id,validity) {
  const r=/^(\d{1,10})-([1-9]\d{0,9})$/.exec(id||"");
  if(!r||r[1]!==String(validity)||Number(r[2])>4294967295)fail("missing");
  return r[2];
}
export async function operate(c,b,reused=false) {
  const path=await mailbox(c,b.folder);
  // A pooled socket may still have a selected mailbox. Refresh EXISTS before
  // using sequence numbers, including arrival into a previously empty inbox.
  if(reused&&b.action==="list"&&c.mailbox?.path===path)await c.noop();
  const lock=await c.getMailboxLock(path);
  try{
    const validity=c.mailbox.uidValidity;
    if(b.action==="prepare")return await prepareText(c,b,validity);
    if(b.action==="list")return await listPage(c,b,path,validity);
    const n=messageNumber(b.id,validity);
    if(b.action==="flag"){
      if(!["unread","starred"].includes(b.kind)||typeof b.value!=="boolean")fail("invalid");
      const on=b.kind==="starred"?b.value:!b.value;
      await c[on?"messageFlagsAdd":"messageFlagsRemove"](n,[b.kind==="starred"?"\\Flagged":"\\Seen"],uid);
      return {};
    }
    const page=plainSizes.get(c);
    const simple=b.action==="read"&&page?.path===path&&page.validity===validity&&page.sizes.has(n);
    const m=await c.fetchOne(n,simple?{...details,source:true,bodyStructure:false}:details,uid);
    if(!m||String(m.uid)!==n)fail("missing");
    const plan=(b.parts===true||b.part!=null)?planParts(m.bodyStructure,b.folder!=="inbox"):null;
    let plain=null,rich,files,mid=m.envelope?.messageId;
    if(b.action==="file"&&b.part!=null){
      const file=Number.isInteger(b.index)&&plan?.files[b.index];
      if(!file||file.part!==b.part)fail("missing");
      const parts=await c.downloadMany(n,[file.part],uid);
      const part=parts?.[file.part];
      if(!part?.content)fail("missing");
      if(part.content.byteLength>limit)fail("large");
      return {file:part.content.toString("base64"),name:filename(part.meta?.filename||file.name)};
    }
    if(b.action==="read"&&plan){
      if(plan.texts.reduce((sum,p)=>sum+p.size,0)>maxRead)fail("large_read");
      plain=await readParts(c,n,plan);rich=plan.rich;
      files=plan.files.map(a=>({...a,name:filename(a.name)}));
    }
    if(plain===null){
      if(m.size>maxRead)fail("large_read");
      const raw=m.source?m:await c.fetchOne(n,{source:true,uid:true},uid);
      if(!raw?.source||String(raw.uid)!==n)fail("missing");
      if(raw.source.byteLength>maxRead)fail("large_read");
      const parsed=await parse(raw.source);
      const attachments=parsed.attachments||[];
      if(b.action==="file"){
        if(!Number.isInteger(b.index)||b.index<0||!attachments[b.index])fail("invalid");
        const file=attachments[b.index];
        if(file.content.byteLength>limit)fail("large");
        return {file:Buffer.from(file.content).toString("base64"),name:filename(file.filename)};
      }
      plain=parsed.text||"";rich=restore(parsed.html,plain);mid=parsed.messageId;
      files=attachments.map((a,i)=>({name:filename(a.filename),size:a.content.byteLength,index:i}));
    }
    if(b.action!=="read")fail("invalid");
    const row=info(m,b.folder,validity);
    const changed=row.unread&&b.folder==="inbox"&&b.peek!==true;
    if(changed)await c.messageFlagsAdd(n,["\\Seen"],uid);
    return {changed,message:{...row,attachment:row.attachment||files.length>0,unread:false,cc:emails(m.envelope?.cc),mid:trim(mid),rich,text:plain.slice(0,350000),shortened:plain.length>350000,files}};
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
  if(b.rich!=null){
    try{
      const doc=formatted(b.rich);
      if(!doc.text.trim()&&!result.subject&&!attachments.length)fail("empty");
      Object.assign(result,doc);
    }catch(e){if(e instanceof MailError)throw e;fail("invalid")}
  }
  if(typeof b.inReplyTo==="string"&&/^<[^<>\s]{1,245}>$/.test(b.inReplyTo)){
    result.inReplyTo=b.inReplyTo;result.references=[b.inReplyTo];
  }
  return result;
}
// Verify the exact Message-ID, including when a provider does not support
// header SEARCH or its search index has not caught up yet. No message bodies.
async function alreadyFiled(c,mid){
  const matches=row=>row.envelope?.messageId===mid&&!row.flags?.has("\\Deleted");
  const fields={uid:true,envelope:true,flags:true};
  const count=c.mailbox?.exists;
  if(count===0)return false;
  if(Number.isSafeInteger(count)&&count>0&&!c.uidOnly){
    const rows=await c.fetchAll(Math.max(1,count-31)+":"+count,fields);
    if(rows.some(matches))return true;
    if(count<=32&&rows.length===count)return false;
  }
  let ids;
  try{ids=await c.search({header:{"message-id":mid}},uid)}
  catch(e){
    // Some servers reject HEADER SEARCH. Confirm every page by envelope
    // before appending on a retry, including mailboxes larger than 32 rows.
    if(!Number.isSafeInteger(count)||c.uidOnly||!c.usable)throw e;
    for(let high=count;high>=1;high-=250){
      const low=Math.max(1,high-249);
      const rows=await c.fetchAll(low+":"+high,fields);
      if(rows.some(matches))return true;
      if(rows.length!==high-low+1)fail("save");
    }
    return false;
  }
  if(!Array.isArray(ids))fail("save");
  if(!ids.length)return false;
  const rows=await c.fetchAll(ids.slice(-32).join(","),fields,uid);
  return rows.some(matches);
}
async function removeDraft(c,draftId){
  if(!draftId||!c.capabilities?.has("UIDPLUS"))return;
  const draft=await mailbox(c,"drafts"),lock=await c.getMailboxLock(draft);
  try{
    const n=messageNumber(draftId,c.mailbox.uidValidity);
    const m=await c.fetchOne(n,{uid:true,flags:true},uid);
    if(m&&String(m.uid)===n&&m.flags.has("\\Draft"))await c.messageDelete(n,uid);
  }finally{lock.release()}
}
export async function persist(c,folder,meta,raw,draftId){
  const path=await mailbox(c,folder);
  if(folder==="sent"){
    if(c.mailbox?.path===path)await c.noop();
    const lock=await c.getMailboxLock(path);
    try{
      if(!await alreadyFiled(c,meta.messageId)&&!await c.append(path,raw,["\\Seen"]))fail("save");
    }finally{lock.release()}
  }else if(!await c.append(path,raw,["\\Seen","\\Draft"]))fail("save");
  // Cleanup is independent of a successful APPEND and must never repeat it.
  try{await removeDraft(c,draftId)}catch{/* Retain the original draft on ambiguity. */}
}
export async function runMail(person,b,claim,state,stats,options={}) {
  if(!["send","save"].includes(b.action))return connect(person,(c,reused)=>operate(c,b,reused),{state,stats,retry:["list","file","prepare"].includes(b.action)});
  const meta=compose(person,b);
  if(options.messageId)meta.messageId=options.messageId;
  meta.date=new Date(options.date||Date.now());
  const packet=await nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows",disableUrlAccess:true,disableFileAccess:true}).sendMail(meta);
  const raw=packet.message;
  if(b.action==="save"){
    await connect(person,c=>persist(c,"drafts",meta,raw,b.draftId),{state,stats});
    return {};
  }
  const fileCopy=()=>connect(person,c=>persist(c,"sent",meta,raw,b.draftId),{state,stats});
  if(options.archiveOnly){
    await fileCopy();
    return {saved:true};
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
  try{await fileCopy()}catch{saved=false}
  return {sent:true,saved,...(!saved?{filing:{messageId:meta.messageId,date:meta.date.getTime()}}:{}),rejected:receipt.rejected?.map(x=>trim(String(x)))||[]};
}

// EXAMINE only. No source, message content, flags changes or attachment data.
export function previewInbox(person){
  return connect(person,async c=>{
    const lock=await c.getMailboxLock("INBOX",{readOnly:true});
    try{return await listPage(c,{folder:"inbox"},"INBOX",c.mailbox.uidValidity)}
    finally{lock.release()}
  });
}

// A single read-only connection fills both optional navigation summaries.
export async function previewFolders(person,folders){
  return connect(person,async c=>{
    const pages={};
    for(const folder of folders){
      if(!Object.hasOwn(folderTags,folder))continue;
      try{
        const path=await mailbox(c,folder),lock=await c.getMailboxLock(path,{readOnly:true});
        try{pages[folder]=await listPage(c,{folder},path,c.mailbox.uidValidity)}
        finally{lock.release()}
      }catch{/* One unsupported folder must not block the other one. */}
    }
    return pages;
  });
}

// Reconcile a small selected inbox with one FLAGS fetch. Anything ambiguous
// (deletions, paging, count or UID changes) falls back to the full first page.
export async function reconcile(c,previous){
  const count=c.mailbox.exists,epoch=c.mailbox.uidValidity;
  if(previous&&!previous.before&&previous.items.length===count&&count<=22){
    const flags=count?await c.fetchAll("1:*",{uid:true,flags:true}):[];
    const map=new Map(flags.map(m=>[String(epoch)+"-"+m.uid,m.flags]));
    if(c.mailbox.exists===count&&map.size===count&&previous.items.every(m=>map.get(m.id) instanceof Set&&!map.get(m.id).has("\\Deleted"))){
      const items=previous.items.map(m=>({...m,unread:!map.get(m.id).has("\\Seen"),starred:map.get(m.id).has("\\Flagged")}));
      return {items,before:null,unread:items.filter(m=>m.unread).length};
    }
  }
  return listPage(c,{folder:"inbox"},"INBOX",epoch);
}

// Read-ahead is requested only by a visible, authenticated tab. Bound both
// message count and bytes. Do not fetch attachment sections, or mark as seen.
function onlyText(p,depth=0){
  if(!p||depth>12||p.disposition==="attachment"||p.dispositionParameters?.filename||p.parameters?.name)return false;
  return p.childNodes?.length?p.type?.startsWith("multipart/")&&p.childNodes.every(n=>onlyText(n,depth+1)):
    p.type==="text/plain"||p.type==="text/html";
}
export async function prepareText(c,b,validity){
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>6||!b.ids.every(id=>typeof id==="string"))fail("invalid");
  const ids=[...new Set(b.ids.map(id=>messageNumber(id,validity)))];
  const rows=await c.fetchAll(ids.join(","),details,uid);
  const ready=[],parts=[],messages=[];
  let budget=320*1024;
  for(const m of rows){
    if(!ids.includes(String(m.uid))||m.flags?.has("\\Deleted"))continue;
    const plan=planParts(m.bodyStructure,b.folder!=="inbox");
    const size=plan?plan.texts.reduce((sum,p)=>sum+p.size,plan.alternative?.size||0):m.size;
    if(!Number.isSafeInteger(size)||size<0||size>budget||size>128*1024)continue;
    if(plan&&parts.length<3)parts.push([m,plan]);
    else if(onlyText(m.bodyStructure))ready.push(m);
    else continue;
    budget-=size;
  }
  function add(m,plain,files,mid,rich){
    if(typeof plain!=="string"||plain.length>90000)return;
    messages.push({...info(m,b.folder,validity),cc:emails(m.envelope?.cc),mid:trim(mid),files,rich,text:plain,shortened:false});
  }
  if(ready.length){
    const raw=await c.fetchAll(ready.map(m=>m.uid).join(","),{uid:true,source:true},uid);
    for(const r of raw){
      const m=ready.find(x=>x.uid===r.uid);
      if(!m||!r.source||r.source.byteLength>128*1024)continue;
      try{
        const parsed=await parse(r.source);
        if(!parsed.attachments?.length)add(m,parsed.text||"",[],parsed.messageId,restore(parsed.html,parsed.text||""));
      }catch{/* Normal open handles atypical messages. */}
    }
  }
  for(const [m,plan] of parts){
    try{
      const plain=await readParts(c,String(m.uid),plan);
      add(m,plain,plan.files.map(a=>({...a,name:filename(a.name)})),m.envelope?.messageId,plan.rich);
    }catch{/* Fall back to a user-initiated read. */}
  }
  return {messages};
}
