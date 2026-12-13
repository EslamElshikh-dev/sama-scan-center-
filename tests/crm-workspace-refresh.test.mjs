import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { startIsolatedReleaseServer } from './helpers/release-server.mjs';

// These tests exercise the built React workspace and real isolated CRM routes.
// Visibility is deterministic because headless browsers do not consistently hide
// background tabs. Connectivity changes use Chromium's real offline switch.
function instrumentWorkspace() {
  const state = { visible: true, requests: [], active: 0, armed: [], pending: [] };
  window.__crmRefreshTest = state;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state.visible ? 'visible' : 'hidden' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !state.visible });
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, options) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.pathname !== '/api/dashboard/crm') return nativeFetch(input, options);
    const body = JSON.parse(options.body);
    state.requests.push({ ...body, cache: options.cache });
    state.active++;
    const holdIndex = state.armed.findIndex(hold => hold.action === body.action &&
      Object.entries(hold.payload || {}).every(([key, value]) => body.payload[key] === value));
    const hold = holdIndex >= 0 ? state.armed.splice(holdIndex, 1)[0] : null;
    let response;
    try { response = await nativeFetch(input, options); }
    catch (error) { state.active--; throw error; }
    const readJSON = response.json.bind(response);
    response.json = async () => {
      try {
        const value = await readJSON();
        if (!hold) return value;
        // The response has already arrived. Delay only body completion so a late
        // success/error reaches React even after fetch's AbortSignal is aborted.
        return await new Promise((resolve, reject) => state.pending.push({
          key: hold.key, signal: options.signal,
          release: () => hold.fail ? reject(new Error('ISOLATED_LATE_READ_FAILURE')) : resolve(value),
        }));
      } finally { state.active--; }
    };
    return response;
  };
}

async function eventually(check, message) {
  const until = Date.now() + 10000;
  while (Date.now() < until) {
    if (await check()) return;
    await delay(15);
  }
  assert.fail(message);
}

async function settle(page) {
  await eventually(() => page.evaluate(() => window.__crmRefreshTest.active === 0), 'CRM reads did not settle');
  // Allow React's task queue to commit after the last fetch promise settles.
  await delay(30);
}

const counts = page => page.evaluate(() => window.__crmRefreshTest.requests.reduce((result, request) => {
  result[request.action] = (result[request.action] || 0) + 1;
  return result;
}, {}));

async function assertDeltas(page, before, expected, message) {
  await settle(page);
  const after = await counts(page);
  for (const action of new Set([...Object.keys(before), ...Object.keys(after), ...Object.keys(expected)])) {
    assert.equal((after[action] || 0) - (before[action] || 0), expected[action] || 0, `${message}: ${action}`);
  }
}

const visible = (page, value) => page.evaluate(next => {
  window.__crmRefreshTest.visible = next;
  document.dispatchEvent(new Event('visibilitychange'));
}, value);

async function arm(page, hold) {
  await page.evaluate(value => window.__crmRefreshTest.armed.push(value), hold);
}

async function held(page, key) {
  await eventually(() => page.evaluate(value => window.__crmRefreshTest.pending.some(item => item.key === value), key), `Missing held reply: ${key}`);
}

async function release(page, key, expectedAborted = true) {
  const aborted = await page.evaluate(value => {
    const state = window.__crmRefreshTest;
    const index = state.pending.findIndex(item => item.key === value);
    if (index < 0) throw new Error('Missing held reply');
    const [item] = state.pending.splice(index, 1);
    item.release();
    return item.signal?.aborted ?? false;
  }, key);
  assert.equal(aborted, expectedAborted, `Abort state of held reply ${key}`);
  await settle(page);
}

test('CRM refresh respects visibility, reconnects once and rejects superseded replies', { timeout: 120000 }, async t => {
  process.env.SAMA_RELEASE_TEST = 'isolated';
  const fixture = await startIsolatedReleaseServer();
  let browser;
  let context;
  try {
    browser = await chromium.launch({ headless: true,
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
    });
    context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
    await context.route('**/*', route => new URL(route.request().url()).origin === fixture.url ? route.continue() : route.abort());
    await context.addInitScript(instrumentWorkspace);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const now = new Date();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now.getTime() + 1000);
    await page.goto(fixture.url + '/dashboard');
    await page.locator('#admin-username').fill('admin');
    await page.locator('#admin-password').fill(fixture.password);
    await page.locator('.admin-login button').click();
    await page.locator('.admin-login').waitFor({ state: 'hidden' });
    await page.locator('.crm-refresh small').waitFor();
    await settle(page);

    const contacts = [
      { id: randomUUID(), name: 'جهة نشطة معزولة', phone: '0500000091', active: true },
      { id: randomUUID(), name: 'جهة مؤرشفة معزولة', phone: '0500000092', active: false },
    ];
    for (const contact of contacts) {
      const response = await context.request.post(fixture.url + '/api/dashboard/crm', {
        headers: { Origin: fixture.url }, data: { action: 'save', payload: { entity: 'contacts', version: 0, source: 'phone', ...contact } },
      });
      assert.equal(response.status(), 200);
      assert.equal((await response.json()).ok, true);
      assert.match(response.headers()['cache-control'], /no-store/);
    }
    const navigate = async (label, view) => {
      await page.getByRole('navigation', { name: 'أقسام لوحة التحكم' }).getByRole('button', { name: label, exact: true }).click();
      await page.locator(`.studio-view-${view}`).waitFor();
      await settle(page);
    };
    await navigate('جهات الاتصال', 'contacts');

    await t.test('one-minute visible polling pauses for hidden time and resumes exactly once', async () => {
      let before = await counts(page);
      await page.clock.runFor(59999);
      await assertDeltas(page, before, {}, 'No early periodic refresh');
      await page.clock.runFor(1);
      await assertDeltas(page, before, { summary: 1, list: 1 }, 'One visible minute');
      before = await counts(page);
      await visible(page, false);
      await page.clock.fastForward(240000);
      await assertDeltas(page, before, {}, 'Four hidden minutes');
      await visible(page, true);
      await assertDeltas(page, before, { summary: 1, list: 1 }, 'Immediate return refresh');
      before = await counts(page);
      await page.evaluate(() => {
        for (let i = 0; i < 5; i++) {
          document.dispatchEvent(new Event('visibilitychange'));
          window.dispatchEvent(new Event('online'));
        }
      });
      await assertDeltas(page, before, {}, 'Repeated available events');
      await page.clock.runFor(60000);
      await assertDeltas(page, before, { summary: 1, list: 1 }, 'Only one resumed timer');
    });

    await t.test('offline pauses reads, reconnect refreshes once, hidden reconnect waits', async () => {
      let before = await counts(page);
      await context.setOffline(true);
      await eventually(() => page.evaluate(() => !navigator.onLine), 'Browser did not go offline');
      await page.clock.fastForward(240000);
      await assertDeltas(page, before, {}, 'Four offline minutes');
      await context.setOffline(false);
      await eventually(() => page.evaluate(() => navigator.onLine), 'Browser did not reconnect');
      await assertDeltas(page, before, { summary: 1, list: 1 }, 'Visible reconnect');
      await visible(page, false);
      before = await counts(page);
      await context.setOffline(true);
      await context.setOffline(false);
      await page.clock.fastForward(180000);
      await assertDeltas(page, before, {}, 'Hidden reconnect does not poll');
      await visible(page, true);
      await assertDeltas(page, before, { summary: 1, list: 1 }, 'Return after hidden reconnect');
    });

    await t.test('manual refresh and successful save refresh immediately, including an in-flight hidden save', async () => {
      let before = await counts(page);
      await page.getByRole('button', { name: 'تحديث بيانات CRM', exact: true }).click();
      await assertDeltas(page, before, { summary: 1, list: 1 }, 'Manual refresh');
      await page.getByRole('button', { name: 'إضافة جهة اتصال', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('الاسم *', { exact: true }).fill('حفظ خلفي معزول');
      await dialog.getByLabel('رقم الهاتف *', { exact: true }).fill('0500000093');
      await arm(page, { key: 'save', action: 'save' });
      before = await counts(page);
      await dialog.getByRole('button', { name: 'حفظ البيانات', exact: true }).click();
      await held(page, 'save');
      await visible(page, false);
      await release(page, 'save', false);
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.locator('.crm-person').filter({ hasText: 'حفظ خلفي معزول' }).waitFor();
      await assertDeltas(page, before, { save: 1, summary: 1, list: 1 }, 'Hidden save completion');
      before = await counts(page);
      await page.clock.fastForward(180000);
      await assertDeltas(page, before, {}, 'Save does not restart hidden polling');
      await visible(page, true);
      await settle(page);
    });

    await t.test('late successes and failures cannot overwrite a newer filter or search', async () => {
      const filter = page.getByLabel('تصفية الحالة', { exact: true });
      for (const fail of [false, true]) {
        const key = fail ? 'old-filter-error' : 'old-filter-data';
        await arm(page, { key, action: 'list', payload: { entity: 'contacts', status: 'active' }, fail });
        await filter.selectOption('active');
        await held(page, key);
        await filter.selectOption('inactive');
        await page.locator('.crm-person').filter({ hasText: contacts[1].name }).waitFor();
        await release(page, key);
        assert.deepEqual(await page.locator('.crm-person strong').allTextContents(), [contacts[1].name]);
        assert.equal(await page.locator('.crm-records [role="alert"]').count(), 0, key);
      }
      await filter.selectOption('');
      await settle(page);
      await arm(page, { key: 'old-search', action: 'list', payload: { search: 'نشطة' } });
      await page.getByLabel('البحث في السجلات').fill('نشطة');
      await page.clock.runFor(300);
      await held(page, 'old-search');
      await page.getByLabel('البحث في السجلات').fill('مؤرشفة');
      await page.clock.runFor(300);
      await page.locator('.crm-person').filter({ hasText: contacts[1].name }).waitFor();
      await release(page, 'old-search');
      assert.deepEqual(await page.locator('.crm-person strong').allTextContents(), [contacts[1].name]);
    });

    await t.test('all mounted summary, queue and report reads pause and refresh on return', async () => {
      await navigate('تقارير CRM', 'crmreports');
      let before = await counts(page);
      const expected = { summary: 1, conversion_queue: 1, growth_weekly: 1, booking_cost_report: 1, source_report: 1 };
      await page.clock.runFor(60000);
      await assertDeltas(page, before, expected, 'Visible reports minute');
      before = await counts(page);
      await visible(page, false);
      await page.clock.fastForward(240000);
      await assertDeltas(page, before, {}, 'Hidden reports');
      await visible(page, true);
      await assertDeltas(page, before, expected, 'Return updates all mounted reports');
    });

    await t.test('unmount removes listeners and timers; remount has one timer', async () => {
      await page.getByRole('navigation', { name: 'أقسام لوحة التحكم' }).getByRole('button', { name: 'أداء الموقع', exact: true }).click();
      await page.locator('.crm-workspace').waitFor({ state: 'hidden' });
      await settle(page);
      let before = await counts(page);
      await visible(page, false);
      await visible(page, true);
      await page.clock.fastForward(180000);
      await assertDeltas(page, before, {}, 'Unmounted workspace');
      await navigate('جهات الاتصال', 'contacts');
      before = await counts(page);
      await page.clock.runFor(60000);
      await assertDeltas(page, before, { summary: 1, list: 1 }, 'Remounted workspace');
      assert.ok(await page.evaluate(() => window.__crmRefreshTest.requests.every(request => request.cache === 'no-store')));
    });

    assert.deepEqual(errors, []);
    assert.equal(fixture.stats().blockedOutbound, 0);
  } finally {
    await context?.setOffline(false);
    await browser?.close();
    await fixture.close();
  }
});
