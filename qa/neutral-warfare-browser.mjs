import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as E from '../multiplayer/engine-v36.mjs';
import {ProjectionCache} from '../multiplayer/sync.mjs';
import {villageFixture} from './neutral-warfare-fixture.mjs';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev',browser=await chromium.launch();
const health=await (await fetch(base+'/api/health')).json();assert.equal(health.neutralWarfareStart,1);assert.equal(health.neutralWarfareIntervalHours,24);
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const now=Date.now(),{w,from,to}=villageFixture(17,now),cache=new ProjectionCache();
  // Age the isolated fixture clock to day 3 without advancing unrelated economies.
  w.start=now-48*E.H;
  const snapshot=t=>({...cache.current(w,'sol',t,E.view).state,revision:w.revision,serverNow:t});
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.route(pub+'/api/**',async route=>{
   const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;
   const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});
  });
  await page.exposeFunction('qaDispatch',(kind,payload)=>{
   try{E.apply(w,'sol',kind,payload,now);return {outcome:{ok:true},state:snapshot(now)};}catch(e){return {outcome:{ok:false,message:e.message},state:snapshot(now)};}
  });
  await page.goto(base);await page.evaluate(s=>KingdomsLive.enter(s,(kind,p)=>window.qaDispatch(kind,p)),snapshot(now));
  await page.evaluate(([from,to])=>{tab('World Map');chooseTarget(from);selectArmyOrigin(from);chooseTarget(to);},[from.id,to.id]);
  await page.locator('#popupTroops').fill('115');
  const preview=page.locator('#movePreview');assert.match(await preview.innerText(),/Neutral Warfare Lv. 3 at arrival/);
  assert.equal(await preview.locator('.battle-victor-summary b').innerText(),'43');
  const losses=preview.locator('.battle-loss').first();assert.deepEqual(await losses.locator('b').allInnerTexts(),['90','72']);
  await page.screenshot({path:'qa-screenshots/neutral-warfare-'+name+'.png'});
  await page.locator('#moveConfirm').click();await page.waitForFunction(()=>state.orders.some(o=>o.type==='march'));
  const order=w.orders.find(o=>o.type==='march');assert.equal(order.n,115);
  const f=E.view(w,'sol',now).orders.find(o=>o.id===order.id).forecast;assert.deepEqual([f.as,f.ds],[43,0]);
  E.advance(w,order.end);const b=w.realms.sol.reports.find(r=>r.battle?.site===to.id).battle;assert.deepEqual([b.al,b.as,b.dl],[72,43,90]);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('V68 day-3 desktop/mobile preview, committed forecast and actual engine battle agree: 43 survivors.');
}finally{await browser.close();}
