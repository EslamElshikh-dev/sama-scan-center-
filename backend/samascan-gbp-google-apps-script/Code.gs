const SAMA_PROFILE = "locations/12265962119006335138";
const SAMA_SCOPE = "https://www.googleapis.com/auth/business.manage";
const SAMA_TIMEZONE = "Asia/Riyadh";
const SAMA_REFRESH_PROPERTY = "SAMA_GBP_REFRESH_TOKEN";
const SAMA_IMPORT_URL = "https://vddoeiggfcwllfxpirep.supabase.co/functions/v1/samascan-gbp-daily-import";

// Register the exact URL returned here as the dedicated OAuth client's redirect URI.
function samaGoogleCallbackUrl() {
  return "https://script.google.com/macros/d/" + ScriptApp.getScriptId() + "/usercallback";
}

function startSamaGoogleAuthorization() {
  const config = samaConfig_();
  const state = ScriptApp.newStateToken()
    .withMethod("finishSamaGoogleAuthorization")
    .withTimeout(600)
    .createToken();
  const url = "https://accounts.google.com/o/oauth2/v2/auth?" + samaQuery_([
    ["client_id", config.clientId],
    ["redirect_uri", samaGoogleCallbackUrl()],
    ["response_type", "code"],
    ["scope", SAMA_SCOPE],
    ["access_type", "offline"],
    ["prompt", "consent"],
    ["login_hint", "info@eslam-elshikh.com"],
    ["state", state],
  ]);
  console.log(url);
  return url;
}

function finishSamaGoogleAuthorization(event) {
  const code = event?.parameter?.code;
  if (event?.parameter?.error || !code) {
    return HtmlService.createHtmlOutput("Sama Scan authorization was not completed.");
  }
  try {
    const config = samaConfig_();
    const token = samaToken_(config, {
      grant_type: "authorization_code",
      redirect_uri: samaGoogleCallbackUrl(),
      code,
    });
    if (!token.refresh_token) throw new SamaSyncError("Google did not grant offline access.");
    const imported = samaImport_(config, token.access_token);
    PropertiesService.getUserProperties().setProperty(SAMA_REFRESH_PROPERTY, token.refresh_token);
    const lock = LockService.getUserLock();
    lock.waitLock(10000);
    try {
      if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "syncSamaGoogleDaily")) {
        ScriptApp.newTrigger("syncSamaGoogleDaily").timeBased().everyDays(1)
          .atHour(9).inTimezone(SAMA_TIMEZONE).create();
      }
    } finally {
      lock.releaseLock();
    }
    return HtmlService.createHtmlOutput("Sama Scan scheduled. Imported " + imported + " Google days.");
  } catch (error) {
    const detail = error instanceof SamaSyncError ? error.message : "The request could not be completed.";
    return HtmlService.createHtmlOutput("Sama Scan setup needs attention. " + detail);
  }
}

function syncSamaGoogleDaily() {
  const config = samaConfig_();
  const props = PropertiesService.getUserProperties();
  const refreshToken = props.getProperty(SAMA_REFRESH_PROPERTY);
  if (!refreshToken) throw new SamaSyncError("Sama Scan Google authorization is required.");
  const token = samaToken_(config, { grant_type: "refresh_token", refresh_token: refreshToken });
  if (token.refresh_token) props.setProperty(SAMA_REFRESH_PROPERTY, token.refresh_token);
  const imported = samaImport_(config, token.access_token);
  console.log("Sama Scan imported " + imported + " Google days.");
  return imported;
}

class SamaSyncError extends Error {}

function samaConfig_() {
  const props = PropertiesService.getScriptProperties();
  const clientId = props.getProperty("SAMA_GBP_CLIENT_ID");
  const clientSecret = props.getProperty("SAMA_GBP_CLIENT_SECRET");
  const ingestKey = props.getProperty("SAMA_GBP_INGEST_KEY");
  if (!clientId || !clientSecret || !/^[a-f0-9]{64}$/.test(ingestKey || "")) {
    throw new SamaSyncError("Sama Scan connection settings are incomplete.");
  }
  return { clientId, clientSecret, ingestKey };
}

function samaToken_(config, payload) {
  const response = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
    method: "post",
    payload: { client_id: config.clientId, client_secret: config.clientSecret, ...payload },
    muteHttpExceptions: true,
    followRedirects: false,
  });
  const status = response.getResponseCode();
  if (status !== 200) throw new SamaSyncError("Google authorization returned HTTP " + status + ".");
  const data = JSON.parse(response.getContentText());
  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new SamaSyncError("Google did not return an access token.");
  }
  return data;
}

function samaImport_(config, accessToken) {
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
  if (googleStatus !== 200) throw new SamaSyncError("Google Performance returned HTTP " + googleStatus + ".");

  const response = UrlFetchApp.fetch(SAMA_IMPORT_URL, {
    method: "post",
    contentType: "application/json",
    headers: { "X-Sama-Ingest-Key": config.ingestKey, "X-Sama-Profile": SAMA_PROFILE },
    payload: google.getContentText(),
    muteHttpExceptions: true,
    followRedirects: false,
  });
  const status = response.getResponseCode();
  if (status !== 200) throw new SamaSyncError("Sama Scan dashboard returned HTTP " + status + ".");
  const result = JSON.parse(response.getContentText());
  if (result.ok !== true || !Number.isInteger(result.importedDays) || result.importedDays < 0) {
    throw new SamaSyncError("Sama Scan did not confirm the import.");
  }
  return result.importedDays;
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
