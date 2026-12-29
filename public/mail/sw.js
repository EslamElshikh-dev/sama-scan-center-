// A release-specific allowlist for UI assets. Cache only public assets and a credential-free static shell.
const storeName="sama-mail-device-v2",marker="/mail/.notification-binding";
const ui="sama-mail-ui-v11";
const assets=new Set(["/mail/start.js?v=1","/mail/style.css?v=6","/mail/client.js?v=11","/mail/editor.js?v=2","/mail/install.css?v=3",
 "/mail/credit.css?v=4","/mail/es-mark.webp",
 "/mail/SansArabic-Regular.woff2","/mail/SansArabic-Bold.woff2","/mail/KufiArabic-Bold.woff2",
 "/mail/icon-192.png","/mail/icon-96.png","/sama-scan-icon.png"]);
const shellPath="/mail/shell?v=11";
async function prepareUI(){
 const cache=await caches.open(ui);
 const options={credentials:"omit",redirect:"error",cache:"no-store"};
 const resources=[shellPath,"/mail/start.js?v=1","/mail/client.js?v=11","/mail/editor.js?v=2","/mail/style.css?v=6","/mail/credit.css?v=4",
  "/mail/SansArabic-Regular.woff2","/mail/SansArabic-Bold.woff2","/mail/KufiArabic-Bold.woff2","/mail/icon-192.png"];
 await Promise.allSettled(resources.map(async path=>{
   const response=await fetch(path,options);
   if(!response.ok||response.redirected)return;
   const type=response.headers.get("content-type")||"";
   if(path===shellPath){
     if(response.headers.get("x-sama-shell")!=="11"||!type.startsWith("text/html")||!response.headers.has("content-security-policy"))return;
   }else if(!/^(?:image\/png|font\/woff2|(?:text|application)\/(?:css|javascript))\b/i.test(type))return;
   await cache.put(path,response);
 }));
}
self.addEventListener("install",event=>event.waitUntil(prepareUI().catch(()=>{}).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 await self.clients.claim();
 try{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith("sama-mail-ui-")&&k!==ui).map(k=>caches.delete(k)));
 }catch{/* Cache storage is optional. */}
})()));
async function asset(request){
 const cache=await caches.open(ui).catch(()=>null);
 const hit=await cache?.match(request).catch(()=>null);
 if(hit)return {response:hit};
 const res=await fetch(request);
 if(cache&&res.ok&&!res.redirected&&/^(?:image\/(?:png|webp)|font\/woff2|(?:text|application)\/(?:css|javascript))\b/i.test(res.headers.get("content-type")||"")){
  return {response:res,save:cache.put(request,res.clone()).catch(()=>{})};
 }
 return {response:res};
}
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||event.request.method!=="GET")return;
 if(assets.has(url.pathname+url.search)&&event.request.mode!=="navigate"){
   const task=asset(event.request);
   event.waitUntil(task.then(asset=>asset.save,()=>{}));
   event.respondWith(task.then(asset=>asset.response));return;
 }
 if(event.request.mode!=="navigate"||url.origin!==self.location.origin||!["/mail","/mail/install"].includes(url.pathname))return;
 const navigate=async()=>{
  if(url.pathname==="/mail"&&self.navigator.onLine!==false){
    try{
      const shell=await (await caches.open(ui)).match(shellPath);
      if(shell?.headers.get("x-sama-shell")==="11"&&shell.headers.has("content-security-policy"))return shell;
    }catch{/* Network fallback when local storage is unavailable. */}
  }
  return fetch(event.request);
 };
 event.respondWith(navigate().catch(()=>new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>سما ميل</title><body style="font:18px/1.8 system-ui;background:#e9f8f9;color:#0c3749;display:grid;place-content:center;min-height:90vh;text-align:center"><main><h1>سما ميل</h1><p>أنت غير متصل بالإنترنت.<br>أعد الاتصال لفتح بريدك.</p><a href="/mail" style="display:inline-block;padding:9px 26px;background:#007582;border-radius:16px;color:white;text-decoration:none">حاول مجددًا</a></main></body></html>',{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
});
const tabs=async()=> (await self.clients.matchAll({type:"window",includeUncontrolled:true})).filter(c=>{
 const url=new URL(c.url);
 return url.origin===self.location.origin&&url.pathname==="/mail"&&url.searchParams.get("preview")!=="1";
});
async function binding(){
 const cached=await(await caches.open(storeName)).match(marker);
 if(!cached)return null;
 const {scope,expires}=await cached.json();
 return expires>Date.now()?scope:null;
}
const lastEvent=marker+"-event";
let pushQueue=Promise.resolve();
async function receive(event){
 let data;
 try{data=event.data?.json()}catch{return}
 if(!data||!["test","new"].includes(data.kind)||!data.scope||data.scope!==await binding())return;
 const test=data.kind==="test",scope=data.scope;
 const unread=Number.isSafeInteger(data.unread)&&data.unread>0?data.unread:null;
 const id=!test&&/^[a-f0-9]{24}$/.test(data.eventId||"")?data.eventId:null;
 const cache=id?await caches.open(storeName):null;
 if(cache){
   const previous=await cache.match(lastEvent);
   if(previous&&(await previous.text())===scope+":"+id)return;
 }
 await self.registration.showNotification("سما ميل",{
   body:test?"إشعارات بريدك تعمل على هذا الجهاز.":"وصل بريد جديد. اضغط لفتح الوارد.",
   icon:"/mail/icon-192.png",lang:"ar",dir:"rtl",tag:test?"sama-test":"sama-inbox",
   renotify:!test,data:{scope}
 });
 if(cache)await cache.put(lastEvent,new Response(scope+":"+id)).catch(()=>{});
 if(scope!==await binding())return;
 if(!test&&self.navigator.setAppBadge){
   const result=unread?self.navigator.setAppBadge(unread):self.navigator.setAppBadge();
   await result.catch(()=>{});
 }
 for(const c of await tabs())c.postMessage(test?{type:"test-shown",scope}:{type:"new-mail",scope,unread});
}
self.addEventListener("push",event=>{
 pushQueue=pushQueue.catch(()=>{}).then(()=>receive(event));
 event.waitUntil(pushQueue);
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{
   if(!event.notification.data?.scope||event.notification.data.scope!==await binding())return;
   const open=await tabs();
   if(open.length){
    const tab=open.find(c=>c.visibilityState==="visible")||open[0];
    tab.postMessage({type:"open-inbox",scope:event.notification.data.scope});
    await tab.focus();
   }else await self.clients.openWindow("/mail");
 })());
});
