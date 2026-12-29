import {createHash} from "node:crypto";
// Bounded, process-local state. Never authorizes a request. Only use after verifying
// the ticket and its mailbox binding. No message bodies or attachment bytes here.
const sessions=new Map();
const maxAge=120000,maxEntries=32;
function remove(scope,state){
  if(sessions.get(scope)!==state)return;
  sessions.delete(scope);
  clearTimeout(state.timer);
  state.closed=true;
  state.head=null;
  state.idle?.dispose();
}
export function forget(scope){
  const state=sessions.get(scope);
  if(state){state.revoked=true;remove(scope,state);}
}
export function session(scope,address,expires,secret=""){
  const binding=createHash("sha256").update(address+"\0"+secret).digest("hex");
  const now=Date.now();
  const previous=sessions.get(scope);
  if(previous){
    if(previous.binding===binding&&previous.until>now&&expires>now)return previous;
    if(previous.binding!==binding)previous.revoked=true;
    remove(scope,previous);
  }
  if(!Number.isSafeInteger(expires)||expires<=now)return null;
  if(sessions.size>=maxEntries)remove(...sessions.entries().next().value);
  const until=Math.min(now+maxAge,expires);
  const state={binding,until,closed:false,idle:null,head:null};
  state.timer=setTimeout(()=>remove(scope,state),until-now);
  state.timer.unref();
  sessions.set(scope,state);
  return state;
}
export function cachedHead(state){
  const head=state?.head;
  return !state?.closed&&head?.page&&Date.now()-head.at<90000?{...head.page,age:Date.now()-head.at}:null;
}
export function firstPage(state,load){
  if(!state||state.closed)return load();
  if(state.head?.pending)return state.head.pending;
  const head=state.head={page:state.head?.page,at:state.head?.at};
  head.pending=Promise.resolve().then(load).then(page=>{
    if(!state.closed&&state.head===head){
      head.page=page;
      head.at=Date.now();
    }
    return page;
  }).finally(()=>{head.pending=null});
  return head.pending;
}

// A socket is checked out exclusively. Never pass a live IMAP client between
// sessions. Close surplus sockets and only retry idempotent reads on disconnect.
export async function withConnection(state,create,run,retry=false,stats={}){
  const slot=state?.idle;
  let client;
  if(slot){
    state.idle=null;
    clearTimeout(slot.timer);
    if(!state.closed&&slot.until>Date.now()&&slot.client.usable)client=slot.client;
    else slot.dispose();
  }
  const reused=!!client;
  const start=performance.now();
  stats.reused=reused;
  if(!client)client=create();
  try{
    if(!reused)await client.connect();
    stats.connect=Math.round(performance.now()-start);
    const result=await run(client,reused);
    if(!state||state.closed||state.idle||!client.usable||Date.now()>=state.until)client.close();
    else{
      const age=Math.min(45000,state.until-Date.now());
      const idle={client,until:Date.now()+age,dispose(){
        clearTimeout(idle.timer);
        if(state.idle===idle)state.idle=null;
        client.close();
      }};
      idle.timer=setTimeout(idle.dispose,age);
      idle.timer.unref();
      state.idle=idle;
    }
    return result;
  }catch(err){
    const disconnected=!client.usable||["ECONNRESET","EPIPE","ETIMEDOUT","NoConnection"].includes(err?.code);
    client.close();
    if(reused&&retry&&disconnected&&!state.closed)return withConnection(null,create,run,false,stats);
    throw err;
  }
}
