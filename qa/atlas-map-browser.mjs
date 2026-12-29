import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
import {createWorld,view} from '../multiplayer/engine-v36.mjs';
mkdirSync('qa-screenshots',{recursive:true});
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}),errors=[];
async function open(w,h){
 const p=await browser.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"Offline QA"}}'}));
 await p.goto('http://127.0.0.1:8787',{waitUntil:'domcontentloaded'});return p;
}
async function start(p,n){
 await p.getByRole('button',{name:/Test Mode/}).click();
 await p.getByRole('button',{name:new RegExp(n+'-player map')}).click();
 await p.waitForFunction(()=>!document.getElementById('gameShell').hidden);
}
async function verify(p,n,v,count){
 const d=await p.evaluate(()=>({version:mapVersion,sites:sites.length,hexes:hexes.length,regions:Object.keys(regions).length,realms:[...playerRealms],stats:localGlobalStats(),siteCount:Object.keys(state.site).length,food:economy().food,source:currentTerrainArt(),last:state.research.mining}));
 assert.equal(d.version,v);assert.equal(d.hexes,count);assert.equal(d.sites,count);assert.equal(d.siteCount,count);assert.equal(d.regions,({5:20,6:22,8:28})[n]);assert.equal(d.realms.length,n);assert.equal(d.food,600);
 for(const row of d.stats)assert.deepEqual([row.controlledHexes,row.innovationLevels,row.goldPerTurn,row.population,row.troops],[100,0,35,5000,400]);
 assert.equal(d.source,'assets/map-atlas-'+n+'.webp');assert.ok(await p.locator('#persistentMap svg image[href="'+d.source+'"]').count()>=2);assert.ok(await p.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return img.naturalWidth>1000&&img.naturalHeight>750;},d.source));
 console.log('verified map',n,'version',v,'hexes',count);
}
async function fit(p,n,suffix){
 await p.evaluate(()=>{if(!chronicleCollapsed)toggleChronicle();mapFit()});
 const dim=await p.evaluate(()=>({map:mapWrap().querySelector('.interactive-stage').clientWidth,viewport:mapWrap().clientWidth,zoom:zoomScale}));
 assert.ok(dim.map<=dim.viewport+2&&dim.zoom<1,JSON.stringify(dim));
 await p.screenshot({path:'qa-screenshots/atlas-'+n+'-map-'+suffix+'.png'});
}
async function stats(p,n,suffix){
 await p.getByRole('button',{name:'State of the Realm',exact:true}).click();
 const panel=p.locator('.global-stats-panel');await panel.waitFor({state:'visible'});
 const visibleTable=await panel.locator('.global-stats-table').isVisible(),visibleCompact=await panel.locator('.global-stats-compact').isVisible();
 assert.notEqual(visibleTable,visibleCompact);
 const fit=await panel.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));
 assert.ok(fit.scroll<=fit.width+2,JSON.stringify(fit));
 assert.equal(await (visibleCompact?panel.locator('.global-realm-row'):panel.locator('thead th[data-realm]')).count(),n);
 await p.screenshot({path:'qa-screenshots/atlas-'+n+'-stats-'+suffix+'.png'});
}
try{
 const p=await open(1440,900);
 for(const [n,v,count] of [[5,6,1537],[6,7,1826],[8,8,2460]]){
  await start(p,n);await verify(p,n,v,count);await fit(p,n,'desktop');await stats(p,n,'desktop');
  const progressed=await p.evaluate(()=>{
   upgradeInnovation('mining');build('sol0','barracks');advance(24);advance(1);
   const v=TestSaves.get(localStorage,activeTestSave.id),m=mapForVersion(mapVersion);
   TestSaves.check(v,m.sites.map(s=>s.id),Object.keys(m.regions),Object.keys(buildings),Object.keys(m.rules),Object.keys(DEFAULT_FORMULAS),m.rules);
   return {id:v.id,exported:JSON.stringify(v),pop:totalPop(),research:state.research.mining,barracks:state.site.sol0.b.barracks};
  });
  assert.ok(progressed.pop>5000);assert.equal(progressed.research,1);assert.equal(progressed.barracks,2);
  await p.evaluate(()=>openMainMenu());await p.getByRole('button',{name:/Continue Choose/}).click();
  await p.locator('#importSave').setInputFiles({name:'expanded-save.json',mimeType:'application/json',buffer:Buffer.from(progressed.exported)});
  await p.waitForFunction(()=>document.getElementById('menuStatus').textContent.includes('Save imported'));
  await p.evaluate(id=>resumeTest(id),progressed.id);assert.equal(await p.evaluate(()=>mapVersion),v);assert.equal(await p.evaluate(()=>state.research.mining),1);
  p.once('dialog',d=>d.accept());await p.evaluate(()=>resetDemo());await verify(p,n,v,count);
  await p.evaluate(()=>toggleStrategyLayout());await stats(p,n,'classic');await p.evaluate(()=>toggleStrategyLayout());await p.evaluate(()=>openMainMenu());
 }
 for(const v of [3,4,5]){await p.evaluate(v=>startTest(v),v);await p.waitForFunction(()=>!document.getElementById('gameShell').hidden);assert.equal(await p.evaluate(()=>mapVersion),v);assert.equal(await p.evaluate(()=>currentTerrainArt()),'assets/map.jpg');await p.evaluate(()=>openMainMenu());}
 const original=view(createWorld(Date.now(),1234),'sol',Date.now());await p.evaluate(snapshot=>window.KingdomsLive.enter(snapshot,async()=>({outcome:{ok:false}})),original);
 assert.equal(await p.evaluate(()=>mapVersion),2);assert.deepEqual(await p.evaluate(()=>[...playerRealms]),['sol','alder','frost']);await p.close();
 for(const [n,v,count] of [[5,6,1537],[6,7,1826],[8,8,2460]]){
  const mobile=await open(390,844);await start(mobile,n);await verify(mobile,n,v,count);await fit(mobile,n,'mobile');await stats(mobile,n,'mobile');await mobile.close();
 }
 assert.deepEqual(errors,[]);console.log('Expanded Test Mode map, progression, saves, classic/mobile UI, legacy six and multiplayer fixture passed');
}finally{await browser.close()}
