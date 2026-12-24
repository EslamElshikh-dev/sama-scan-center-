import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startIsolatedReleaseServer } from './helpers/release-server.mjs';

test('mobile/desktop services, contact actions, real browser login and booking stay isolated', { timeout: 120000 }, async t => {
  process.env.SAMA_RELEASE_TEST = 'isolated';
  const fixture = await startIsolatedReleaseServer();
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    // Even browser analytics, maps and external links cannot contact live systems.
    const isolateNetwork = route => new URL(route.request().url()).origin === fixture.url
      ? route.continue() : route.abort();
    await context.route('**/*', isolateNetwork);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const publishedPrices = {
      '/services/mri-riyadh': 599,
      '/services/ultrasound-riyadh': 190,
      '/services/3d-4d-ultrasound-riyadh': 250,
      '/services/doppler-duplex-riyadh': 250,
    };
    const paths = ['/', '/services', '/services/mri-riyadh', '/services/ultrasound-riyadh', '/services/doppler-duplex-riyadh', '/services/3d-4d-ultrasound-riyadh', '/contact'];
    for (const width of [320, 390, 768, 1440]) {
      await t.test(`service and booking pages at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 900 });
        for (const path of paths) {
          const response = await page.goto(fixture.url + path, { waitUntil: 'networkidle' });
          assert.equal(response.status(), 200, path);
          assert.equal(await page.locator('h1').count(), 1, path);
          assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
          if (publishedPrices[path]) {
            const heroPrice = page.locator('section').filter({ has: page.locator('h1') }).locator('[data-service-price]');
            assert.equal(await heroPrice.getAttribute('data-price-amount'), String(publishedPrices[path]), `${path}: correct confirmed price in first section`);
            assert.match(await heroPrice.innerText(), /ريال/);
            assert.match(await heroPrice.innerText(), /نقبل تابي/);
            assert.equal(await heroPrice.locator('img[src="/tabby-badge.svg"]').count(), 1);
            const schemas = (await page.locator('main script[type="application/ld+json"]').allTextContents()).flatMap(text => JSON.parse(text));
            const service = schemas.find(node => node['@type'] === 'Service');
            assert.equal(service.offers.price, publishedPrices[path], `${path}: structured and displayed prices agree`);
            assert.equal(service.offers.priceCurrency, 'SAR');
          }
          const layout = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
          assert.ok(layout.scroll <= layout.width + 1, `${path} overflows at ${width}px: ${layout.scroll}`);
          // Service landings keep one persistent contact action per channel.
          for (const [selector, href] of [['.floating-call, [data-cta$="_mobile_call"]', 'tel:+966559617558'], ['.floating-whatsapp, [data-cta$="_mobile_whatsapp"]', 'https://wa.me/966559617558']]) {
            const action = page.locator(selector).filter({ visible: true });
            assert.equal(await action.count(), 1, `${path}: one persistent contact action per channel`);
            assert.equal(await action.isVisible(), true, `${path}: ${selector}`);
            assert.ok((await action.getAttribute('href')).startsWith(href));
            const rect = await action.boundingBox();
            assert.ok(rect.width >= 44 && rect.height >= 44 && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= 901, `${path}: contact target is clipped`);
          }
          const brokenImages = await page.locator('img').evaluateAll(images => images.filter(img => img.complete && img.naturalWidth === 0).map(img => img.getAttribute('src')));
          assert.deepEqual(brokenImages, [], path);
        }
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(fixture.url);
    await page.locator('.mobile-nav summary').click();
    assert.equal(await page.locator('.mobile-nav').getAttribute('open'), '');
    await page.locator('.mobile-nav nav a[href="/services"]').click();
    await page.waitForURL(fixture.url + '/services');

    await t.test('tagged landing is sent once before the browser address is cleaned', async () => {
      const landing = fixture.url + '/services/ultrasound-riyadh?utm_source=google&utm_medium=cpc&utm_campaign=isolated&gclid=test-click';
      await page.goto(landing, { waitUntil: 'networkidle' });
      assert.equal(new URL(page.url()).search, '?gclid=test-click');
      assert.equal(await page.locator('main img[fetchpriority="high"]').getAttribute('loading'), 'eager');

      const commands = await page.evaluate(() => window.dataLayer.map(command => Array.from(command)));
      assert.ok(commands.some(([command, id, settings]) =>
        command === 'config' && id.startsWith('AW-') && settings.send_page_view === false));
      const ga4 = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID;
      if (ga4) {
        assert.ok(commands.some(([command, id, settings]) =>
          command === 'config' && id === ga4 && settings.send_page_view === false));
        assert.deepEqual(commands.filter(([command, name]) => command === 'event' && name === 'page_view'), [
          ['event', 'page_view', { page_location: landing, send_to: 'analytics' }],
        ]);
      }
    });

    await t.test('booking has usable contact links without JavaScript', async () => {
      const offlineContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
      try {
        await offlineContext.route('**/*', isolateNetwork);
        const offlinePage = await offlineContext.newPage();
        await offlinePage.goto(fixture.url + '/contact?service=ultrasound-riyadh');
        const fallback = offlinePage.locator('.booking-fallback');
        assert.equal(await offlinePage.locator('#booking-form button[type="submit"]').isDisabled(), true);
        assert.equal(await fallback.getByRole('link', { name: 'اتصل بالاستقبال' }).getAttribute('href'), 'tel:+966559617558');
        assert.ok((await fallback.getByRole('link', { name: 'تواصل عبر واتساب' }).getAttribute('href')).startsWith('https://wa.me/966559617558'));
        const fallbackMessage = new URL(await fallback.getByRole('link', { name: 'تواصل عبر واتساب' }).getAttribute('href')).searchParams.get('text');
        assert.match(fallbackMessage, /سونار/);
        assert.match(fallbackMessage, /190 ريال/);
      } finally {
        await offlineContext.close();
      }
    });

    await t.test('service landing contact routes and price answers work without JavaScript', async () => {
      const staticContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
      try {
        await staticContext.route('**/*', isolateNetwork);
        const landing = await staticContext.newPage();
        for (const [slug, service] of [['3d-4d-ultrasound-riyadh', 'سونار 3D و4D'], ['doppler-duplex-riyadh', 'الدوبلر والدوبلكس']]) {
          await landing.goto(`${fixture.url}/services/${slug}`, { waitUntil: 'networkidle' });
          assert.equal(await landing.locator('h1').evaluate(e => getComputedStyle(e).opacity), '1');
          const heroCall = landing.locator(`[data-cta="hero_${slug}_call"]`);
          assert.equal(await heroCall.getAttribute('href'), 'tel:+966559617558');
          assert.equal(await heroCall.isVisible(), true);
          const mobileMessage = new URL(await landing.locator(`[data-cta="service_${slug}_mobile_whatsapp"]`).getAttribute('href')).searchParams.get('text');
          assert.ok(mobileMessage.includes(service));
          assert.ok(mobileMessage.includes('السعر'));
          const contentOrder = await landing.locator('main').evaluate(e => [e.textContent.indexOf('السعر النهائي'), e.textContent.indexOf('تعرف على الفحص')]);
          assert.ok(contentOrder[0] >= 0 && contentOrder[0] < contentOrder[1], 'booking answers precede the educational overview');
          await landing.locator(`a[href="#service-price"]`).click();
          assert.equal(new URL(landing.url()).hash, '#service-price');
          assert.equal(await landing.locator('#service-price').count(), 1);
          const localBooking = landing.locator(`[data-cta="service_${slug}_local_booking"]`);
          assert.equal(await localBooking.getAttribute('href'), `/contact?service=${slug}#booking-form`);
        }
      } finally {
        await staticContext.close();
      }
    });

    await t.test('Tabby details work from the keyboard with no scripts or third-party requests', async () => {
      const staticPage = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
      try {
        await staticPage.route('**/*', isolateNetwork);
        for (const path of ['/services/ultrasound-riyadh', '/en/services/ultrasound-riyadh', '/en/services/mri-riyadh']) {
          await staticPage.goto(fixture.url + path);
          const prices = staticPage.locator('[data-service-price]');
          const english = path.startsWith('/en/');
          assert.equal(await prices.first().getAttribute('data-price-amount'), String(publishedPrices[path.replace(/^\/en/, '')]));
          if (!english) assert.equal(await staticPage.locator('[data-ultrasound-choices] [data-service-price]').count(), 3);
          for (const card of await prices.all()) {
            const summary = card.locator('summary');
            assert.equal(await summary.locator('img').getAttribute('src'), '/tabby-badge.svg');
            await summary.press('Enter');
            assert.match(await card.innerText(), english ? /subject to Tabby/ : /شروط تابي/);
            assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            await summary.press('Space');
            assert.equal(await card.locator('details[open]').count(), 0);
          }
        }
      } finally {
        await staticPage.close();
      }
    });

    await t.test('selected service survives a landing page booking link', async () => {
      for (const [slug, value] of [['3d-4d-ultrasound-riyadh', 'سونار 3D / 4D'], ['doppler-duplex-riyadh', 'دوبلر']]) {
        await page.goto(`${fixture.url}/services/${slug}`);
        await page.locator(`[data-cta="hero_${slug}_booking"]`).click();
        await page.waitForURL(`${fixture.url}/contact?service=${slug}#booking-form`);
        assert.equal(await page.locator('#booking-form [name="service"]').inputValue(), value);
      }
    });

    await t.test('ultrasound choices lead from the named exam to its booking without JavaScript', async () => {
      const choiceContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
      try {
        await choiceContext.route('**/*', isolateNetwork);
        const choicePage = await choiceContext.newPage();
        await choicePage.goto(`${fixture.url}/services/ultrasound-riyadh`);
        assert.match(await choicePage.locator('h1').innerText(), /أشعة تلفزيونية/);
        for (const label of ['سونار البطن أو الحوض', 'سونار متابعة الحمل']) {
          const link = choicePage.getByRole('link', { name: label, exact: true });
          assert.equal(await link.isVisible(), true);
          const destination = new URL(await link.getAttribute('href'));
          assert.equal(destination.origin + destination.pathname, 'https://wa.me/966559617558');
          assert.ok(destination.searchParams.get('text').includes(label));
          assert.doesNotMatch(destination.searchParams.get('text'), /ريال/);
        }
        await choicePage.locator('[data-cta="service_choice_3d-4d-ultrasound-riyadh"]').click();
        await choicePage.waitForURL(`${fixture.url}/services/3d-4d-ultrasound-riyadh`);
        const choices = choicePage.locator('[data-ultrasound-choices]');
        assert.equal(await choices.locator('article').count(), 3);
        assert.match(await choicePage.locator('h1').innerText(), /3D و4D/);
        const price = choicePage.locator('section').filter({ has: choicePage.locator('h1') }).locator('[data-service-price]');
        assert.equal(await price.getAttribute('data-price-amount'), '250');
        await choices.locator('[data-cta="service_choice_3d-4d-ultrasound-riyadh"]').click();
        await choicePage.waitForURL(`${fixture.url}/contact?service=3d-4d-ultrasound-riyadh#booking-form`);
        assert.equal(await choicePage.locator('#booking-form [name="service"]').inputValue(), 'سونار 3D / 4D');
        const fallbackMessage = new URL(await choicePage.locator('[data-cta="booking_fallback_whatsapp"]').getAttribute('href')).searchParams.get('text');
        assert.match(fallbackMessage, /سونار 3D \/ 4D/);
        assert.match(fallbackMessage, /250 ريال/);
      } finally {
        await choiceContext.close();
      }
    });

    await t.test('directory prices and contact links preserve the selected examination', async () => {
      const choices = [
        ['mri-riyadh', 'رنين مغناطيسي', '599'],
        ['ultrasound-riyadh', 'سونار', '190'],
        ['doppler-duplex-riyadh', 'دوبلر', '250'],
        ['3d-4d-ultrasound-riyadh', 'سونار 3D / 4D', '250'],
      ];
      for (const [slug, exam, price] of choices) {
        await page.goto(fixture.url + '/services');
        const card = page.locator(`article[data-service-slug="${slug}"]`);
        assert.equal(await card.locator('[data-service-price]').getAttribute('data-price-amount'), price);
        assert.match(await card.locator('[data-service-price]').innerText(), /نقبل تابي/);
        assert.equal(await card.locator(`[data-cta="directory_${slug}_call"]`).getAttribute('href'), 'tel:+966559617558');
        const message = new URL(await card.locator(`[data-cta="directory_${slug}_whatsapp"]`).getAttribute('href')).searchParams.get('text');
        assert.ok(message.includes(`${price} ريال`));
        await card.locator(`[data-cta="directory_${slug}_booking"]`).click();
        await page.waitForURL(`${fixture.url}/contact?service=${slug}#booking-form`);
        assert.equal(await page.locator('#booking-form [name="service"]').inputValue(), exam);
        assert.equal(await page.locator('#booking-selected-price [data-price-amount]').getAttribute('data-price-amount'), price);
        assert.match(await page.locator('#booking-selected-price').innerText(), /نقبل تابي/);
        for (const selector of ['[data-cta="hero_center_whatsapp"]', '[data-cta="contact_whatsapp"]']) {
          const text = new URL(await page.locator(selector).getAttribute('href')).searchParams.get('text');
          assert.ok(text.includes(`${price} ريال`));
          assert.equal(text, message);
        }
      }
      await page.locator('#booking-form [name="service"]').selectOption('سونار');
      assert.equal(await page.locator('#booking-selected-price [data-price-amount]').getAttribute('data-price-amount'), '190');
      for (const query of ['service=unknown', 'service=mri-riyadh&service=ultrasound-riyadh']) {
        await page.goto(`${fixture.url}/contact?${query}`);
        assert.equal(await page.locator('#booking-form [name="service"]').inputValue(), '');
        assert.equal(await page.locator('.page-hero [data-service-price]').count(), 0);
      }
    });

    await t.test('the optional chat answers price intent and preserves its examination in WhatsApp', async () => {
      const enquiries = [
        ['mri-riyadh', 'كم سعر الرنين؟', '599', 'الرنين المغناطيسي'],
        ['ultrasound-riyadh', 'السعر؟', '190', 'السونار'],
        ['ultrasound-riyadh', 'بكم سونار ٤D؟', '250', 'سونار 3D و4D'],
      ];
      for (const [slug, question, price, exam] of enquiries) {
        await page.goto(`${fixture.url}/services/${slug}`);
        assert.equal(await page.locator('.sana-hint').count(), 0, 'automatic chat hint does not cover landing content');
        assert.equal(await page.locator('.sana-panel').count(), 0);
        await page.getByRole('button', { name: 'اسأل سما، مساعدة سما سكان', exact: true }).click();
        await page.locator('.sana-form input').fill(question);
        await page.getByRole('button', { name: 'إرسال السؤال', exact: true }).click();
        await page.locator('.sana-message-assistant').filter({ hasText: `${price} ريال` }).waitFor();
        const message = new URL(await page.locator('[data-cta="sana_whatsapp"]').getAttribute('href')).searchParams.get('text');
        assert.ok(message.includes(price + ' ريال'));
        assert.ok(message.includes(exam));
        assert.equal(await page.locator('[data-cta="sana_call"]').getAttribute('href'), 'tel:+966559617558');
        await page.getByRole('button', { name: 'إغلاق المحادثة', exact: true }).click();
        assert.equal(await page.locator('.sana-panel').count(), 0);
      }
    });

    await t.test('contact delivery recovers after navigation without repeating Ads; dashboard scopes stay separate', async () => {
      const measurement = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        await measurement.route('**/*', isolateNetwork);
        // The fixture suppresses opening the operating system dialer only.
        // Tracking itself must leave navigation alone (also checked in unit tests).
        await measurement.addInitScript(() => document.addEventListener('click', event => {
          if (event.target.closest?.('a[href^="tel:"],a[href^="https://wa.me/"]')) event.preventDefault();
        }, { capture: true }));
        const screen = await measurement.newPage();
        let firstPayload, releaseFirst;
        const captured = new Promise(resolve => {
          screen.route('**/api/contact-events', route => {
            if (firstPayload) return route.continue();
            firstPayload = route.request().postDataJSON();
            releaseFirst = () => route.fulfill({ status: 503, json: { ok: false, code: 'unavailable' } });
            resolve();
          });
        });
        await screen.goto(fixture.url + '/services/mri-riyadh?utm_source=google&utm_medium=cpc&utm_campaign=sama_search_riyadh_202610');
        await screen.locator('[data-cta="hero_mri-riyadh_call"]').click();
        await captured;
        assert.equal(await screen.locator('[data-cta="hero_mri-riyadh_call"]').getAttribute('href'), 'tel:+966559617558');
        const originalCommands = await screen.evaluate(() => window.dataLayer.map(command => Array.from(command)));
        assert.equal(originalCommands.filter(([command, name]) => command === 'event' && name === 'phone_click').length, 1);
        assert.equal(originalCommands.filter(([command, name]) => command === 'event' && name === 'conversion').length, 1);
        assert.equal((await fixture.db.query('select count(*)::int as count from samascan_crm.contact_events')).rows[0].count, 0, 'contact action and analytics continue while intake is still unresolved');
        await releaseFirst();
        await screen.goto(fixture.url + '/contact');
        await screen.waitForFunction(() => sessionStorage.getItem('samascan-contact-pending-v2') === null);
        const saved = await fixture.db.query('select event_id,occurred_at,time_source from samascan_crm.contact_events where event_id=$1', [firstPayload.event_id]);
        assert.equal(saved.rows.length, 1);
        assert.equal(new Date(saved.rows[0].occurred_at).getTime(), new Date(firstPayload.occurred_at).getTime());
        assert.equal(saved.rows[0].time_source, 'client');
        const afterRetry = await screen.evaluate(() => window.dataLayer.map(command => Array.from(command)));
        assert.equal(afterRetry.filter(([command, name]) => command === 'event' && ['phone_click', 'conversion'].includes(name)).length, 0, 'private event retries cannot replay acquisition events');
        const direct = { ...firstPayload, event_id: crypto.randomUUID(), occurred_at: new Date().toISOString(), attribution: {
          channel: 'direct', source: 'direct', medium: '', campaign: '', content: '', landingPage: '/contact', referrerHost: '',
        } };
        assert.equal((await screen.request.post(fixture.url + '/api/contact-events', { headers: { Origin: fixture.url }, data: direct })).status(), 200);
        await screen.goto(fixture.url + '/dashboard');
        await screen.locator('#admin-username').fill('admin');
        await screen.locator('#admin-password').fill(fixture.password);
        await screen.locator('.admin-login button').click();
        await screen.waitForURL(fixture.url + '/dashboard');
        await screen.goto(fixture.url + '/dashboard?view=overview');
        const overview = screen.getByRole('region', { name: 'قياس التواصل والحجز' });
        const overviewPhone = overview.locator('.metric').filter({ hasText: 'ضغطات اتصال أولي' }).locator('.metric-value');
        await overview.getByText(/آخر قراءة/).waitFor();
        assert.equal(await overviewPhone.innerText(), '2', 'overview reads live clicks across all website sources');
        const inbound = overview.locator('article').filter({ hasText: 'الوارد الموثّق من الاستقبال' });
        assert.match(await inbound.innerText(), /أيام موثّقة 0 من 1/);
        assert.deepEqual(await inbound.locator('strong').allTextContents(), ['—', '—']);
        await overview.getByLabel('نطاق القياس').selectOption('sama_campaign');
        await overview.getByText(/آخر قراءة/).waitFor();
        assert.equal(await overviewPhone.innerText(), '1', 'campaign scope excludes the direct click');
        assert.match(await overview.locator('article').filter({ hasText: 'إنفاق الحملة المحفوظ' }).innerText(), /—/);
        await overview.getByRole('button', { name: 'عرض القياس التفصيلي' }).click();
        await screen.waitForURL(fixture.url + '/dashboard?view=ads');
        await screen.getByRole('heading', { name: 'القياس اليومي المحفوظ', exact: true }).waitFor();
        assert.equal(await screen.getByLabel('نطاق قياس التواصل').inputValue(), 'sama_campaign');
        const phoneCard = screen.locator('.contact-metrics-grid .metric').filter({ hasText: 'ضغطات اتصال أولي' });
        assert.equal(await phoneCard.locator('.metric-value').innerText(), '1');
        const allResponse = screen.waitForResponse(response => {
          if (!response.url().endsWith('/api/dashboard/crm')) return false;
          const body = response.request().postDataJSON();
          return body.action === 'contact_metrics' && body.payload.scope === 'all';
        });
        await screen.getByLabel('نطاق قياس التواصل').selectOption('all');
        assert.equal((await (await allResponse).json()).data.scope, 'all');
        await screen.waitForFunction(() => [...document.querySelectorAll('.contact-metrics-grid .metric')].some(card => card.textContent.includes('ضغطات اتصال أولي') && card.querySelector('.metric-value').textContent === '2'));
        assert.equal(await screen.locator('.contact-metrics-grid .metric').filter({ hasText: 'جلسات بدأت التواصل' }).locator('.metric-value').innerText(), '1');
        assert.doesNotMatch(await screen.locator('.contact-campaign').innerText(), /٥٠ ريال/);

        await fixture.db.exec(`
          insert into samascan_growth.gbp_monthly_metrics(month_start,complete,calls,chat_clicks,directions,website_clicks,views,google_bookings)
          values (date_trunc('month',now() at time zone 'Asia/Riyadh')::date,false,9,2,7,3,42,0);
          insert into samascan_growth.gbp_daily_metrics(day,call_clicks,direction_requests)
          values ((now() at time zone 'Asia/Riyadh')::date - 1,0,4);
        `);
        await screen.goto(fixture.url + '/dashboard?view=google');
        const daily = screen.getByRole('region', { name: 'المؤشرات اليومية للملف التجاري' });
        await daily.getByRole('table').waitFor();
        const yesterdayCells = daily.locator('tbody tr').nth(1).getByRole('cell');
        const format = new Intl.NumberFormat('ar-SA');
        assert.deepEqual((await yesterdayCells.allTextContents()).slice(0, 3), [format.format(0), '—', format.format(4)]);
        await screen.getByLabel('عدد الأيام').selectOption('7');
        await screen.waitForFunction(() => document.querySelectorAll('[aria-label="المؤشرات اليومية للملف التجاري"] tbody tr').length === 7);
        await screen.getByRole('button', { name: 'شهري', exact: true }).click();
        const profile = screen.getByRole('region', { name: 'أداء الملف التجاري على Google' });
        await profile.getByText(/قراءة شهرية جزئية/).waitFor();
        const profileCalls = profile.locator('article').filter({ hasText: 'ضغطات الاتصال' }).locator('.metric-value');
        assert.equal(await profileCalls.innerText(), new Intl.NumberFormat('ar-SA').format(9));
        await screen.getByRole('region', { name: 'الطلبات في CRM' }).getByText('طلبات من الملف التجاري', { exact: true }).waitFor();
      } finally { await measurement.close(); }
    });

    // Real browser form -> Next -> original Edge handler -> disposable SQL.
    await page.goto(fixture.url + '/contact');
    const footer = page.locator('.site-footer');
    const showMap = footer.getByRole('button', { name: 'عرض الخريطة' });
    assert.equal(await footer.locator('iframe').count(), 0);
    assert.ok((await footer.getByRole('link', { name: 'افتح الاتجاهات' }).getAttribute('href')).startsWith('https://www.google.com/maps/'));
    await showMap.click();
    await footer.locator('iframe').waitFor({ state: 'attached' });
    assert.equal(await footer.getByRole('button', { name: 'إخفاء الخريطة' }).getAttribute('aria-expanded'), 'true');

    await page.locator('#booking-form [name="name"]').fill('طلب متصفح معزول');
    await page.locator('#booking-form [name="phone"]').fill('0500000079');
    await page.locator('#booking-form [name="service"]').selectOption('سونار');
    const preferred = new Date(Date.now() + 86400000);
    if (preferred.getUTCDay() === 5) preferred.setUTCDate(preferred.getUTCDate() + 1);
    await page.getByLabel('الموعد المفضل', { exact: true }).selectOption('preferred');
    await page.locator('#booking-form [name="date"]').fill(preferred.toISOString().slice(0, 10));
    await page.locator('#booking-form [name="period"]').selectOption('evening');
    await page.locator('#booking-form [name="consent"]').check();
    await page.route('**/api/booking', route => route.fulfill({ status: 503, json: { ok: false, code: 'unavailable' } }), { times: 1 });
    await page.getByRole('button', { name: 'إرسال طلب الحجز', exact: true }).click();
    await page.locator('.booking-error').waitFor();
    await page.locator('.booking-fallback [data-cta="booking_error_call"]').waitFor();
    await page.locator('.booking-fallback [data-cta="booking_fallback_whatsapp"]').waitFor();
    const retryMessage = new URL(await page.locator('[data-cta="booking_fallback_whatsapp"]').getAttribute('href')).searchParams.get('text');
    assert.match(retryMessage, /سونار/);
    assert.match(retryMessage, /190 ريال/);
    await page.getByRole('button', { name: 'إرسال طلب الحجز', exact: true }).click();
    await page.getByRole('heading', { name: 'وصل طلبك إلى الاستقبال' }).waitFor();
    const records = await fixture.db.query('select count(*)::int as count from samascan_crm.inquiries');
    assert.equal(records.rows[0].count, 1);

    await t.test('earliest request reaches reception without selecting or reserving a time', async () => {
      await page.goto(fixture.url + '/contact?service=mri-riyadh#booking-form');
      const form = page.locator('#booking-form');
      assert.equal(await form.locator('[name="schedule_preference"]').inputValue(), 'earliest');
      assert.equal(await form.locator('[name="date"], [name="period"]').count(), 0);
      await form.locator('[name="name"]').fill('موعد مرن معزول');
      await form.locator('[name="phone"]').fill('0500000084');
      await form.locator('[name="consent"]').check();
      await form.getByRole('button', { name: 'إرسال طلب الحجز' }).click();
      await page.getByRole('heading', { name: 'وصل طلبك إلى الاستقبال' }).waitFor();
      const saved = await fixture.db.query("select count(*)::int as n from samascan_crm.inquiries where exam='رنين مغناطيسي' and requested_date is null and requested_period is null and stage='new'");
      assert.equal(saved.rows[0].n, 1);
    });

    await page.goto(fixture.url + '/dashboard');
    await page.locator('#admin-username').fill('release_reception');
    await page.locator('#admin-password').fill(fixture.password);
    await page.locator('.admin-login button').click();
    await page.waitForURL(fixture.url + '/dashboard');
    await page.locator('.admin-login').waitFor({ state: 'hidden' });
    const session = (await context.cookies()).find(cookie => cookie.name === '__Host-sama_admin');
    assert.ok(session?.httpOnly && session.secure && session.sameSite === 'Lax');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.admin-login').count(), 0);
    await fixture.expire('release_reception');
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#admin-password').waitFor();
    assert.deepEqual(errors, []);
    assert.equal(fixture.stats().blockedOutbound, 0);
    await context.close();
  } finally {
    await browser?.close();
    await fixture.close();
  }
});
