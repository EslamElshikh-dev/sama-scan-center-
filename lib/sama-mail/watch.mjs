import {connect,reconcile} from "./provider.mjs";
import {getPreview,savePreview} from "./preview.mjs";

// Keep a separate read-only socket for the scheduled job. The authenticated
// API never receives a socket or data from a different session.
export async function follow(c,until,write,notify,prior=null,interval=8000){
  const lock=await c.getMailboxLock("INBOX",{readOnly:true});
  lock.release(); // EXAMINE stays selected until this connection closes
  const idle=c.capabilities.has("IDLE");
  const stats={idle,checks:0,saved:0,events:0,samples:[]};
  let dirty=false,wake,latest=prior?.items[0]?.id,retryAt=0;
  const signal=()=>{dirty=true;wake?.()};
  const exists=e=>{if(e.count!==e.prevCount)signal()};
  c.on("exists",exists);
  c.on("expunge",signal);
  c.on("close",signal);
  const deadline=setTimeout(()=>c.close(),Math.max(1,until-Date.now()+4500));
  try{
    let page=null;
    while(c.usable&&Date.now()<until){
      let checkConnection=false;
      if(page&&!dirty){
        let timer;
        try{
          const wait=new Promise(resolve=>{
            wake=resolve;
            const now=Date.now();
            timer=setTimeout(resolve,Math.min(idle?interval:Math.min(interval,4000),until-now,retryAt?Math.max(0,retryAt-now):interval));
          });
          if(idle)c.idle().catch(()=>{ /* Timed NOOP checks still run. */ });
          await wait;
        }finally{wake=null;clearTimeout(timer)}
        if(!c.usable||Date.now()>=until)break;
        // A complete FLAGS fetch also wakes IDLE. Refresh EXISTS explicitly
        // for an empty or paginated page and on servers without an active IDLE.
        checkConnection=!dirty&&!(idle&&c.idling&&page.items.length&&!page.before&&page.items.length===c.mailbox.exists);
      }
      const started=performance.now(),warm=!!page;
      if(checkConnection)await c.noop();
      dirty=false;
      page=await reconcile(c,page);
      stats.checks++;
      const newest=page.items[0]?.id;
      const change=newest!==latest;
      const arrival=newest&&(change||retryAt&&Date.now()>=retryAt);
      latest=newest;
      if(change||arrival)retryAt=0;
      const saving=write(page).then(ok=>{
        if(ok){
          stats.saved++;
          if(warm)stats.samples.push(Math.round(performance.now()-started));
        }
      });
      if(arrival){
        stats.events++;
        // A routine poll may still hold a lease or have just entered
        // its 15s cooldown. Try again after that window with a fresh lease.
        let handled=false;
        try{handled=await notify(c,page)}catch{/* backup poll remains active */}
        if(!handled&&change)retryAt=Date.now()+15500;
      }
      await saving;
    }
    return stats;
  }finally{
    clearTimeout(deadline);
    c.off("exists",exists);c.off("expunge",signal);c.off("close",signal);
    c.close();
  }
}

export function latency(samples){
  const sorted=[...samples].sort((a,b)=>a-b);
  if(!sorted.length)return {n:0};
  return {n:sorted.length,median:sorted[Math.ceil(sorted.length/2)-1],
    p95:sorted[Math.ceil(sorted.length*0.95)-1],max:sorted.at(-1),under1000:sorted.filter(n=>n<1000).length};
}
export async function monitor(config,until,notify){
  const cold=[],samples=[],lookups=[];
  const totals={idle:0,checks:0,saved:0,events:0,failed:0};
  await Promise.all(Object.entries(config.accounts).map(async([address,secret])=>{
    try{
      const lookup=performance.now();
      const prior=await getPreview(config,address);
      if(prior)lookups.push(Math.round(performance.now()-lookup));
      const start=performance.now();
      let first=true;
      const person={address,secret};
      const stats=await connect(person,c=>follow(c,until,
        async page=>{
          const saved=await savePreview(config,address,page,undefined,Date.now(),"inbox",true);
          if(first&&saved)cold.push(Math.round(performance.now()-start));
          first=false;
          return saved;
        },
        (client,page)=>notify(person,client,page),prior));
      for(const k of ["idle","checks","saved","events"])totals[k]+=Number(stats[k]);
      samples.push(...stats.samples);
      if(!stats.checks)totals.failed++;
    }catch{totals.failed++}
  }));
  return {...totals,connectAndSyncMs:latency(cold),syncMs:latency(samples),lookupMs:latency(lookups)};
}
