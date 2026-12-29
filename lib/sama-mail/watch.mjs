import {connect,reconcile} from "./provider.mjs";
import {getPreview,savePreview} from "./preview.mjs";

// Keep a separate read-only socket for the scheduled job. The authenticated
// API never receives a socket or data from a different session.
export async function follow(c,until,write,notify,prior=null,interval=8000){
  const lock=await c.getMailboxLock("INBOX",{readOnly:true});
  lock.release(); // EXAMINE stays selected until this connection closes
  const idle=c.capabilities.has("IDLE");
  const stats={idle,checks:0,saved:0,events:0};
  let dirty=false,wake,latest=prior?.items[0]?.id,retry=false;
  const signal=()=>{dirty=true;wake?.()};
  const exists=e=>{if(e.count!==e.prevCount)signal()};
  c.on("exists",exists);
  c.on("expunge",signal);
  c.on("close",signal);
  const deadline=setTimeout(()=>c.close(),Math.max(1,until-Date.now()+4500));
  try{
    let page=null;
    while(c.usable&&Date.now()<until){
      if(page&&!dirty){
        let timer;
        try{
          const wait=new Promise(resolve=>{
            wake=resolve;
            timer=setTimeout(resolve,Math.min(idle?interval:Math.min(interval,4000),until-Date.now()));
          });
          if(idle)c.idle().catch(()=>{ /* Timed NOOP checks still run. */ });
          await wait;
        }finally{wake=null;clearTimeout(timer)}
        if(!c.usable||Date.now()>=until)break;
        if(!dirty)await c.noop();
      }
      dirty=false;
      page=await reconcile(c,page);
      stats.checks++;
      const newest=page.items[0]?.id;
      const arrival=newest&&(retry||newest!==latest);
      latest=newest;
      const attempt=retry;
      retry=false;
      const saving=write(page);
      if(arrival){
        stats.events++;
        // A batch may already be leased by the once-a-minute backup poll.
        // Retry once, then rely on that poll. Never reuse a send permit.
        try{retry=!(await notify(c,page))&&!attempt}catch{retry=!attempt}
      }
      if(await saving)stats.saved++;
    }
    return stats;
  }finally{
    clearTimeout(deadline);
    c.off("exists",exists);c.off("expunge",signal);c.off("close",signal);
    c.close();
  }
}

export async function monitor(config,until,notify){
  const totals={idle:0,checks:0,saved:0,events:0,failed:0};
  await Promise.all(Object.entries(config.accounts).map(async([address,secret])=>{
    try{
      const prior=await getPreview(config,address);
      const person={address,secret};
      const stats=await connect(person,c=>follow(c,until,
        page=>savePreview(config,address,page,undefined,Date.now(),"inbox",true),
        (client,page)=>notify(person,client,page),prior));
      for(const k of ["idle","checks","saved","events"])totals[k]+=Number(stats[k]);
      if(!stats.checks)totals.failed++;
    }catch{totals.failed++}
  }));
  return totals;
}
