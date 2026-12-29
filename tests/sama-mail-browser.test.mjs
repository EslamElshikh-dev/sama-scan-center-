import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { startIsolatedReleaseServer } from './helpers/release-server.mjs';
import { initializeOutbox, outboxStore } from '../lib/sama-mail/outbox-store.mjs';
import { handle } from '../lib/sama-mail/gateway.mjs';
import { savePreview } from '../lib/sama-mail/preview.mjs';

// Exercise the built mail client, real gateway and encrypted summary store.
// No external requests. The simulated verification delay is not a production SLA.
test('Sama Mail paints monitored rows and prepared text, verifies every open and blocks revoked sessions',
  { timeout: 90000 }, async t => {
    process.env.SAMA_RELEASE_TEST='isolated';
    const fixture=await startIsolatedReleaseServer();
    let browser,context;
    try{
      const ticket=randomBytes(32).toString('hex');
      const profile={ok:true,address:'user@example.org',display:'Fixture',expires:Date.now()+120000,mustChange:false};
      const config={gateway:'isolated',accounts:{[profile.address]:'fixture'}};
      const map=new Map(),store={get:async k=>map.get(k),set:async(k,v)=>map.set(k,v),delete:async k=>map.delete(k)};
      const row=(folder,i)=>({folder,id:'9-'+i,subject:folder+' '+i,from:[],to:[],time:Date.now(),unread:i===1,name:'Fixture'});
      const seed=folder=>({items:[row(folder,2),row(folder,1)],unread:1,before:null});
      for(const f of ['inbox','sent','drafts'])assert.ok(await savePreview(config,profile.address,seed(f),store,Date.now(),f,f==='inbox'));
      let active=true;
      const flags=[],misses=[],metrics=[],errors=[];
      const auth=async()=>{await delay(350);return active?profile:{ok:false,code:'credentials'}};
      const execute=async(_person,b)=>{
        if(b.action==='prepare'){
          if(b.folder==='inbox')await delay(1100);
          return {messages:seed(b.folder).items.map(m=>({...m,text:'Prepared '+m.subject,files:[]}))};
        }
        if(b.action==='flag'){flags.push([b.id,b.kind,b.value]);return {}}
        misses.push(b.action);
        throw Error('unexpected provider request');
      };
      browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
      context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
      await context.route('**/*',async route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.origin!==fixture.url)return route.abort();
        if(url.pathname!=='/mail/api')return route.continue();
        const b=request.postDataJSON();
        const req=new Request(url,{method:'POST',headers:{origin:fixture.url,'content-type':'application/json',
          'x-sama-mail':'1',cookie:'__Host-samasc_mail='+ticket},body:JSON.stringify(b)});
        const response=await handle(req,JSON.stringify(config),auth,execute,store);
        if(b.action==='measure'&&response.ok)metrics.push([b.kind,b.ms,b.hit]);
        await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
      });
      const page=await context.newPage();
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(8000);
      const action=(name,kind)=>page.waitForResponse(r=>r.url()===fixture.url+'/mail/api'&&
        r.request().postDataJSON().action===name&&(!kind||r.request().postDataJSON().kind===kind));
      const sync=action('measure','sync'),prepared=action('prepare');
      await page.goto(fixture.url+'/mail');
      await page.getByText('inbox 2',{exact:true}).waitFor();
      await sync;
      const joining=action('measure','read');
      await page.locator('.openrow').first().click();
      await Promise.all([prepared,joining]);
      await page.getByText('Prepared inbox 2',{exact:true}).waitFor();
      assert.deepEqual(misses,[]);
      await page.locator('[data-c="back"]').click();
      assert.deepEqual(flags,[]);
      for(const folder of ['sent','drafts','inbox']){
        const done=action('measure','folder');
        await page.locator('nav [data-id="'+folder+'"]').click();
        await page.getByText(folder+' 2',{exact:true}).waitFor();
        await done;
      }
      for(const index of [0,1]){
        const done=action('measure','read');
        await page.locator('.openrow').nth(index).click();
        await page.getByText('Prepared inbox '+(2-index),{exact:true}).waitFor();
        await done;
        if(!index)assert.deepEqual(flags,[]);
        await page.locator('[data-c="back"]').click();
        await page.locator('.openrow').first().waitFor();
      }
      assert.deepEqual(flags,[['9-1','unread',false]]);
      assert.deepEqual(misses,[]);
      assert.deepEqual(metrics.map(([k,,hit])=>[k,hit]),['sync','read','folder','folder','folder','read','read'].map(k=>[k,true]));
      t.diagnostic('Mail fixture 350ms verification, action-to-paint ms '+JSON.stringify(metrics));
      active=false;
      await page.locator('.openrow').first().click();
      await page.locator('#credentials').waitFor();
      assert.equal(await page.locator('.paper').count(),0);
      assert.deepEqual(errors,[]);
      assert.equal(fixture.stats().blockedOutbound,0);
    }finally{await context?.close();await browser?.close();await fixture.close()}
  });

test('Sent wins an older list race and mobile scheduling preserves formatting in Riyadh time',
 {timeout:90000},async()=>{
  process.env.SAMA_RELEASE_TEST='isolated';
  const fixture=await startIsolatedReleaseServer();
  const ticket=randomBytes(32).toString('hex');
  const profile={ok:true,username:'user',address:'user@example.org',display:'Fixture',expires:Date.now()+120000,mustChange:false};
  const config={gateway:'isolated',accounts:{[profile.address]:'fixture'}};
  const rows=new Map(),errors=[];
  const db={
    async read(k){return rows.get(k)},
    async write(k,text,tag){
      if(rows.get(k)?.etag!==tag)return false;
      rows.set(k,{text,etag:crypto.randomUUID()});return true;
    },
    async remove(k){rows.delete(k)}
  };
  let browser,context,releaseSend,releaseList,observed,at,sent=0,lists=0;
  const pending=new Promise(r=>{releaseSend=r}),old=new Promise(r=>{releaseList=r});
  const firstList=new Promise(r=>{observed=r});
  try{
    await initializeOutbox(config,db);
    const execute=async(_person,b,claim)=>{
      if(b.action==='send'){
        await claim();await pending;sent++;
        return {sent:true,saved:true,rejected:[]};
      }
      if(b.action==='prepare')return {messages:[]};
      if(b.action!=='list')throw Error('unexpected operation');
      const items=[];
      if(b.folder==='sent'){
        if(sent)items.push({folder:'sent',id:'9-1',subject:'Filing test',time:Date.now(),from:[],to:[],name:'Fixture'});
        if(++lists===1){observed();await old}
      }
      return {items,before:null,unread:0};
    };
    browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
    context=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true,
      timezoneId:'America/New_York',reducedMotion:'reduce',serviceWorkers:'block'});
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==fixture.url)return route.abort();
      if(url.pathname!=='/mail/api')return route.continue();
      const b=request.postDataJSON();
      if(b.action==='schedule')at=b.at;
      const req=new Request(url,{method:'POST',headers:{origin:fixture.url,'content-type':'application/json',
        'x-sama-mail':'1',cookie:'__Host-samasc_mail='+ticket},body:JSON.stringify(b)});
      const response=await handle(req,JSON.stringify(config),async()=>profile,execute,null,
        (c,id,reserve)=>outboxStore(c,id,reserve,db));
      await route.fulfill({status:response.status,contentType:response.headers.get('content-type'),body:await response.text()});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/Security Policy/i.test(m.text()))errors.push(m.text())});
    page.on('dialog',d=>d.accept());
    const click=cmd=>page.locator('[data-c="'+cmd+'"]').first().click();
    const fmt=cmd=>page.locator('[data-format="'+cmd+'"]').click();
    const editor=page.locator('#editor');
    const write=async subject=>{
      await click('write');
      await page.locator('input[name=to]').fill('fixture@example.org');
      await page.locator('input[name=subject]').fill(subject);
      await editor.fill('فريق العمل');
    };
    await page.goto(fixture.url+'/mail');
    await write('Filing test');
    await page.locator('#letter button[type=submit]').click();
    await page.locator('nav [data-id=sent]').click();
    await firstList;
    releaseSend();
    await page.getByText('Filing test',{exact:true}).waitFor();
    releaseList();
    await delay(250);
    assert.equal(await page.getByText('Filing test',{exact:true}).count(),1);
    assert.equal(sent,1);assert.equal(lists,2);
    await write('Schedule test');
    await editor.press('Control+a');await fmt('bold');await fmt('italic');await fmt('underline');
    await page.locator('[data-format=fontName]').selectOption('2');
    await page.locator('[data-format=fontSize]').selectOption('5');
    await fmt('color');await fmt('ink2');await fmt('justifyCenter');
    await click('schedule');await page.locator('[data-when=morning]').click();
    const choice=await page.locator('#scheduleTime').inputValue();
    assert.match(choice,/T09:00$/);
    await page.locator('#scheduleForm [type=submit]').click();
    await page.locator('.job').waitFor();
    assert.equal(at,Date.parse(choice+':00+03:00'));
    await click('changeJob');await editor.waitFor();
    const state=await editor.evaluate(e=>window.SamaEditor.read(e));
    assert.deepEqual(state.rich,[[2,0,[['فريق العمل',7,2,5,2]]]]);
    await page.locator('input[name=subject]').fill('Updated test');
    await click('schedule');await page.locator('#scheduleForm [type=submit]').click();
    await page.getByText('Updated test').waitFor();
    await click('cancelJob');
    await page.touchscreen.tap(3,3);
    await page.locator('#modal').waitFor({state:'hidden'});
    assert.equal(await page.locator('.job').count(),1);
    await click('cancelJob');await click('approveChoice');
    await page.locator('.blank').waitFor();
    assert.equal(rows.size,1);assert.equal(sent,1);
    await page.setViewportSize({width:320,height:568});
    await page.locator('nav [data-id=inbox]').click();
    await page.locator('[data-c=filter]').tap();
    const modal=page.locator('#modal');
    await modal.waitFor();
    const bounds=await modal.boundingBox();
    assert.ok(bounds.x>=8&&bounds.y>=8&&bounds.width+bounds.x<=312&&bounds.height+bounds.y<=560);
    await page.touchscreen.tap(3,280);
    await modal.waitFor({state:'hidden'});
    await page.goto(fixture.url+'/mail?preview=1&write=1');
    await page.locator('.formatbar[open] .formatTitle').waitFor();
    await page.locator('.formatTitle').tap();
    assert.ok(await page.locator('.formatControls').isHidden());
    await page.locator('.formatTitle').tap();
    await editor.fill('مسودة تجريبية');
    await click('back');
    await modal.waitFor();
    await page.touchscreen.tap(317,280);
    await modal.waitFor({state:'hidden'});
    assert.equal(await editor.textContent(),'مسودة تجريبية');
    assert.deepEqual(errors,[]);
    assert.equal(fixture.stats().blockedOutbound,0);
  }finally{
    releaseSend();releaseList();
    await context?.close();await browser?.close();await fixture.close();
  }
 });
