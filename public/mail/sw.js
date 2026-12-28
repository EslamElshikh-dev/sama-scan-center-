// The installed app always fetches its mailbox from the server, with no stored mail.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
  if(event.request.mode!=="navigate" || new URL(event.request.url).pathname!=="/mail")return;
  event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>سما ميل</title><main><h1>سما ميل</h1><p>تحتاج إلى الاتصال بالإنترنت لفتح بريدك.</p><a href="/mail">حاول مجددًا</a></main></html>',{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
});
