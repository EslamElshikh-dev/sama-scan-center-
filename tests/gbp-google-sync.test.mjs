import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";

const code = readFileSync(new URL("../backend/samascan-gbp-google-apps-script/Code.gs", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../backend/samascan-gbp-google-apps-script/appsscript.json", import.meta.url), "utf8"));
const sourceData = '{"multiDailyMetricTimeSeries":[]}';
const ingestKey = "a".repeat(64);
const uuid = "12345678-1234-4123-8123-123456789ABC";

function scriptFixture({ googleStatus = 200, googleBody = sourceData, hasIngestKey = true } = {}) {
  const calls = [];
  const triggers = [];
  const logs = [];
  const scriptProperties = new Map();
  if (hasIngestKey) scriptProperties.set("SAMA_GBP_INGEST_KEY", ingestKey);
  let uuidsGenerated = 0;
  class ScriptDate extends Date {
    static now() { return Date.parse("2026-12-07T22:30:00Z"); }
  }
  const context = {
    Date: ScriptDate,
    console: { log: message => logs.push(message) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: key => scriptProperties.get(key),
        setProperty: (key, value) => scriptProperties.set(key, value),
      }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha256" },
      Charset: { UTF_8: "utf8" },
      getUuid() { uuidsGenerated++; return uuid; },
      computeDigest: (algorithm, value, charset) => Int8Array.from(createHash(algorithm).update(value, charset).digest()),
      formatDate: (date, timeZone) => new Intl.DateTimeFormat("en-CA", {
        timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      }).format(date),
    },
    LockService: {
      getScriptLock: () => ({ waitLock() {}, releaseLock() {} }),
      getUserLock: () => ({ waitLock() {}, releaseLock() {} }),
    },
    ScriptApp: {
      getOAuthToken: () => "google-token",
      getProjectTriggers: () => triggers.map(name => ({ getHandlerFunction: () => name })),
      newTrigger(name) {
        return {
          timeBased() { return this; },
          everyDays(days) { assert.equal(days, 1); return this; },
          atHour(hour) { assert.equal(hour, 9); return this; },
          inTimezone(zone) { assert.equal(zone, "Asia/Riyadh"); return this; },
          create() { triggers.push(name); },
        };
      },
    },
    UrlFetchApp: {
      fetch(url, parameters) {
        calls.push({ url: new URL(url), parameters });
        if (url.startsWith("https://businessprofileperformance.googleapis.com/")) {
          return http(googleStatus, googleBody);
        }
        return http(200, JSON.stringify({ ok: true, importedDays: 4 }));
      },
    },
  };
  runInNewContext(code, context);
  return { context, calls, triggers, logs, scriptProperties, getUuidsGenerated: () => uuidsGenerated };
}

function http(status, body) {
  return { getResponseCode: () => status, getContentText: () => body };
}

test("dashboard enrollment keeps its key in script properties and reports only the stable digest", () => {
  const { context, logs, scriptProperties, getUuidsGenerated } = scriptFixture({ hasIngestKey: false });
  const hash = context.prepareSamaIngestKey();
  const key = scriptProperties.get("SAMA_GBP_INGEST_KEY");
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.equal(hash, createHash("sha256").update(key).digest("hex"));
  assert.equal(context.prepareSamaIngestKey(), hash);
  assert.ok(logs.every(message => message.endsWith(hash) && !message.includes(key)));
  assert.equal(getUuidsGenerated(), 2);
});

test("success imports only Sama Scan's three closed-day metrics and creates one Riyadh trigger", () => {
  const { context, calls, triggers } = scriptFixture();
  assert.deepEqual(manifest.oauthScopes, [
    "https://www.googleapis.com/auth/business.manage",
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/script.scriptapp",
  ]);
  assert.equal(context.enableSamaDailySync(), 4);
  const [performance, intake] = calls;
  assert.equal(performance.url.pathname, "/v1/locations/12265962119006335138:fetchMultiDailyMetricsTimeSeries");
  assert.deepEqual(performance.url.searchParams.getAll("dailyMetrics"), [
    "CALL_CLICKS", "MESSAGING_CLICKS", "BUSINESS_DIRECTION_REQUESTS",
  ]);
  assert.equal(performance.url.searchParams.get("dailyRange.start_date.month"), "11");
  assert.equal(performance.url.searchParams.get("dailyRange.start_date.day"), "9");
  assert.equal(performance.url.searchParams.get("dailyRange.end_date.month"), "12");
  assert.equal(performance.url.searchParams.get("dailyRange.end_date.day"), "7");
  assert.equal(performance.parameters.headers.Authorization, "Bearer google-token");
  assert.equal(intake.url.pathname, "/functions/v1/samascan-gbp-daily-import");
  assert.equal(intake.parameters.headers["X-Sama-Ingest-Key"], ingestKey);
  assert.equal(intake.parameters.headers.Authorization, undefined);
  assert.equal(intake.parameters.payload, sourceData);
  assert.equal(context.syncSamaGoogleDaily(), 4);
  assert.equal(calls[2].url.origin, "https://businessprofileperformance.googleapis.com");
  context.enableSamaDailySync();
  assert.deepEqual(triggers, ["syncSamaGoogleDaily"]);
});

test("a denied Google read neither calls intake nor installs a schedule", () => {
  const { context, calls, triggers, logs } = scriptFixture({
    googleStatus: 403,
    googleBody: JSON.stringify({ error: { message: "secret details", details: [
      { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED" },
    ] } }),
  });
  assert.throws(() => context.enableSamaDailySync(), { message: "Google Performance returned HTTP 403 (SERVICE_DISABLED)." });
  assert.equal(calls.length, 1);
  assert.equal(triggers.length, 0);
  assert.equal(logs.length, 0);
});
