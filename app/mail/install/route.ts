import { developerCredit } from "../credit";

const html = `<!doctype html>
<html lang="ar" dir="rtl"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
<title>تثبيت سما ميل | مركز سما سكان</title>
<meta name="theme-color" content="#08394e">
<meta name="author" content="المهندس إسلام الشيخ">
<meta name="robots" content="noindex,nofollow">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="سما ميل">
<meta name="mobile-web-app-capable" content="yes">
<link rel="icon" href="/mail/icon-96.png"><link rel="apple-touch-icon" href="/mail/icon-192.png">
<link rel="manifest" href="/mail/app.webmanifest">
<link rel="preload" href="/mail/SansArabic-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/mail/KufiArabic-Bold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/mail/install.css?v=3">
<link rel="stylesheet" href="/mail/credit.css?v=4">
<script defer src="/mail/install.js?v=2"></script>
</head><body>
<main>
<section>
<header><span><img src="/sama-scan-icon.png" width="32" height="32" alt="">مركز سما سكان</span>
<button type="button" id="share" aria-label="مشاركة رابط التثبيت"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M8 9 17 5M8 15l9 4"/><circle cx="6" cy="12" r="3.3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/></svg> مشاركة</button></header>
<div class="hero"><img src="/mail/icon-192.png" width="94" height="94" alt=""><div><h1>سما ميل</h1><div lang="en" dir="ltr">SAMA MAIL</div></div></div>
<p>بريد العمل على جوالك</p>
<div class="demo" aria-label="مثال لإشعار البريد"><img src="/mail/icon-96.png" width="40" height="40" alt=""><span><b>سما ميل</b><small>وصلتك رسالة جديدة</small></span><time>الآن</time></div>
</section>
<article>
<button id="install" type="button"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v13m-5-5 5 5 5-5M3 15v4a2 2 0 002 2h14a2 2 0 002-2v-4"/></svg><span>تثبيت سما ميل</span></button>
<a href="/mail" id="open">فتح البريد مباشرة</a>
<div id="note" role="status" hidden></div>
<div class="switch" role="group" aria-label="نوع الجهاز"><button type="button" id="android" aria-pressed="true">أندرويد</button><button type="button" id="ios" aria-pressed="false">آيفون</button><button type="button" id="desktop" aria-pressed="false">كمبيوتر</button></div>
<ol id="steps"><li>افتح الصفحة في متصفح جهازك.</li><li>اختر «إضافة إلى الشاشة الرئيسية».</li><li>افتح سما ميل وسجّل الدخول، ثم اضغط على الجرس لتفعيل التنبيهات.</li></ol>
<footer>يظهر لك بريدك فقط عند تسجيل الدخول بحساب المركز.${developerCredit}</footer>
</article>
</main>
<div id="flash" role="status" hidden></div>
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
