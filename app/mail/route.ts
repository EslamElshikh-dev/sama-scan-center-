import { developerCredit } from "./credit";

const html = `<!doctype html>
<html lang="ar" dir="rtl"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
<title>سما ميل | بريد سما سكان</title>
<meta name="theme-color" content="#07374c">
<meta name="author" content="المهندس إسلام الشيخ">
<meta name="robots" content="noindex,nofollow">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="سما ميل">
<meta name="mobile-web-app-capable" content="yes">
<script async fetchpriority="high" src="/mail/start.js?v=1"></script>
<script defer src="/mail/editor.js?v=2"></script>
<script defer fetchpriority="high" src="/mail/client.js?v=11"></script>
<link rel="icon" href="/mail/icon-96.png"><link rel="apple-touch-icon" href="/mail/icon-192.png">
<link rel="manifest" href="/mail/app.webmanifest">
<link rel="preload" href="/mail/SansArabic-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/mail/KufiArabic-Bold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/mail/style.css?v=6">
<link rel="stylesheet" href="/mail/credit.css?v=4">
</head><body>
<div id="app"><div class="startup"><img src="/mail/icon-192.png" width="104" height="104" alt=""><h1>سما ميل</h1><noscript>فعّل جافاسكربت لفتح بريدك.</noscript></div></div>
<div role="status" aria-live="polite" id="toast" hidden></div>
<button id="arrival" type="button" data-c="arrival" hidden>بريد جديد · افتح الوارد</button>
<template id="developer-credit">${developerCredit}</template>
<dialog id="modal" aria-labelledby="modalTitle" dir="rtl"></dialog>
<div id="guard" hidden><img src="/mail/icon-192.png" width="64" height="64" alt=""><p role="status" id="guardText"></p><button class="main" id="retry" data-c="recheck" hidden>إعادة المحاولة</button></div>
</body></html>`;

export function GET() {
  return new Response(html, {headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex,nofollow",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; font-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'",
  }});
}
