import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { startIsolatedReleaseServer } from './helpers/release-server.mjs';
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
