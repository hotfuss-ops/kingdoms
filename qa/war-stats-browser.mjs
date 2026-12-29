import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createWorld,view} from '../multiplayer/engine-v36.mjs';
import {mkdirSync} from 'node:fs';
import {warChroniclesFor} from '../multiplayer/war-chronicles.mjs';
mkdirSync('qa-screenshots',{recursive:true});
const browser=await chromium.launch();
const errors=[];
try{
 for(const [width,height,file] of [[1440,900,'desktop'],[390,844,'mobile'],[320,700,'small-mobile']]){
  const page=await browser.newPage({viewport:{width,height}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
  await page.goto('http://127.0.0.1:8787',{waitUntil:'domcontentloaded'});
  const w=createWorld(Date.now(),1234,{},19),keys=Object.keys(w.realms);
  w.warStats=globalThis.KingdomsGlobalStats.emptyWarStats(keys,true);
  globalThis.KingdomsGlobalStats.addWarBattle(w.warStats,'sol',keys[1],35,1240);
  globalThis.KingdomsGlobalStats.addWarBattle(w.warStats,'sol',keys[2],445,80);
  const snapshot=view(w,'sol',w.processedThrough);
  await page.evaluate(s=>{window.KingdomsLive.enter(s,async()=>({outcome:{ok:false}}));tab('State of the Realm')},snapshot);
  await page.getByRole('button',{name:'War Casualties',exact:true}).click();
  const panel=page.locator('.war-stats-panel'),sol=panel.locator('[data-war-realm="sol"]');
  assert.equal(await panel.locator('.war-summary-row').count(),8);assert.equal(await sol.locator('[data-war-stat="kills"]').innerText(),'1,320');
  assert.equal(await sol.locator('[data-war-stat="losses"]').innerText(),'480');
  await sol.click();assert.equal(await panel.locator('.war-opponent-row').count(),7);
  assert.equal(await panel.locator('[data-war-opponent="'+keys[1]+'"] [data-war-stat="kills"]').innerText(),'1,240');
  assert.equal(await panel.locator('[data-war-opponent="'+keys[1]+'"] [data-war-stat="losses"]').innerText(),'35');
  assert.match(await panel.locator('.war-note').innerText(),/incomplete/);
  const size=await panel.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));assert.ok(size.scroll<=size.width+2,JSON.stringify(size));
  await page.screenshot({path:'qa-screenshots/war-status-'+file+'.png'});
  w.warStats.kills.sol[keys[1]]+=1;w.revision++;
  await page.evaluate(s=>window.KingdomsLive.receive(s),view(w,'sol',w.processedThrough));
  assert.equal(await sol.locator('[data-war-stat="kills"]').innerText(),'1,321');
  assert.equal(await panel.locator('.war-opponent-row').count(),7);
  await panel.locator('[data-war-realm="'+keys[1]+'"]').click();assert.equal(await panel.locator('.war-opponents').count(),1);
  await page.getByRole('button',{name:'Overview',exact:true}).click();assert.ok(await page.locator('.global-stats-panel').isVisible());
  await page.getByRole('button',{name:'Chronicles of War',exact:true}).click();
  const chronicles=page.locator('.war-chronicles');
  assert.match(await chronicles.innerText(),/No chronicles/);
  const entries=warChroniclesFor({status:'running',campaignName:'FEMBOY 5P INVITATIONAL',mapVersion:17,players:Array(5),startedAt:Date.parse('2026-12-22T10:00:00Z')});
  w.revision++;
  await page.evaluate(s=>window.KingdomsLive.receive(s),{...view(w,'sol',w.processedThrough),warChronicles:entries});
  assert.equal(await chronicles.locator('article').count(),5);
  assert.match(await chronicles.innerText(),/The Blackwater Massacre/);
  assert.match(await chronicles.innerText(),/727 warriors/);
  assert.equal(await chronicles.locator('time').first().getAttribute('datetime'),'2026-12-25');
  for(const selector of ['.war-chronicles','.war-stats-nav']){
   const size=await page.locator(selector).evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));assert.ok(size.scroll<=size.width+2,JSON.stringify(size));
  }
  await page.screenshot({path:'qa-screenshots/war-chronicles-'+file+'.png'});
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('War Casualties eight-player desktop/mobile, expansion, history warning and projection update passed');
}finally{await browser.close();}
