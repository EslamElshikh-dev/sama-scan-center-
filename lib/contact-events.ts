import type { SessionAttribution } from "@/lib/attribution";

type ContactEvent = {
  event_id: string;
  session_id: string;
  occurred_at: string;
  kind: "phone" | "whatsapp";
  cta: string;
  page_path: string;
  attribution: Omit<SessionAttribution, "capturedAt">;
};

const QUEUE_KEY = "samascan-contact-pending-v2";
const MAX_PENDING = 20;
const MAX_AGE = 24 * 60 * 60 * 1000;
const RETRY_DELAYS = [1000, 5000, 30000, 120000];
let pending: ContactEvent[] | null = null;
let delivery: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
let subscribers = 0;

function validEvent(value: unknown): value is ContactEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as ContactEvent;
  return /^[0-9a-f-]{36}$/.test(event.event_id) && /^[0-9a-f-]{36}$/.test(event.session_id)
    && ["phone", "whatsapp"].includes(event.kind)
    && /^[a-zA-Z0-9_-]{1,100}$/.test(event.cta)
    && /^\/[a-zA-Z0-9/_-]*$/.test(event.page_path) && event.page_path.length <= 200
    && Number.isFinite(Date.parse(event.occurred_at))
    && Date.now() - Date.parse(event.occurred_at) <= MAX_AGE
    && Date.parse(event.occurred_at) <= Date.now() + 5 * 60 * 1000
    && Boolean(event.attribution && typeof event.attribution === "object")
    && JSON.stringify(event).length <= 3500;
}

function queue() {
  if (pending === null) {
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(QUEUE_KEY) ?? "[]");
      pending = Array.isArray(stored) ? stored.filter(validEvent).slice(-MAX_PENDING) : [];
    } catch { pending = []; }
  }
  pending = pending.filter(validEvent);
  return pending;
}

function persist() {
  try {
    if (queue().length) sessionStorage.setItem(QUEUE_KEY, JSON.stringify(pending));
    else sessionStorage.removeItem(QUEUE_KEY);
  } catch { /* Private browsing/storage failures must never block contact. */ }
}

function retryLater() {
  if (!subscribers || retryTimer || !queue().length) return;
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    void flushPendingContactEvents();
  }, RETRY_DELAYS[Math.min(Math.max(failures - 1, 0), RETRY_DELAYS.length - 1)]);
}

/** Retry only the private event intake, never Google Ads conversions. */
export function flushPendingContactEvents(): Promise<void> {
  if (delivery) return delivery;
  if (!queue().length) return Promise.resolve();
  delivery = (async () => {
    for (const event of [...queue()]) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch("/api/contact-events", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(event), keepalive: true, signal: controller.signal,
        });
        // A queued beacon is not an acknowledgement of a database write.
        if (response.ok && (await response.json()).ok === true) {
          pending = queue().filter(item => item.event_id !== event.event_id);
          failures = 0;
          persist();
        } else if (response.status === 400) {
          pending = queue().filter(item => item.event_id !== event.event_id);
          persist(); // Permanently invalid payloads must not retry forever.
        } else { failures++; break; }
      } catch { failures++; break; }
      finally { clearTimeout(timeout); }
    }
  })().finally(() => { delivery = null; retryLater(); });
  return delivery;
}

function sendPendingBeacons() {
  // Keep under the shared keepalive/beacon quota. Keep every event until ACK.
  for (const event of queue().slice(0, 10)) {
    try { navigator.sendBeacon?.("/api/contact-events", new Blob([JSON.stringify(event)], { type: "application/json" })); }
    catch { /* A later visible/online page can retry the same event ID. */ }
  }
}

export function startContactEventDelivery() {
  const resume = () => { clearTimeout(retryTimer); retryTimer = undefined; void flushPendingContactEvents(); };
  const visibility = () => { if (document.hidden) sendPendingBeacons(); else resume(); };
  subscribers++;
  window.addEventListener("online", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("pagehide", sendPendingBeacons);
  document.addEventListener("visibilitychange", visibility);
  resume();
  return () => {
    subscribers--;
    window.removeEventListener("online", resume);
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("pagehide", sendPendingBeacons);
    document.removeEventListener("visibilitychange", visibility);
    if (!subscribers) { clearTimeout(retryTimer); retryTimer = undefined; }
  };
}

let fallbackSession = "";
export function contactSessionId() {
  try {
    const existing = sessionStorage.getItem("samascan-contact-session-v1");
    if (existing && /^[0-9a-f-]{36}$/.test(existing)) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem("samascan-contact-session-v1", id);
    return id;
  } catch {
    fallbackSession ||= crypto.randomUUID();
    return fallbackSession;
  }
}

export function recordContactClick(kind: "phone" | "whatsapp", cta: string, attribution: SessionAttribution) {
  const eventId = crypto.randomUUID();
  const reference = `SC-${eventId.replace(/-/g, "").slice(0, 12).toUpperCase()}`;
  const { channel, source, medium, campaign, content, landingPage, referrerHost } = attribution;
  const event: ContactEvent = { event_id: eventId, session_id: contactSessionId(), occurred_at: new Date().toISOString(), kind,
    cta, page_path: window.location.pathname,
    attribution: { channel, source, medium, campaign, content, landingPage, referrerHost } };
  pending = [...queue(), event].slice(-MAX_PENDING);
  persist();
  // Do not await delivery or interfere with the anchor's default navigation.
  void flushPendingContactEvents();
  return reference;
}
