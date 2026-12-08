import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler, normalizeDailyMetrics } from "../backend/samascan-gbp-daily-import/index.mjs";

const day = { year: 2026, month: 12, day: 4 };
const nextDay = { ...day, day: 5 };
const series = (dailyMetric, datedValues) => ({ dailyMetric, timeSeries: { datedValues } });
const response = (...dailyMetricTimeSeries) => ({ multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries }] });
const google = response(
  series("CALL_CLICKS", [{ date: day }, { date: nextDay, value: "8" }]),
  series("BUSINESS_DIRECTION_REQUESTS", [{ date: day, value: "2" }]),
  series("MESSAGING_CLICKS", [{ date: nextDay, value: "1" }]),
);
const rows = [
  { day: "2026-12-04", call_clicks: 0, direction_requests: 2 },
  { day: "2026-12-05", call_clicks: 8, messaging_clicks: 1 },
];

test("Google date presence distinguishes omitted zero values from missing metrics or days", () => {
  assert.deepEqual(normalizeDailyMetrics(google), rows);
  assert.deepEqual(normalizeDailyMetrics({}), []);
  assert.deepEqual(normalizeDailyMetrics(response(series("MESSAGING_CLICKS", []))), []);
});

test("invalid dates and values and inconsistent duplicates fail the whole import", () => {
  assert.throws(() => normalizeDailyMetrics(response(series("CALL_CLICKS", [{ date: { ...day, month: 2, day: 30 } }]))));
  for (const value of [null, false, -1, "", "2.5", "2147483648"]) {
    assert.throws(() => normalizeDailyMetrics(response(series("CALL_CLICKS", [{ date: day, value }]))));
  }
  assert.throws(() => normalizeDailyMetrics(response(series("CALL_CLICKS", [{ date: day, value: "4" }, { date: day, value: "5" }]))));
  assert.throws(() => normalizeDailyMetrics({ error: { status: "PERMISSION_DENIED" } }));
});

test("daily ingest forwards validated metrics to the private RPC with a separate scoped key", async () => {
  const token = "c".repeat(64);
  const env = { get: key => ({ SUPABASE_URL: "https://crm.example", SUPABASE_SECRET_KEYS: '{"default":"isolated-secret"}' })[key] };
  const validHeaders = { "X-Sama-Ingest-Key": token, "X-Sama-Profile": "locations/12265962119006335138" };
  const request = (headers = validHeaders, body = google) => new Request("https://crm.example", {
    method: "POST", headers, body: JSON.stringify(body),
  });
  let calls = 0;
  const handler = createHandler(env, async (url, options) => {
    calls++;
    assert.equal(url, "https://crm.example/rest/v1/rpc/samascan_profile_daily_import");
    assert.equal(options.headers.apikey, "isolated-secret");
    assert.deepEqual(JSON.parse(options.body), { ingest_token: token, days: rows });
    return Response.json({ ok: true, importedDays: 2, internal: "excluded" });
  });
  assert.equal((await handler(request({}))).status, 401);
  assert.equal((await handler(request({ ...validHeaders, "X-Sama-Profile": "locations/2" }))).status, 400);
  assert.equal((await handler(request(validHeaders, { error: "upstream failure" }))).status, 400);
  assert.equal(calls, 0);
  assert.deepEqual(await (await handler(request())).json(), { ok: true, importedDays: 2 });
  assert.equal(calls, 1);

  const denied = createHandler(env, async () => Response.json({ ok: false, code: "credentials", internal: "excluded" }));
  const result = await denied(request());
  assert.equal(result.status, 401);
  assert.deepEqual(await result.json(), { ok: false, code: "credentials" });
});
