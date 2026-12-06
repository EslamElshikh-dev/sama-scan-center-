# Contact measurement quality

The website records intent independently of the clinic's phone. A saved click is
not a received message, answered call, confirmed appointment, or unique person.
Direct calls from Google Ads stay in Google Ads reporting and are not added to
the website totals. Personal WhatsApp has no official delivery callback to this site.

## Delivery and timestamps

- Each contact click gets one UUID and its existing SC reference. A background
  keepalive fetch requires `{ok:true}` from the private intake before removing it
  from the pending queue. Navigation never waits for the response.
- Pending events survive navigation/reload in the same browser tab's session
  storage. At most 20 events are retained for 24 hours; blocked storage falls
  back to memory. Closing the tab, blocked scripts, queue limits, browser failure,
  and never reconnecting can still lose events. This is not a delivery guarantee.
- Online/pageshow/visibility events resume delivery, with bounded backoff after
  failures. Hidden/pagehide beacons are a fallback, not a database acknowledgement.
  Both paths use the same UUID. Database retries are idempotent and do not repeat
  GA4 or Google Ads conversions.
- `created_at` remains server receipt time. `occurred_at` is accepted client click
  time within the preceding 24 hours. Missing/out-of-range device timestamps use
  receipt time with `time_source=server`; historical rows retain server time.
- Day boundaries use `Asia/Riyadh`. Late arrivals can update an earlier day.
  Historical click time is not reconstructed from receipt time.

## Reports

The dashboard defaults to `scope=sama_campaign`, filtering `google_ads` and the
exact Sama campaign key/ID. All website sources are a separate selection. Paid
events missing a campaign are flagged, not assigned by guessing.

Initial contact, booking-receipt follow-ups, and successfully saved booking
requests have separate columns. Combined initial-contact sessions are counted
with `count(distinct session_id)`, not a sum of phone and WhatsApp sessions.
Session counts must not be presented as people. Existing all-click API fields
remain for backwards compatibility; the new UI uses explicit initial-click fields.
Spend is an available, dated Ads snapshot; missing spend stays null. Refreshing
the dashboard every 15 seconds does not refresh the external Ads source.

## Analytics-only events

| Event name | Meaning |
| --- | --- |
| `phone_click` | Initial phone-link click |
| `whatsapp_click` | Initial WhatsApp-link click |
| `booking_followup_phone_click` | Phone click from a saved booking receipt |
| `booking_followup_whatsapp_click` | WhatsApp click from a saved booking receipt |
| `booking_request_saved` | Existing event after successful server booking save |
| `cta_click` | Existing generic CTA event, retained for continuity |

Use the named channel events for channel counts; do not sum them with `cta_click`,
enhanced-measurement `click`, Ads conversions, or server event counts. New names
are reportable by GA4's standard `eventName` dimension without registering custom
dimensions. Additional breakdowns by custom parameters still need definitions.
New event names do not backfill history. They are sent only to the existing
Analytics group, without patient details, phone numbers, references or event IDs.

Google Ads conversion IDs, goals, bid strategy, budget, call assets, telephone
links, and numbers are unchanged. In particular the existing receipt phone
conversion behavior remains unchanged; the website/GA4 report separates its
follow-up meaning. No GA4 event is imported as a new bidding goal by this change.

## Verification and rollout

Run CRM/queue tests, SQL isolation and permission assertions, lint, production
build, HTTP release checks, and the existing mobile/desktop browser journey.
Apply `20261206210000_contact_measurement_accuracy.sql` before deploying the new
client. The previous client remains compatible with the optional timestamp.
Verify production migration/function versions and the deployed Git SHA. Do not
send fake patient records or Ads conversions to production as a smoke test.
If the client release must be rolled back, restore the previous Vercel deployment
and keep the additive columns/functions: the previous client and API fields remain
compatible. Do not drop measurement history as part of a client rollback.
