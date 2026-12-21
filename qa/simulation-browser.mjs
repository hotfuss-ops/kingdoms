import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev',browser=await chromium.launch();
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(pub+'/api/**',async route=>{const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
  await page.goto(base);await page.getByRole('button',{name:/^Test Mode/}).click();await page.getByRole('button',{name:/^3-player map/}).click();await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  const hidden=await page.evaluate(()=>{const s=sites.find(s=>s.type==='barbarian'&&troopHidden(s));if(!s)throw Error('Missing hidden circle');chooseTarget(s.id);return s.id;});
  assert.match(await page.locator('#mapPopup').textContent(),/Troops unknown/);assert.equal(await page.locator('#garrisonLayer [data-site="'+hidden+'"]').count(),0);
  const original=await page.evaluate(()=>{closeMapPopup();tab('World Map');origin='sol0';rangeOrigin='sol0';target='sol1';amount=30;moveFromMap();const o=marches().find(o=>o.to==='sol1');o.waypoint='sol0';return {id:o.id,end:o.end,site:state.site.sol1.troops};});
  await page.locator('#simulationToggle').click();await page.locator('#simulationPanel').waitFor();
  const baseline=await page.evaluate(()=>JSON.stringify({site:state.site,orders:state.orders,gold:state.gold,offset:state.offset}));
  const startPos=await page.locator('#army-'+original.id).getAttribute('transform');
  const advance=async hours=>{await page.locator('#simulationSlider').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));},hours);await page.waitForFunction(h=>simulation.frame&&Math.abs(simulation.frame.at-simulation.start-h*H)<1,hours);};
  await advance(2);assert.notEqual(await page.locator('#army-'+original.id).getAttribute('transform'),startPos);
  await page.screenshot({path:'qa-screenshots/simulation-'+name+'.png'});
  await advance(5);assert.equal(await page.evaluate(()=>simulation.frame.state.orders.some(o=>o.from==='sol1'&&o.to==='sol0'&&o.n===30)),true);
  await advance(0);assert.equal(await page.evaluate(id=>simulation.frame.state.orders.some(o=>o.id===id),original.id),true);
  assert.equal(await page.evaluate(()=>JSON.stringify({site:state.site,orders:state.orders,gold:state.gold,offset:state.offset})),baseline);
  await page.getByRole('button',{name:'Close simulation',exact:true}).click();
  assert.equal(await page.locator('#simulationPanel').isVisible(),false);assert.equal(await page.evaluate(id=>state.orders.some(o=>o.id===id),original.id),true);
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
