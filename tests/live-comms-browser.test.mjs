import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startIsolatedReleaseServer } from './helpers/release-server.mjs';

test('phone integration setup keeps unconnected counts unknown, shows pairing instructions once and permits admin revocation', {timeout:90000}, async()=>{
  process.env.SAMA_RELEASE_TEST='isolated';
  const fixture=await startIsolatedReleaseServer();
  let browser,context;
  try{
    browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
    context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    await context.route('**/*',route=>new URL(route.request().url()).origin===fixture.url?route.continue():route.abort());
    const page=await context.newPage(); const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(fixture.url+'/dashboard');
    await page.locator('#admin-username').fill('admin');
    await page.locator('#admin-password').fill(fixture.password);
    await page.locator('.admin-login button').click();
    await page.locator('.admin-login').waitFor({state:'hidden'});
    const calls=page.getByRole('button',{name:'فتح تقرير المكالمات'});
    await calls.click();
    await page.waitForURL('**/dashboard?view=livecomms');
    assert.equal(await calls.getAttribute('aria-current'),'page');
    await page.locator('.live-comms-channel').first().waitFor();
    assert.equal(await page.locator('.live-comms-pill').filter({hasText:'غير مربوط'}).count(),2);
    assert.deepEqual(await page.locator('.live-comms-metrics .metric strong').allTextContents(),['—','—','—','—']);
    await page.locator('.live-comms-actions>div').first().getByRole('button',{name:'إعداد وصلة جديدة'}).click();
    assert.equal(await page.getByRole('button',{name:'إنشاء بيانات الربط'}).isEnabled(),false);
    await page.locator('.live-comms-check input').check();
    await page.getByRole('button',{name:'إنشاء بيانات الربط'}).click();
    await page.getByRole('heading',{name:'أكمل ربط الجوال من Automate'}).waitFor();
    const endpoint=await page.locator('.live-comms-copy code').first().textContent();
    const auth=await page.locator('.live-comms-copy code').nth(1).textContent();
    assert.match(endpoint,/samascan-live-comms\/calls\/[a-f0-9-]{36}$/);
    assert.match(auth,/Bearer [a-f0-9]{64}/);
    await page.getByRole('button',{name:'إخفاء بيانات الربط'}).click();
    await page.locator('.live-comms-pill').filter({hasText:'بانتظار أول مزامنة'}).waitFor();
    assert.deepEqual(await page.locator('.live-comms-metrics .metric strong').allTextContents(),['—','—','—','—']);
    await page.reload();
    await page.locator('.live-comms-pill').filter({hasText:'بانتظار أول مزامنة'}).waitFor();
    assert.equal(await page.locator('.live-comms-instructions').count(),0);
    await page.setViewportSize({width:390,height:844});
    for(const width of [360,390,1440]){
      await page.setViewportSize({width,height:844});
      const phone=await calls.boundingBox();
      const bell=await page.locator('.notification-trigger').boundingBox();
      assert.ok(phone && bell && phone.x>=0 && phone.x+phone.width<=width && phone.x>=bell.x+bell.width-1);
      assert.ok(Math.abs(phone.y-bell.y)<8);
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'أمس',exact:true}).click();
    await page.locator('.sama-call-stat[data-measure="answerRate"]').waitFor();
    assert.equal(await page.locator('.sama-call-stat').count(),5);
    await page.getByRole('button',{name:'آخر 7 أيام'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.live-comms table tbody tr').length===7);
    assert.deepEqual(await page.locator('.live-comms-metrics .metric strong').allTextContents(),['—','—','—','—']);
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'إيقاف الوصلة'}).click();
    await page.locator('.live-comms-pill').filter({hasText:'متوقف'}).waitFor();
    assert.equal(errors.length,0,errors.join('\n'));
    assert.equal(fixture.stats().blockedOutbound,0);
    assert.equal((await fixture.db.query('select count(*)::int as n from samascan_crm.live_comm_events')).rows[0].n,0);
  }finally{await context?.close();await browser?.close();await fixture.close();}
});
