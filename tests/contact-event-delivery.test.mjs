import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../lib/contact-events.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const KEY = 'samascan-contact-pending-v2';
const attribution = { channel: 'google_ads', source: 'google', medium: 'cpc', campaign: 'sama_search_riyadh_202610',
  content: 'mri', landingPage: '/services/mri-riyadh', referrerHost: '', capturedAt: Date.now() };
const ack = () => ({ ok: true, status: 200, json: async () => ({ ok: true }) });

function browser({ storage = new Map(), fetcher = async () => ack(), blockedStorage = false } = {}) {
  const exports = {}, requests = [], beacons = [], timers = new Map(), events = new Map(), documentEvents = new Map();
  let sequence = 0, timerId = 0;
  const document = { hidden: false, addEventListener: (key, value) => documentEvents.set(key, value), removeEventListener: key => documentEvents.delete(key) };
  const sessionStorage = {
    getItem: key => { if (blockedStorage) throw new Error('Storage blocked'); return storage.get(key) ?? null; },
    setItem: (key, value) => { if (blockedStorage) throw new Error('Storage blocked'); storage.set(key, value); },
    removeItem: key => { if (blockedStorage) throw new Error('Storage blocked'); storage.delete(key); },
  };
  runInNewContext(code, {
    exports, Date, JSON, Blob, AbortController, sessionStorage, document,
    crypto: { randomUUID: () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}` },
    window: { location: { pathname: '/services/mri-riyadh' }, addEventListener: (key, value) => events.set(key, value), removeEventListener: key => events.delete(key) },
    navigator: { sendBeacon: (url, blob) => { beacons.push({ url, blob }); return true; } },
    fetch: async (url, options) => { const request = { url, options, payload: JSON.parse(options.body) }; requests.push(request); return fetcher(request); },
    setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
    clearTimeout: id => timers.delete(id),
  });
  return { api: exports, requests, beacons, storage, timers,
    hidden() { document.hidden = true; documentEvents.get('visibilitychange')?.(); },
    online() { events.get('online')?.(); },
    pending: () => JSON.parse(storage.get(KEY) ?? '[]'),
  };
}

test('failed delivery retains the original event ID and click time until a successful database ACK', async () => {
  let available = false;
  const b = browser({ fetcher: async () => { if (!available) throw new Error('offline'); return ack(); } });
  const stop = b.api.startContactEventDelivery();
  const reference = b.api.recordContactClick('whatsapp', 'hero_mri_whatsapp', attribution);
  assert.match(reference, /^SC-[A-F0-9]{12}$/);
  await b.api.flushPendingContactEvents();
  const original = b.pending()[0];
  assert.equal(original.event_id, b.requests[0].payload.event_id);
  assert.equal(original.occurred_at, b.requests[0].payload.occurred_at);
  assert.equal(b.requests[0].options.keepalive, true);
  assert.equal(Object.hasOwn(original.attribution, 'capturedAt'), false);
  available = true;
  await b.api.flushPendingContactEvents();
  assert.deepEqual(b.requests[1].payload, b.requests[0].payload);
  assert.equal(b.pending().length, 0);
  stop();
});

test('a successful queued beacon is not treated as a stored event; return to the tab retries safely', async () => {
  let resolve;
  const b = browser({ fetcher: () => new Promise(done => { resolve = done; }) });
  const stop = b.api.startContactEventDelivery();
  b.api.recordContactClick('phone', 'floating_call', attribution);
  b.hidden();
  assert.equal(b.beacons.length, 1);
  assert.deepEqual(JSON.parse(await b.beacons[0].blob.text()), b.requests[0].payload);
  assert.equal(b.pending().length, 1, 'beacon queue acceptance cannot erase a pending event');
  resolve(ack());
  await b.api.flushPendingContactEvents();
  assert.equal(b.pending().length, 0);
  stop();
});

test('reload recovers pending events with the same ID; storage failure still leaves contact non-blocking', async () => {
  const storage = new Map();
  const first = browser({ storage, fetcher: async () => ({ ok: false, status: 503 }) });
  first.api.recordContactClick('phone', 'hero_call', attribution);
  await first.api.flushPendingContactEvents();
  const payload = first.requests[0].payload;
  const second = browser({ storage });
  await second.api.flushPendingContactEvents();
  assert.deepEqual(second.requests[0].payload, payload);
  assert.equal(second.pending().length, 0);
  const blocked = browser({ blockedStorage: true });
  assert.equal(typeof blocked.api.recordContactClick('phone', 'hero_call', attribution), 'string');
  await blocked.api.flushPendingContactEvents();
  assert.equal(blocked.requests.length, 1);
});

test('non-acknowledged 200 responses retry; invalid payloads stop retrying; old events expire', async () => {
  const b = browser({ fetcher: async () => ({ ok: true, status: 200, json: async () => ({ ok: false }) }) });
  b.api.recordContactClick('phone', 'hero_call', attribution);
  await b.api.flushPendingContactEvents();
  assert.equal(b.pending().length, 1);
  const invalid = browser({ storage: b.storage, fetcher: async () => ({ ok: false, status: 400 }) });
  await invalid.api.flushPendingContactEvents();
  assert.equal(invalid.pending().length, 0);
  const stale = { ...b.requests[0].payload, occurred_at: new Date(Date.now() - 25 * 3600000).toISOString() };
  const expired = browser({ storage: new Map([[KEY, JSON.stringify([stale])]]) });
  await expired.api.flushPendingContactEvents();
  assert.equal(expired.requests.length, 0);
});

test('parallel flush triggers share one delivery; bounded queue and hidden beacons stay below 64 KiB', async () => {
  let resolve;
  const b = browser({ fetcher: () => new Promise(done => { resolve = done; }) });
  b.api.recordContactClick('phone', 'hero_call', attribution);
  const running = b.api.flushPendingContactEvents();
  assert.equal(b.api.flushPendingContactEvents(), running);
  assert.equal(b.requests.length, 1);
  for (let i = 0; i < 24; i++) b.api.recordContactClick('phone', 'hero_call', attribution);
  assert.equal(b.pending().length, 20);
  const stop = b.api.startContactEventDelivery();
  b.hidden();
  assert.equal(b.beacons.length, 10);
  assert.ok(b.beacons.reduce((size, beacon) => size + beacon.blob.size, 0) < 35000);
  stop();
  resolve({ ok: false, status: 503 });
  await running;
});
