import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
import {createWorld,view} from '../multiplayer/engine-v36.mjs';
const base='http://127.0.0.1:8787';
mkdirSync('qa-screenshots',{recursive:true});
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
const errors=[];
async function open(w,h){
 const page=await browser.newPage({viewport:{width:w,height:h}});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"Offline QA"}}'}));
 await page.goto(base,{waitUntil:'domcontentloaded'});
 return page;
}
async function start(page,n){
 await page.getByRole('button',{name:/Test Mode/}).click();
 if(n===6)await page.evaluate(()=>startTest(3));else await page.getByRole('button',{name:new RegExp(n+'-player map')}).click();
 await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
}
async function verify(page,n){
 let result=await page.evaluate(()=>({version:mapVersion,sites:sites.length,hexes:hexes.length,regions:Object.keys(regions).length,realms:[...playerRealms],stats:localGlobalStats(),siteCount:Object.keys(state.site).length,food:economy().food,source:currentTerrainArt()}));
 assert.equal(result.version,n===6?3:2);assert.equal(result.hexes,n===6?1826:912);assert.equal(result.sites,result.hexes);assert.equal(result.siteCount,result.hexes);
 assert.equal(result.regions,n===6?24:12);assert.equal(result.realms.length,n);assert.equal(result.food,600);
 for(const row of result.stats)assert.deepEqual([row.controlledHexes,row.innovationLevels,row.goldPerTurn,row.population,row.troops],[100,0,35,5000,400]);
 assert.equal(result.source,'assets/map.jpg');
 assert.ok(await page.locator('#persistentMap svg image[href="assets/map.jpg"]').count()>=2,'Original illustrated map art must be rendered below both hex grids');
 console.log('Initial map',n,JSON.stringify(result));
}
async function viewFit(page,filename){
 await page.evaluate(()=>{if(!chronicleCollapsed)toggleChronicle();mapFit()});
 await page.screenshot({path:'qa-screenshots/'+filename+'.png'});
}
async function stats(page,filename){
 await page.getByRole('button',{name:'State of the Realm',exact:true}).click();
 const panel=page.locator('.global-stats-panel');await panel.waitFor({state:'visible'});
 const visibleTable=await panel.locator('.global-stats-table').isVisible();
 const visibleCompact=await panel.locator('.global-stats-compact').isVisible();assert.notEqual(visibleTable,visibleCompact);
 const fit=await panel.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,compact:getComputedStyle(e.querySelector('.global-stats-compact')).display}));
 assert.ok(fit.scroll<=fit.width+2,JSON.stringify(fit));
 const rows=visibleCompact?panel.locator('.global-realm-row'):panel.locator('thead th[data-realm]');
 assert.equal(await rows.count(),6);
 await panel.scrollIntoViewIfNeeded();await page.screenshot({path:'qa-screenshots/'+filename+'.png'});
}
try{
 const page=await open(1440,900);
 await page.getByRole('button',{name:/Test Mode/}).click();
 await page.screenshot({path:'qa-screenshots/test-selector.png'});
 await page.evaluate(()=>startTest(3));
 await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
 await verify(page,6);
 await viewFit(page,'six-map-desktop');
 await stats(page,'six-global-stats');
 // Save/export/import, growth, research, army paths, reset, map switching test.
 const before=await page.evaluate(()=>activeTestSave.id);
 const growth=await page.evaluate(()=>{
  const origin=sites.find(s=>s.id==='sol0'),to=sites.find(s=>s.r==='sol'&&s.type!=='land'&&s.id!=='sol0'&&route('sol0',s.id));
  if(!origin||!to||!route(origin.id,to.id))throw Error('No reachable starting location');
  upgradeInnovation('mining');build('sol0','barracks');advance(24);advance(1);
  const v=TestSaves.get(localStorage,activeTestSave.id);
  TestSaves.check(v,KingdomsSix.sites.map(s=>s.id),Object.keys(KingdomsSix.regions),Object.keys(buildings),Object.keys(KingdomsSix.rules),Object.keys(DEFAULT_FORMULAS),KingdomsSix.rules);
  return {pop:totalPop(),research:state.research.mining,barracks:state.site.sol0.b.barracks,hexes:hexes.length,rivals:localGlobalStats().length,save:v.state.mapVersion};
 });
 console.log('Progressed map',JSON.stringify(growth));
 assert.ok(growth.pop>5000);assert.equal(growth.research,1);assert.equal(growth.barracks,2);assert.equal(growth.hexes,1826);assert.equal(growth.rivals,6);assert.equal(growth.save,3);
 const exported=await page.evaluate(()=>JSON.stringify(TestSaves.get(localStorage,activeTestSave.id)));
 await page.evaluate(()=>openMainMenu());
 await start(page,3);await verify(page,3);
 await page.evaluate(()=>openMainMenu());
 await page.getByRole('button',{name:/Continue Choose/}).click();
 await page.locator('#importSave').setInputFiles({name:'six-save.json',mimeType:'application/json',buffer:Buffer.from(exported)});
 await page.waitForFunction(()=>document.getElementById('menuStatus').textContent.includes('Save imported'));
 const saveRows=page.locator('.save-row');
 assert.equal(await saveRows.count(),3);
 await page.evaluate(id=>resumeTest(id),before);
 assert.equal(await page.evaluate(()=>mapVersion),3);
 assert.equal(await page.evaluate(()=>state.research.mining),1);
 page.once('dialog',d=>d.accept());await page.evaluate(()=>resetDemo());await verify(page,6);
 // Classic layout test on the 6-player map.
 await page.evaluate(()=>toggleStrategyLayout());
 await stats(page,'six-stats-classic');
 await page.evaluate(()=>openMainMenu());
 // An authenticated fixture from the existing three-player engine must restore the correct map/players.
 const original=view(createWorld(Date.now(),1234),'sol',Date.now());
 await page.evaluate(snapshot=>{window.KingdomsLive.enter(snapshot,async()=>({outcome:{ok:false}}))},original);
 assert.equal(await page.evaluate(()=>mapVersion),2);
 assert.deepEqual(await page.evaluate(()=>[...playerRealms]),['sol','alder','frost']);
 assert.equal(await page.evaluate(()=>state.site.alder0.troops),0);
 await page.close();
 const mobile=await open(390,844);
 await start(mobile,6);await verify(mobile,6);
 await mobile.screenshot({path:'qa-screenshots/six-map-mobile.png'});
 await mobile.getByRole('button',{name:'Fit',exact:true}).click();
 const dimensions=await mobile.evaluate(()=>({map:mapWrap().querySelector('.interactive-stage').clientWidth,viewport:mapWrap().clientWidth,zoom:zoomScale}));
 assert.ok(dimensions.map<=dimensions.viewport+2&&dimensions.zoom<1,JSON.stringify(dimensions));
 await mobile.screenshot({path:'qa-screenshots/six-map-mobile-fit.png'});
 await stats(mobile,'six-stats-mobile');
 await mobile.close();
 assert.deepEqual(errors,[]);
 console.log('Six-player Test Mode selector, map, stats, progression, save/import/reset, classic, mobile, 3-player and existing multiplayer projection passed.');
}finally{await browser.close();}
