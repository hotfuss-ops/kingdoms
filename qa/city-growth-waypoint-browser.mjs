import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev',browser=await chromium.launch();
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(pub+'/api/**',async route=>{const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
  await page.goto(base);
  await page.getByRole('button',{name:/^Test Mode/}).click();await page.getByRole('button',{name:/^3-player map/}).click();
  await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  await page.evaluate(()=>tab('Kingdom'));
  const city=page.locator('.citycard[data-city="sol0"]');
  assert.match(await city.locator('.city-growth-rate').innerText(),/\d+(\.\d+)?%\/day/);
  await city.locator('summary').click();
  await city.locator('.cityrow').filter({hasText:'Granary'}).getByRole('button',{name:'Build',exact:true}).click();
  const preview=page.locator('#buildConfirmGrowth');
  assert.match(await preview.innerText(),/Expected daily city growth[\s\S]*% → [\s\S]*%[\s\S]*citizens\/day/);
  const rates=await preview.locator('.growth-preview>div').innerText();const [a,b]=rates.split('→').map(parseFloat);assert.ok(b>a);
  await page.screenshot({path:'qa-screenshots/granary-preview-'+name+'.png'});
  await page.locator('#buildConfirmModal').getByRole('button',{name:'Cancel'}).click();
  await page.evaluate(()=>{tab('World Map');origin='sol0';rangeOrigin='sol0';target='sol1';amount=30;moveFromMap();tab('Army');});
  await page.getByRole('button',{name:/Add waypoint/}).first().click();
  const modal=page.locator('#armyInfoModal');await modal.locator('#waypointTarget').selectOption('sol0');
  await modal.getByRole('button',{name:'Queue waypoint'}).click();
  await modal.getByRole('button',{name:'Change waypoint'}).waitFor();
  assert.match(await modal.locator('.waypoint-route').innerText(),/→/);
  assert.match(await page.locator('#orders').textContent(),/Sunfield → Solgard/);
  await page.screenshot({path:'qa-screenshots/waypoint-'+name+'.png'});
  await modal.getByRole('button',{name:'Remove'}).click();
  await modal.getByRole('button',{name:'Queue waypoint'}).waitFor();
  assert.equal(await page.evaluate(()=>marches().some(o=>o.waypoint)),false);
  assert.doesNotMatch(await page.locator('#orders').textContent(),/Sunfield → Solgard/);
  await modal.locator('#waypointTarget').selectOption('sol0');await modal.getByRole('button',{name:'Queue waypoint'}).click();
  await modal.getByRole('button',{name:'Change waypoint'}).waitFor();
  await modal.getByRole('button',{name:'Close army information'}).click();
  await page.evaluate(()=>{const o=marches().find(o=>o.waypoint);const skip=o.end-world();state.offset+=Math.max(0,skip);process();render();update();});
  assert.equal(await page.evaluate(()=>marches().some(o=>o.from==='sol1'&&o.to==='sol0'&&o.n===30&&!o.waypoint)),true);
  await page.evaluate(()=>tab('Game Overview'));
  assert.match(await page.locator('#content').innerText(),/Half of the kingdom’s growth/);
  assert.match(await page.locator('#content').innerText(),/queue one more destination/);
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
