import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev',browser=await chromium.launch();
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(pub+'/api/**',async route=>{const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
  await page.goto(base);
  await page.getByRole('button',{name:/^Test Mode/}).click();
  await page.locator('#testVictoryTarget').selectOption('1000');
  await page.getByRole('button',{name:/^5-player map/}).click();
  await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  assert.deepEqual(await page.evaluate(()=>({version:mapVersion,target:state.victoryTarget,number:sites.filter(s=>s.type==='barbarian').length})),{version:17,target:1000,number:15});
  assert.ok((await page.request.get(base+'/assets/circle-power.webp')).ok());
  assert.ok((await page.request.get(base+'/assets/monster-atlas.webp')).ok());
  await page.evaluate(()=>{const s=sites.find(s=>s.type==='barbarian');chooseTarget(s.id)});
  await page.waitForTimeout(500);
  assert.match(await page.locator('#mapPopup').innerText(),/Monster group/);
  assert.match(await page.locator('#victoryStatus').innerText(),/1,000 VP/);
  await page.screenshot({path:'qa-screenshots/circle-'+name+'.png'});
  await page.evaluate(()=>tab('Global Stats'));assert.match(await page.locator('.global-stats-panel').innerText(),/Victory points/);
  await page.screenshot({path:'qa-screenshots/vp-'+name+'.png'});
  await page.evaluate(()=>tab('Game Overview'));assert.match(await page.locator('.game-overview').innerText(),/Dragon/);
  const win=await page.evaluate(()=>{const s=sites.find(s=>s.type==='barbarian'),a=state.site[s.id];a.owner=myRealm;delete a.monsters;a.def=0;a.troops=20;state.vp[myRealm]=999;process(state.nextTick);update();return {score:state.vp[myRealm],winner:state.victory.winners[0]};});
  assert.deepEqual(win,{score:1000,winner:'sol'});
  assert.match(await page.locator('#victoryStatus').innerText(),/Campaign complete/);
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
