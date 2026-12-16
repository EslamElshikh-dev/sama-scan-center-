# التواصل الفعلي — سما سكان

## نطاق التفعيل

الهدف هو قياس أحداث الهاتف العادي في سجل أندرويد وأحداث WhatsApp Business الرسمية، مستقلًا عن نقرات الموقع وGoogle Ads وعن الطلبات والحجوزات المؤكدة. الجهاز المخصص للمركز (بشريحة واحدة) هو النطاق الأساسي. يختار المدير نطاق الشريحة الفعلي إذا تغيّر الجهاز وصار مشتركًا.

- من لوحة الإدارة: **الأداء والنمو ← التواصل الفعلي**، أو /dashboard?view=livecomms.
- الجداول الجديدة خاصة بالمشروع، وRLS مفعّل. لا وصول لـ anon/authenticated إلى الجداول أو RPC، والدور التسويقي يرى المجاميع فقط. الإدارة والاستقبال يرىان السجل الحديث ومطابقة جهات الاتصال.
- لا تسجيل صوتي، لا نسخ نصوص الرسائل أو وسائطها أو تاريخ المحادثات، لا إرسال آلي، لا استيراد تحويلات إلى Google Ads. رقم الهاتف والوقت وحالة الاتصال ومدته ومعرّف الحدث وقرين واتساب الكَشفي فقط هي البيانات المخزّنة. Identifiers are used for deduplication; BSUIDs are hashed.
- Do not activate any external WhatsApp provider until Sama Scan can approve its processing of healthcare-related personal data, retention/deletion rules, data region/transfers, and official coexistence for the exact number. The CRM discards message bodies, but the WhatsApp provider may itself process and retain them. Obtain the relevant approvals and do not import history. This is not a replacement for the center's privacy and retention policy.
- Revoke a connection before moving it to another phone or SIM, rotating its key, or replacing a provider. Existing authorized records are preserved. Data deletion/retention must be handled by a separately approved administrator policy. Pairing secrets are displayed once; no secrets in version control or browser storage.

## Android: no new telephone number or paid telephony account

Install the official Automate from Google Play. The free edition supports up to 30 simultaneously running blocks; the flow below requires fewer. Use the CRM's copyable configuration, which contains the one-time bearer and the actual creation epoch for the connection. Never publish a configured flow or share its bearer. Start only on the dedicated center handset after granting Android's normal call-log and network permissions. If the OS/device does not grant read access, stop rather than silently reporting empty data or bypassing its restrictions. Test the permission and reconcile the first ordinary calls to the native call log.

The flow, with all expressions entered in fx mode where indicated:

1. Flow beginning → Failure catch. On failure go through Delay before restarting the scan.
2. Variable set: scanEnd = Now (seconds since Unix epoch).
3. Variable set: scanStart = max(scanEnd-604800, PAIR_CREATED_EPOCH), where PAIR_CREATED_EPOCH is supplied by the CRM.
4. Content query:
   - URI: content://call_log/calls
   - Columns: _id,number,date,duration,type
   - Where: date >= ? AND date <= ? AND type IN (1,2,3,5,6,7)
   - Parameters expression: [floor(scanStart*1000),floor(scanEnd*1000)]
   - Order: date DESC, _id DESC
   - Limit: 500; result: Rows as dictionaries; output variable: rows.
   - If the selected scope is a SIM, add subscription_id to Columns, add AND subscription_id = ? and the approved account identifier to Parameters. The data must be filtered at the device before transmission, not by fetching personal calls at the server.
5. HTTP request (POST): use the supplied endpoint and Authorization bearer; application/json. Request content body expression: jsonEncode({"from":scanStart,"to":scanEnd,"rows":rows}). Keep TLS certificate verification enabled and redirects disabled. Timeout 20 sec; status variable httpStatus.
6. Expression true?: httpStatus = 200. Both success and temporary-error paths go through a 900-second Delay before the next scan. On a 401/403 stop and review the key/scope. The Failure catch FAIL path must also delay before retrying. Do not log the request body in the flow.
7. Start automatically after reboot, allow background execution, and check heartbeat in CRM. Android may delay scans under battery restrictions; the CRM exposes last sync and coverage. Do not upload pre-pair history; do not treat a broken permission as an empty successful query.

The last 7 days are queried after a connection starts to recover routine offline periods and deduplicate retries. A 500-row page is not marked complete; view and investigate truncated scans. If the device log is deleted, rolled over, or unavailable for more than 7 days, completeness is not guaranteed. Android records calls after completion; this is not a live call recorder. Device timestamps and Riyadh calendar dates are used.

Official references: https://llamalab.com/automate/doc/block/content_query.html ; https://llamalab.com/automate/doc/block/http_request.html ; https://llamalab.com/automate/doc/variable.html ; https://developer.android.com/reference/android/provider/CallLog.Calls ; https://llamalab.com/automate/doc/premium.html

## WhatsApp Business: official coexistence only

Use the **existing** WhatsApp Business number and keep the app; do not deregister it or use unofficial WhatsApp Web scrapers. Meta Coexistence eligibility varies. The receiver supports Meta directly if the business has an approved official connection and the necessary webhook controls, and contains a tested, **disabled-by-default** Kapso signed Meta-format adapter for future approved use. No external provider is connected. The production CRM setup exposes only the direct Meta option.

Kapso advertises a free plan with 2,000 messages/month, one connected number, and an additional sandbox, but its current privacy terms enable customer-content model improvement by default on Free projects, with an opt-out. It also has sector-specific data restrictions and international processing. For this healthcare use, do not sign up or connect a real number through Kapso unless the center’s privacy review approves the service, the provider confirms applicable regulated-data safeguards in writing when necessary, model improvement is disabled and processing/retention/transfer safeguards are confirmed. Its pairing endpoint is blocked by default; SAMASCAN_APPROVED_KAPSO must never be enabled merely to get a free connection. If formal approval is obtained, update the UI/authorization separately. See https://kapso.com/privacy and https://kapso.com/terms. Prefer direct approved Meta Coexistence. Confirm the actual free-plan entitlement for existing-number Coexistence and raw signed webhooks before connecting the center; no guarantee of Saudi-number eligibility or unlimited free usage. Do not upgrade or add paid API messaging. If raw forwarding is not available in the free plan, leave WhatsApp unconnected and retain the existing app.

1. Use the provider's official WhatsApp Business app onboarding (not migration to API-only). Do not import old messages. Obtain the correct Meta phone_number_id for the center.
2. In CRM as administrator, pair WhatsApp with the verified phone number ID and approve the stated processing scope. Direct Meta seals the administrator-provided Meta app secret and supplies a generated verify token.
3. Future approved Kapso adapter only (inactive, not exposed by this release): open the connected number's Edit / Webhook destination in the provider console, use the endpoint and secret from CRM. API alternative: POST to https://api.kapso.ai/platform/v1/whatsapp/phone_numbers/{phone_number_id}/webhooks with your own project's X-API-Key and body whatsapp_webhook {kind:"meta",url:CRM_WEBHOOK_URL,secret_key:CRM_SIGNING_SECRET,active:true}. Never paste your provider API key into chat or version control. The raw receiver gets Meta's envelope; do not select a Kapso-normalized event or buffered message batch. Kapso's X-Webhook-Signature is hex HMAC-SHA256 of exact body bytes.
4. Direct Meta: register the HTTPS callback and one-time verify token in the approved Meta app, subscribe to messages and smb_message_echoes. Keep the same app secret used at pairing. Meta sends X-Hub-Signature-256 in the sha256=... format. Both receiver variants verify signatures and reject events for other phone_number_ids. Signed delivery/status callbacks and onboarding/history events do not become contact counts.
5. Compare the subsequent ordinary inbound message and app reply with the CRM report. Acknowledge that webhook receipt is not proof of daily completeness; missing deliveries need reconciliation against the owner's business app. Messages to or from other numbers never increment the center's metrics.

References: https://kapso.com/pricing ; https://docs.kapso.ai/docs/platform/webhooks/overview ; https://docs.kapso.ai/docs/whatsapp/business-scoped-user-ids ; https://developers.facebook.com/documentation/business-messaging/whatsapp/overview

## Report semantics

- All times grouped by Asia/Riyadh (UTC+03).
- Incoming calls = answered + answered elsewhere + missed + rejected. Blocked calls are separate; outgoing calls are separate. Call time is the Android recorded timestamp. Duration sums answered/outgoing records. A blocked or withheld caller number is not guessed.
- WhatsApp inbound and echo counts are unique event IDs. Sender totals are daily distinct observed phone numbers or hashed business-scoped IDs; when both are available within the same day and number, an unambiguous association is used. Unknown sender messages are listed separately; provider identity changes and missing events can prevent exhaustive matching. A multi-day sender KPI sums daily counts, not distinct people across the entire date range.
- Missing call-log coverage and silent webhook days are displayed as unknown, not as confirmed zeros. Current-day phone coverage is necessarily partial before midnight. A complete query window means the returned phone log covered that window below its limit; logs can still be lost locally.
- The CRM contact match is exact normalized phone equality. A later answered call or positive-duration outgoing call clears the "review missed call" flag; it does not confirm a booking or imply clinical follow-up happened. Existing manual CRM workflows remain unchanged.

## Deployment

1. Run `npm run test:crm`, `npm run lint`, `npm run typecheck`, build, and the repository's database permissions and browser workflow.
2. Apply `supabase/migrations/20261216130507_samascan_live_communications.sql` to the verified production CRM DB through Supabase migrations. Do not create a connection or test event on production.
3. Deploy `backend/samascan-live-comms/index.mjs` as a separate Edge Function with verify_jwt=false (endpoints independently require app session, bearer or signature). The existing project service credential is server-only and seals the external webhook secret. Rotating that service secret requires re-pairing WhatsApp. No new public secret environment variable is required.
4. Deploy the Next.js release. Verify unauthorized calls/admin/webhook requests are denied, and that new production tables are empty. Verify only authorized roles can access the report and pair.
5. Only after phone owner/admin activation and actual events: verify last sync, query completeness, and daily matched real counts. No fake advertising conversions.

If an authorized direct Meta Coexistence connection is not available, keep using the existing WhatsApp Business app and the existing CRM manual daily reconciliation. Notification monitoring is not a complete or accurate substitute for official webhooks. No paid subscriptions, provider registration, phone migration, or changes to campaigns are part of deployment.
