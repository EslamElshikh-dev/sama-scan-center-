// A verified session may reuse a recently idle IMAP socket in this worker.
// No bodies, response objects, credentials or cookies are used as map keys.
import { createHash } from "node:crypto";
const idleMs=15000, maxAgeMs=90000, maxSessions=4;
const disconnected=e=>["ECONNRESET","EPIPE","NoConnection","ConnectionClosed","SocketClosed"].includes(e?.code);
export function connectionPool(create,clock=Date.now){
  const slots=new Map();
  function forget(scope){
    const item=slots.get(scope);
    if(!item)return;
    item.revoked=true;slots.delete(scope);clearTimeout(item.timer);
    // An operation already holding the socket is responsible for closing it.
    if(!item.busy)item.client.close();
  }
  async function fresh(person,work){
    const client=create(person);
    try{await client.connect();return await work(client)}
    finally{client.close()}
  }
  async function use(person,work,canRetry=()=>false){
    const {scope,address,expires}=person,now=clock();
    if(!scope||!(expires>now))return fresh(person,work);
    const binding=createHash("sha256").update(address+"\0"+person.secret).digest("hex");
    for(const [id,slot] of slots)if(!slot.busy&&(slot.deadline<=now||!slot.client.usable))forget(id);
    let item=slots.get(scope);
    if(item&&(item.binding!==binding||item.expires!==expires)){
      forget(scope);item=null;
    }
    if(item?.busy||(!item&&slots.size>=maxSessions))return fresh(person,work);
    const reused=!!item;
    if(!item){
      const client=create(person);
      item={client,binding,expires,created:now};
      slots.set(scope,item);
      client.once("close",()=>{
        if(slots.get(scope)===item)slots.delete(scope);
        clearTimeout(item.timer);
      });
    }
    clearTimeout(item.timer);
    item.busy=true;
    const client=item.client;
    let ok=false;
    try{
      if(!reused)await client.connect();
      const result=await work(client);
      ok=true;
      return result;
    }catch(error){
      // Only a failed read on an old socket may reconnect once. Never retry writes.
      if(reused&&canRetry()&&(!client.usable||disconnected(error))&&clock()<expires&&
          !item.revoked&&(!slots.has(scope)||slots.get(scope)===item)){
        forget(scope);client.close();
        return fresh(person,work);
      }
      throw error;
    }finally{
      item.busy=false;
      const time=clock();
      item.deadline=Math.min(time+idleMs,item.created+maxAgeMs,expires);
      if(ok&&client.usable&&slots.get(scope)===item&&item.deadline>time){
        item.timer=setTimeout(()=>{if(slots.get(scope)===item&&!item.busy)forget(scope)},item.deadline-time);
        item.timer.unref?.();
      }else if(slots.get(scope)===item)forget(scope);
      else if(client.usable)client.close();
    }
  }
  return {use,forget,fresh};
}
