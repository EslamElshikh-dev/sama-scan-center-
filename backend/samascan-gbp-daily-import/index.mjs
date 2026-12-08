const profile = "locations/12265962119006335138";
const metricColumns = new Map([
  ["CALL_CLICKS", "call_clicks"],
  ["MESSAGING_CLICKS", "messaging_clicks"],
  ["BUSINESS_DIRECTION_REQUESTS", "direction_requests"],
]);
const reply = (data, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "private, no-store" },
});

function dayKey(date) {
  if (!date || ![date.year, date.month, date.day].every(Number.isInteger)
    || date.year < 2000 || date.year > 9999 || date.month < 1 || date.month > 12 || date.day < 1 || date.day > 31) {
    throw new TypeError("Invalid Google metric date");
  }
  const key = [date.year, date.month, date.day].map(value => String(value).padStart(2, "0")).join("-");
  if (!new Date(Date.UTC(date.year, date.month - 1, date.day)).toISOString().startsWith(key + "T")) {
    throw new TypeError("Invalid Google metric date");
  }
  return key;
}

export function normalizeDailyMetrics(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new TypeError("Invalid Google response");
  const groups = body.multiDailyMetricTimeSeries;
  if (groups === undefined && Object.keys(body).length === 0) return [];
  if (!Array.isArray(groups)) throw new TypeError("Invalid Google metric groups");

  const days = new Map();
  for (const group of groups) {
    if (!Array.isArray(group?.dailyMetricTimeSeries)) throw new TypeError("Invalid Google metric series");
    for (const series of group.dailyMetricTimeSeries) {
      const column = metricColumns.get(series?.dailyMetric);
      if (!column) continue;
      const values = series.timeSeries?.datedValues ?? [];
      if (!Array.isArray(values)) throw new TypeError("Invalid Google metric values");
      for (const entry of values) {
        const day = dayKey(entry?.date);
        // Protobuf leaves the value out when Google explicitly reports zero for a date.
        const raw = Object.hasOwn(entry, "value") ? entry.value : 0;
        if ((typeof raw !== "number" && !(typeof raw === "string" && /^\d+$/.test(raw)))
          || !Number.isSafeInteger(Number(raw)) || Number(raw) < 0 || Number(raw) > 2147483647) {
          throw new TypeError("Invalid Google metric value");
        }
        const value = Number(raw);
        const record = days.get(day) ?? { day };
        if (Object.hasOwn(record, column) && record[column] !== value) throw new TypeError("Conflicting Google metrics");
        record[column] = value;
        days.set(day, record);
      }
    }
  }
  return [...days.values()];
}

export function createHandler(env, fetcher = fetch) {
  return async request => {
    if (request.method !== "POST") return reply({ ok: false, code: "method_not_allowed" }, 405);
    const token = request.headers.get("X-Sama-Ingest-Key") || "";
    if (!/^[a-f0-9]{64}$/.test(token)) return reply({ ok: false, code: "credentials" }, 401);
    if (request.headers.get("X-Sama-Profile") !== profile) return reply({ ok: false, code: "invalid" }, 400);
    if (Number(request.headers.get("content-length")) > 65536) return reply({ ok: false, code: "invalid" }, 400);

    let days;
    try {
      const raw = await request.text();
      if (raw.length > 65536) return reply({ ok: false, code: "invalid" }, 400);
      days = normalizeDailyMetrics(JSON.parse(raw));
    } catch {
      return reply({ ok: false, code: "invalid" }, 400);
    }

    try {
      const secretKeys = JSON.parse(env.get("SUPABASE_SECRET_KEYS") || "{}");
      const secret = secretKeys.default || env.get("SUPABASE_SERVICE_ROLE_KEY");
      const origin = env.get("SUPABASE_URL");
      if (!secret || !origin) return reply({ ok: false, code: "unavailable" }, 503);
      const headers = { "Content-Type": "application/json", apikey: secret };
      if (!secretKeys.default) headers.Authorization = `Bearer ${secret}`;
      const upstream = await fetcher(`${origin}/rest/v1/rpc/samascan_profile_daily_import`, {
        method: "POST", headers, body: JSON.stringify({ ingest_token: token, days }), signal: AbortSignal.timeout(10000),
      });
      if (upstream.ok) {
        const result = await upstream.json();
        if (result?.ok === true) return reply({ ok: true, importedDays: result.importedDays });
        if (result?.code === "credentials") return reply({ ok: false, code: "credentials" }, 401);
        if (result?.code === "invalid") return reply({ ok: false, code: "invalid" }, 400);
      }
    } catch {
      // The scheduler receives a retryable status without credentials or vendor errors.
    }
    return reply({ ok: false, code: "unavailable" }, 503);
  };
}

const runtime = globalThis.Deno;
if (runtime) runtime.serve(createHandler(runtime.env));
