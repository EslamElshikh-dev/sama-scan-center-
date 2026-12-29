// Non-blocking, explicitly time-bounded deployment smoke check. Aggregate results only.
import { randomBytes } from "node:crypto";
async function check() {
  const { authorize }=await import("../lib/sama-mail/gateway.mjs");
  const { probe }=await import("../lib/sama-mail/provider.mjs");
  const {pushConfig, baseline,notificationOptions}=await import("../lib/sama-mail/push.mjs");
  const wp=await import("web-push");
  const key=pushConfig(process.env.SAMA_MAIL_PUSH);
  const config=JSON.parse(process.env.SAMA_MAIL_CONFIG);
  // Logout is idempotent. This never-issued token exercises the authorized gateway without a user.
  const auth=authorize(config,{op:"logout",ticket:randomBytes(32).toString("hex")}).then(r=>!!r?.ok).catch(()=>false);
  const results=await Promise.all(Object.entries(config.accounts).map(async ([address,secret])=>{
    const person={address,secret};
    const r=await probe(person);
    if(r.imap)r.cursor=await baseline(person).then(pos=>pos.next>0&&pos.epoch>0).catch(()=>false);
    return r;
  }));
  const aggregate=["imap","folders","smtp","cursor"].map(k=>k+"="+results.filter(r=>r[k]).length+"/"+results.length);
  const paired=results.filter(r=>r.imap&&r.reused);
  if(paired.length){
    const mean=k=>Math.round(paired.reduce((sum,r)=>sum+r[k],0)/paired.length);
    console.log("Sama Mail IMAP status", "reused="+paired.length+"/"+results.length,"first_ms="+mean("firstMs"),"repeat_ms="+mean("repeatMs"));
  }
  const rpc=await authorize(config,{op:"notify",task:"health"}).then(r=>r.ok).catch(()=>false);
  let canSign=false;
  if(key){
    const sub={endpoint:"https://fcm.googleapis.com/fcm/send/dryRun",keys:{p256dh:wp.generateVAPIDKeys().publicKey,auth:randomBytes(16).toString("base64url")}};
    const sample=wp.generateRequestDetails(sub,"test",notificationOptions(key,"test"));
    canSign=!!sample.headers.Authorization;
  }
  console.log("Sama Mail readiness", "gateway="+await auth,...aggregate,"pushRPC="+rpc,"pushSignature="+canSign,"cron="+(process.env.CRON_SECRET?.length>=24));
}
if (process.env.VERCEL_ENV==="production" && Date.now()<Number(process.env.SAMA_MAIL_CHECK_UNTIL)) {
  try { await check(); } catch { console.warn("Sama Mail readiness unavailable"); }
}
