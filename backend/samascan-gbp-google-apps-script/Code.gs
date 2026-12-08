const SAMA_PROFILE = "locations/12265962119006335138";
const SAMA_TIMEZONE = "Asia/Riyadh";
const SAMA_INGEST_KEY_PROPERTY = "SAMA_GBP_INGEST_KEY";
const SAMA_IMPORT_URL = "https://vddoeiggfcwllfxpirep.supabase.co/functions/v1/samascan-gbp-daily-import";

// Run once during setup and register only the digest in the dashboard database.
function prepareSamaIngestKey() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const properties = PropertiesService.getScriptProperties();
    if (!properties.getProperty(SAMA_INGEST_KEY_PROPERTY)) {
      const key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").toLowerCase();
      properties.setProperty(SAMA_INGEST_KEY_PROPERTY, key);
    }
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, samaIngestKey_(), Utilities.Charset.UTF_8);
    const hash = Array.from(digest, byte => (byte & 255).toString(16).padStart(2, "0")).join("");
    console.log("Sama Scan intake key SHA-256 " + hash);
    return hash;
  } finally {
    lock.releaseLock();
  }
}

function enableSamaDailySync() {
  const imported = syncSamaGoogleDaily();
  const lock = LockService.getUserLock();
  lock.waitLock(10000);
  try {
    if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === "syncSamaGoogleDaily")) {
      ScriptApp.newTrigger("syncSamaGoogleDaily").timeBased().everyDays(1)
        .atHour(9).inTimezone(SAMA_TIMEZONE).create();
    }
  } finally {
    lock.releaseLock();
  }
  console.log("Sama Scan daily synchronization is scheduled in Riyadh time.");
  return imported;
}

function syncSamaGoogleDaily() {
  const ingestKey = samaIngestKey_();
  const accessToken = ScriptApp.getOAuthToken();
  const now = Date.now();
  const query = samaQuery_([
    ["dailyMetrics", "CALL_CLICKS"],
    ["dailyMetrics", "MESSAGING_CLICKS"],
    ["dailyMetrics", "BUSINESS_DIRECTION_REQUESTS"],
    ...samaRangeDate_("start_date", now, 29),
    ...samaRangeDate_("end_date", now, 1),
  ]);
  const google = UrlFetchApp.fetch(
    "https://businessprofileperformance.googleapis.com/v1/" + SAMA_PROFILE + ":fetchMultiDailyMetricsTimeSeries?" + query,
    { headers: { Authorization: "Bearer " + accessToken }, muteHttpExceptions: true, followRedirects: false },
  );
  const googleStatus = google.getResponseCode();
  if (googleStatus !== 200) {
    const reason = samaGoogleErrorReason_(google);
    throw new Error("Google Performance returned HTTP " + googleStatus + (reason ? " (" + reason + ")" : "") + ".");
  }

  const response = UrlFetchApp.fetch(SAMA_IMPORT_URL, {
    method: "post",
    contentType: "application/json",
    headers: { "X-Sama-Ingest-Key": ingestKey, "X-Sama-Profile": SAMA_PROFILE },
    payload: google.getContentText(),
    muteHttpExceptions: true,
    followRedirects: false,
  });
  const status = response.getResponseCode();
  if (status !== 200) throw new Error("Sama Scan dashboard returned HTTP " + status + ".");
  const result = JSON.parse(response.getContentText());
  if (result.ok !== true || !Number.isInteger(result.importedDays) || result.importedDays < 0) {
    throw new Error("Sama Scan did not confirm the import.");
  }
  console.log("Sama Scan imported " + result.importedDays + " Google days.");
  return result.importedDays;
}

function samaIngestKey_() {
  const key = PropertiesService.getScriptProperties().getProperty(SAMA_INGEST_KEY_PROPERTY);
  if (!/^[a-f0-9]{64}$/.test(key || "")) {
    throw new Error("Sama Scan dashboard intake key is missing or invalid.");
  }
  return key;
}

function samaGoogleErrorReason_(response) {
  try {
    const error = JSON.parse(response.getContentText()).error;
    const reason = error.details?.find(detail => detail["@type"] === "type.googleapis.com/google.rpc.ErrorInfo")?.reason;
    return /^[A-Z][A-Z_]{2,63}$/.test(reason || "") ? reason : "";
  } catch {
    return "";
  }
}

function samaRangeDate_(endpoint, now, closedDaysAgo) {
  const date = new Date(now - closedDaysAgo * 86400000);
  const [year, month, day] = Utilities.formatDate(date, SAMA_TIMEZONE, "yyyy-MM-dd").split("-");
  return [["year", year], ["month", month], ["day", day]]
    .map(([key, value]) => ["dailyRange." + endpoint + "." + key, String(Number(value))]);
}

function samaQuery_(pairs) {
  return pairs.map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&");
}
