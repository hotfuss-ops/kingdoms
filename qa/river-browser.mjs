import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev',browser=await chromium.launch();
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(pub+'/api/**',async route=>{const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
  await page.goto(base);await page.getByRole('button',{name:/^Test Mode/}).click();await page.getByRole('button',{name:/^3-player map/}).click();
  await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  const x=await page.evaluate(()=>{
   const rivers=hexes.filter(KingdomsV36.isRiver),h=hexBy.h18_8;
   if(!KingdomsV36.isRiver(h))throw Error('Missing registered painted river');
   const r=routeData([h.neighbors[0],h.id]);chooseTarget(h.site);return {count:rivers.length,allCosts:rivers.every(h=>travelHours(h)===3),cost:r.hours,tooltip:document.getElementById('hex-'+h.id).querySelector('title').textContent};
  });
  assert.equal(x.count,58);assert.equal(x.allCosts,true);assert.equal(x.cost,3);assert.match(x.tooltip,/river · 3h/);
  assert.match(await page.locator('#mapPopup').innerText(),/river · 3h per hex/);
  await page.screenshot({path:'qa-screenshots/river-'+name+'.png'});
  await page.evaluate(()=>tab('Game Overview'));assert.match(await page.locator('.game-overview').innerText(),/rivers 3 hours/);
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
