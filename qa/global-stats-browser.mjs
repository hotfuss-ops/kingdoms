import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createWorld,view,apply} from '../multiplayer/engine-v36.mjs';
import {mkdirSync} from 'node:fs';
const base='http://127.0.0.1:8787';
mkdirSync('qa-screenshots',{recursive:true});
const browser=await chromium.launch();
const errors=[];
async function open(w,h){
 const page=await browser.newPage({viewport:{width:w,height:h}});
 page.on('pageerror',e=>errors.push(e.message));
 // Static/fixture UI test: never touch production campaign APIs.
 await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"Offline QA"}}'}));
 await page.goto(base,{waitUntil:'domcontentloaded'});
 return page;
}
const fields=['controlledHexes','innovationLevels','goldPerTurn','population','troops'];
async function inspect(page,expected,filename){
 const panel=page.locator('.global-stats-panel');
 await panel.waitFor({state:'visible'});
 const visibleTable=await panel.locator('.global-stats-table').isVisible();
 const visibleCompact=await panel.locator('.global-stats-compact').isVisible();
 assert.notEqual(visibleTable,visibleCompact);
 for(const row of expected){
  for(const field of fields){
   const cell=visibleTable?panel.locator('td[data-realm="'+row.realm+'"][data-stat="'+field+'"]'):panel.locator('.global-realm-row[data-realm="'+row.realm+'"] [data-stat="'+field+'"]');
   const expectedValue=field==='goldPerTurn'?row[field].toLocaleString('en-US',{maximumFractionDigits:2}):Math.floor(row[field]).toLocaleString('en-US');
   assert.equal(await cell.innerText(),expectedValue);
  }
 }
 const fit=await panel.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,table:getComputedStyle(e.querySelector('table')).display,compact:getComputedStyle(e.querySelector('.global-stats-compact')).display}));
 assert.ok(fit.scroll<=fit.width+2,JSON.stringify(fit));
 console.log(filename,JSON.stringify(fit),JSON.stringify(expected));
 await panel.scrollIntoViewIfNeeded();
 await page.screenshot({path:'qa-screenshots/'+filename+'.png'});
}
try{
 for(const [w,h,file] of [[1440,900,'desktop'],[390,844,'mobile']]){
  const page=await open(w,h);
  await page.getByRole('button',{name:/Test Mode/}).click();
  await page.getByRole('button',{name:/3-player map/}).click();
  await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  await page.getByRole('button',{name:'State of the Realm',exact:true}).click();
  let expected=await page.evaluate(()=>localGlobalStats());
  assert.equal(expected.length,3);assert.equal(expected.find(r=>r.realm==='sol').population,5000);
  assert.equal(expected.find(r=>r.realm==='sol').troops,400);
  await inspect(page,expected,file);
  if(file==='desktop'){await page.evaluate(()=>toggleStrategyLayout());await inspect(page,expected,'classic-desktop');}
  await page.close();
 }
 const w=createWorld(Date.now(),1234);
 const original=view(w,'sol',w.processedThrough);
 const page=await open(1440,900);
 await page.evaluate(snapshot=>{window.KingdomsLive.enter(snapshot,async()=>({outcome:{ok:false}}));tab('State of the Realm')},original);
 assert.equal(await page.evaluate(()=>state.site.alder0.troops),0);
 assert.ok(original.globalStats.find(r=>r.realm==='alder').troops>0);
 await inspect(page,original.globalStats,'multiplayer');
 apply(w,'alder','RESEARCH',{key:'mining'},w.processedThrough);
 const next=view(w,'sol',w.processedThrough);
 await page.evaluate(s=>window.KingdomsLive.receive(s),next);
 assert.equal(next.globalStats.find(r=>r.realm==='alder').innovationLevels,2);
 await inspect(page,next.globalStats,'multiplayer-update');
 await page.close();
 assert.deepEqual(errors,[]);
 console.log('State of the Realm desktop, mobile, classic, authoritative multiplayer and live snapshot updates passed');
}finally{await browser.close();}
