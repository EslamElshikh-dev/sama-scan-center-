import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";

const code = readFileSync(new URL("../backend/samascan-gbp-google-apps-script/Code.gs", import.meta.url), "utf8");
const sourceData = '{"multiDailyMetricTimeSeries":[]}';
const ingestKey = "a".repeat(64);

function scriptFixture({ googleStatus = 200 } = {}) {
  const calls = [];
  const triggers = [];
  const userProperties = new Map();
  const scriptProperties = new Map(Object.entries({
    SAMA_GBP_CLIENT_ID: "test-client",
    SAMA_GBP_CLIENT_SECRET: "test-secret",
    SAMA_GBP_INGEST_KEY: ingestKey,
  }));
  class ScriptDate extends Date {
    static now() { return Date.parse("2026-12-07T22:30:00Z"); }
  }
  const context = {
    Date: ScriptDate,
    console: { log() {} },
    PropertiesService: {
      getUserProperties: () => ({
        getProperty: key => userProperties.get(key),
        setProperty: (key, value) => userProperties.set(key, value),
      }),
      getScriptProperties: () => ({ getProperty: key => scriptProperties.get(key) }),
    },
    Utilities: {
      formatDate: (date, timeZone) => new Intl.DateTimeFormat("en-CA", {
        timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      }).format(date),
    },
    LockService: { getUserLock: () => ({ waitLock() {}, releaseLock() {} }) },
    HtmlService: { createHtmlOutput: text => text },
    ScriptApp: {
      getScriptId: () => "script-fixture",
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
      newStateToken() {
        return {
          withMethod(method) { assert.equal(method, "finishSamaGoogleAuthorization"); return this; },
          withTimeout(seconds) { assert.equal(seconds, 600); return this; },
          createToken: () => "script-state",
        };
      },
    },
    UrlFetchApp: {
      fetch(url, parameters) {
        calls.push({ url: new URL(url), parameters });
        if (url.startsWith("https://oauth2.googleapis.com/")) {
          return http(200, JSON.stringify({ access_token: "google-token", refresh_token: "google-refresh" }));
        }
        if (url.startsWith("https://businessprofileperformance.googleapis.com/")) {
          return http(googleStatus, sourceData);
        }
        return http(200, JSON.stringify({ ok: true, importedDays: 4 }));
      },
    },
  };
  runInNewContext(code, context);
  return { context, calls, triggers, userProperties };
}

function http(status, body) {
  return { getResponseCode: () => status, getContentText: () => body };
}

test("the dedicated browser authorization requests only the Business Profile scope and offline access", () => {
  const { context } = scriptFixture();
  const url = new URL(context.startSamaGoogleAuthorization());
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("state"), "script-state");
  assert.equal(url.searchParams.get("scope"), "https://www.googleapis.com/auth/business.manage");
  assert.equal(url.searchParams.get("redirect_uri"), "https://script.google.com/macros/d/script-fixture/usercallback");
  assert.equal(url.searchParams.has("client_secret"), false);
});

test("success imports only Sama Scan's three closed-day metrics and creates one Riyadh trigger", () => {
  const { context, calls, triggers, userProperties } = scriptFixture();
  assert.match(context.finishSamaGoogleAuthorization({ parameter: { code: "one-time-test-code" } }), /Imported 4 Google days/);
  assert.equal(calls[0].parameters.payload.grant_type, "authorization_code");
  const performance = calls[1];
  assert.equal(performance.url.pathname, "/v1/locations/12265962119006335138:fetchMultiDailyMetricsTimeSeries");
  assert.deepEqual(performance.url.searchParams.getAll("dailyMetrics"), [
    "CALL_CLICKS", "MESSAGING_CLICKS", "BUSINESS_DIRECTION_REQUESTS",
  ]);
  assert.equal(performance.url.searchParams.get("dailyRange.start_date.month"), "11");
  assert.equal(performance.url.searchParams.get("dailyRange.start_date.day"), "9");
  assert.equal(performance.url.searchParams.get("dailyRange.end_date.month"), "12");
  assert.equal(performance.url.searchParams.get("dailyRange.end_date.day"), "7");
  assert.equal(performance.parameters.headers.Authorization, "Bearer google-token");
  const intake = calls[2];
  assert.equal(intake.url.pathname, "/functions/v1/samascan-gbp-daily-import");
  assert.equal(intake.parameters.headers["X-Sama-Ingest-Key"], ingestKey);
  assert.equal(intake.parameters.headers.Authorization, undefined);
  assert.equal(intake.parameters.payload, sourceData);
  assert.equal(userProperties.get("SAMA_GBP_REFRESH_TOKEN"), "google-refresh");
  assert.equal(context.syncSamaGoogleDaily(), 4);
  assert.equal(calls[3].parameters.payload.grant_type, "refresh_token");
  context.finishSamaGoogleAuthorization({ parameter: { code: "another-test-code" } });
  assert.deepEqual(triggers, ["syncSamaGoogleDaily"]);
});

test("a denied Google read neither calls intake nor installs a schedule", () => {
  const { context, calls, triggers, userProperties } = scriptFixture({ googleStatus: 403 });
  const page = context.finishSamaGoogleAuthorization({ parameter: { code: "one-time-test-code" } });
  assert.match(page, /Google Performance returned HTTP 403/);
  assert.doesNotMatch(page, /test-secret|google-token|google-refresh/);
  assert.equal(calls.length, 2);
  assert.equal(triggers.length, 0);
  assert.equal(userProperties.size, 0);
});
