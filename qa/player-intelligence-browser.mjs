import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
const G=globalThis.KingdomsV36,base='http://127.0.0.1:8787',browser=await chromium.launch();
const w=E.createWorld(Date.now(),1234,{},16),map=E.campaignMap(16);
const hex=Object.fromEntries(map.hexes.map(h=>[h.id,h])),sites=map.sites.map(s=>({...s,...w.layout[s.id]})),named=sites.filter(s=>s.type!=='land');
const target=named.find(s=>s.type==='town'&&w.site[s.id].owner==='alder');
for(const s of named)if(w.site[s.id].owner==='sol')w.site[s.id].owner='alder';
const origin=named.find(s=>s.id!==target.id&&G.paths(hex,target.hex,3).dist.has(s.hex));assert.ok(origin);
w.realms.sol.research.intelligence=10;w.site[origin.id].owner='sol';w.site[target.id].troops=137;w.revision++;
const visible=E.view(w,'sol',w.start);assert.equal(visible.site[target.id].publicTroops,137);
w.site[origin.id].owner='alder';w.revision++;const hidden=E.view(w,'sol',w.start);assert.equal(hidden.site[target.id].intelHidden,true);
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Local engine projections; never contact production or create a live campaign.
  await page.route('https://kingdoms.swkraths89.workers.dev/api/**',route=>route.abort());
  await page.goto(base);
  await page.evaluate(snapshot=>enterMultiplayer(snapshot,()=>Promise.reject(Error('QA is read-only'))),visible);
  await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  assert.equal(await page.locator('#garrisonLayer [data-site="'+target.id+'"]').getAttribute('data-count'),'137');
  await page.evaluate(id=>chooseTarget(id),target.id);
  assert.match(await page.locator('#mapPopup').textContent(),/137/);
  await page.screenshot({path:'qa-screenshots/player-intelligence-'+name+'.png'});
  await page.evaluate(snapshot=>receiveMultiplayer(snapshot),hidden);
  assert.equal(await page.locator('#garrisonLayer [data-site="'+target.id+'"]').count(),0);
  await page.evaluate(id=>chooseTarget(id),target.id);
  assert.match(await page.locator('#mapPopup').textContent(),/Troops unknown/);
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
