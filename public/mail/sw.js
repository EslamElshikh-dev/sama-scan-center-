// The only device state kept here is a random session marker and expiry.
// Never cache credentials, message data, API responses or attachments.
const storeName="sama-mail-device-v2",marker="/mail/.notification-binding";
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url);
 if(event.request.mode!=="navigate"||url.origin!==self.location.origin||!["/mail","/mail/install"].includes(url.pathname))return;
 event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>سما ميل</title><body style="font:18px/1.8 system-ui;background:#e9f8f9;color:#0c3749;display:grid;place-content:center;min-height:90vh;text-align:center"><main><h1>سما ميل</h1><p>أنت غير متصل بالإنترنت.<br>أعد الاتصال لفتح بريدك.</p><a href="/mail" style="display:inline-block;padding:9px 26px;background:#007582;border-radius:16px;color:white;text-decoration:none">حاول مجددًا</a></main></body></html>',{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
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
self.addEventListener("push",event=>{
 event.waitUntil((async()=>{
  const data=event.data?.json();
  if(!data||!["test","new"].includes(data.kind)||!data.scope||data.scope!==await binding())return;
  const test=data.kind==="test";
  await self.registration.showNotification("سما ميل",{
    body:test?"إشعارات بريدك تعمل على هذا الجهاز.":"وصلتك رسالة جديدة. افتح سما ميل لقراءتها.",
    icon:"/mail/icon-192.png",lang:"ar",dir:"rtl",tag:test?"sama-test":"sama-inbox",
    renotify:!test,data:{scope:data.scope}
  });
  if(!test){
    if(self.navigator.setAppBadge)await self.navigator.setAppBadge().catch(()=>{});
    for(const c of await tabs())c.postMessage({type:"new-mail",scope:data.scope});
  }
 })());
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
