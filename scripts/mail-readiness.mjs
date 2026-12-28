// Non-blocking, explicitly time-bounded deployment smoke check. Aggregate results only.
import { randomBytes } from "node:crypto";
async function check() {
  const { authorize }=await import("../lib/sama-mail/gateway.mjs");
  const { probe }=await import("../lib/sama-mail/provider.mjs");
  const config=JSON.parse(process.env.SAMA_MAIL_CONFIG);
  // Logout is idempotent. This never-issued token exercises the authorized gateway without a user.
  const auth=authorize(config,{op:"logout",ticket:randomBytes(32).toString("hex")}).then(r=>!!r?.ok).catch(()=>false);
  const results=await Promise.all(Object.entries(config.accounts).map(([address,secret])=>probe({address,secret})));
  const aggregate=["imap","folders","smtp"].map(k=>k+"="+results.filter(r=>r[k]).length+"/"+results.length);
  console.log("Sama Mail readiness", "gateway="+await auth,...aggregate);
}
if (process.env.VERCEL_ENV==="production" && Date.now()<Number(process.env.SAMA_MAIL_CHECK_UNTIL)) {
  try { await check(); } catch { console.warn("Sama Mail readiness unavailable"); }
}
