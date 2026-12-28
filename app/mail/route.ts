const html = `<!doctype html>
<html lang="ar" dir="rtl"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
<title>سما ميل | بريد سما سكان</title>
<meta name="theme-color" content="#dcf8f6">
<meta name="robots" content="noindex,nofollow">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="سما ميل">
<meta name="mobile-web-app-capable" content="yes">
<link rel="icon" href="/mail/icon-96.png"><link rel="apple-touch-icon" href="/mail/icon-192.png">
<link rel="manifest" href="/mail/app.webmanifest">
<link rel="stylesheet" href="/mail/style.css?v=1">
<script defer src="/mail/client.js?v=1"></script>
</head><body>
<div id="app"><div class="startup"><img src="/mail/icon-192.png" width="104" height="104" alt=""><h1>سما ميل</h1><noscript>فعّل جافاسكربت لفتح بريدك.</noscript></div></div>
<div role="status" aria-live="polite" id="toast" hidden></div>
<dialog id="modal"></dialog>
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
