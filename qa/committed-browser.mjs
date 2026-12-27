import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {campaignMap} from '../multiplayer/engine-v36.mjs';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev',G=globalThis.KingdomsV36;
const browser=await chromium.launch(),errors=[];
async function call(path,body,token){
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();assert.ok(r.ok,path+' '+r.status+' '+JSON.stringify(data).slice(0,400));return data;
}
async function pageFor(viewport){const p=await browser.newPage({viewport});p.on('pageerror',e=>errors.push(e.message));await p.route(pub+'/api/**',async route=>{const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});await p.goto(base);return p;}
try{
 const health=await call('/api/health');assert.equal(health.movementRange,8);assert.equal(health.economyVersion,57);assert.equal(health.territorialPressureVersion,1);assert.equal(health.midPathCombatVersion,1);assert.equal(health.settlementTierVersion,7);assert.equal(health.provisioningVersion,1);assert.equal(health.committedCombatVersion,1);assert.equal(health.logisticsRescheduleVersion,1);assert.equal(health.terrainTravelVersion,1);
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await pageFor({width,height});
  await p.getByRole('button',{name:/^Test Mode/}).click();await p.getByRole('button',{name:/^3-player map/}).click();await p.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  await p.evaluate(()=>tab('Kingdom'));
  const counts=await p.evaluate(()=>({expected:['mine','harbor','forest'].map(t=>own().filter(s=>s.type===t).length),shown:[...document.querySelectorAll('.realm-site-count b')].map(e=>Number(e.textContent)),icons:document.querySelectorAll('.realm-site-count svg').length,nonForest:sites.filter(s=>s.type==='forest'&&!/Logging Camp/i.test(s.name)).length}));
  assert.deepEqual(counts.expected,counts.shown);assert.equal(counts.icons,3);assert.equal(counts.nonForest,0);assert.ok(await p.locator('.realm-site-count [data-site-art="logging-camp"]').count());await p.screenshot({path:'qa-screenshots/realm-counts-'+width+'.png'});
  await p.getByRole('button',{name:'Game Overview',exact:true}).click();
  assert.match(await p.locator('.game-overview').innerText(),/8 traversable hexes/);const rulesRef=p.locator('.game-overview');assert.match(await rulesRef.innerText(),/Army Size/);assert.match(await rulesRef.innerText(),/defender strikes first/i);assert.equal(await rulesRef.locator('h3').first().innerText(),'How to win');assert.match(await rulesRef.locator('p').first().innerText(),/1,500 Victory Points/);assert.doesNotMatch(await rulesRef.innerText(),/trade weight|territorial pressure|strongest single source/i);await p.screenshot({path:'qa-screenshots/overview-win-'+width+'.png'});assert.match(await rulesRef.innerText(),/ordinary land 2 hours, forests 2.5 hours, mountains 3 hours, and rivers 3 hours/);const tierTable=rulesRef.getByRole('table',{name:'Settlement tiers'});assert.equal(await tierTable.locator('tbody tr').count(),7);assert.match(await tierTable.innerText(),/Metropolis\s+8,000\+\s+7/);assert.match(await tierTable.innerText(),/Village\s+500–999\s+2/);assert.equal(await rulesRef.getByRole('table',{name:'Building effects'}).locator('tbody tr').count(),5);assert.equal(await rulesRef.getByRole('table',{name:'Innovation effects'}).locator('tbody tr').count(),7);assert.match(await rulesRef.innerText(),/5% of its normal price/);assert.match(await rulesRef.innerText(),/24 hours/);assert.match(await rulesRef.innerText(),/Army Size.*maximum \+5/);assert.match(await rulesRef.innerText(),/kingdom territory/);assert.ok(await rulesRef.evaluate(el=>[...el.querySelectorAll('table')].every(t=>t.scrollWidth<=t.clientWidth+1&&t.getBoundingClientRect().right<=el.getBoundingClientRect().right+1)));assert.ok(await rulesRef.locator('p').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=12));await tierTable.scrollIntoViewIfNeeded();await p.screenshot({path:'qa-screenshots/overview-tiers-'+width+'.png'});assert.match(await p.locator('.game-overview').innerText(),/academies, granaries and trade posts are destroyed/);await p.screenshot({path:'qa-screenshots/overview-'+width+'.png'});
  await p.evaluate(()=>tab('Kingdom Council'));assert.match(await p.locator(width===390?'#advisor-mobile-marshal':'#advisor-marshal').innerText(),/\+1 attack/);await p.screenshot({path:'qa-screenshots/warmaster-'+width+'.png'});
  await p.getByRole('button',{name:'Innovations',exact:true}).click();assert.match(await p.locator('.innovation-grid').innerText(),/Logging/);assert.doesNotMatch(await p.locator('.innovation-grid').innerText(),/Forestry/);assert.doesNotMatch(await p.locator('.innovation-grid').innerText(),/Defensive Tactics/);
  const rules=await p.evaluate(()=>({tiers:[0,500,1000,1800,3000,5000,8000].map(n=>cityTier(n).level),food:economy().armyFood,neutral:sites.filter(s=>s.type==='land'&&state.site[s.id].owner==='unclaimed').length}));assert.deepEqual(rules.tiers,[1,2,3,4,5,6,7]);assert.equal(rules.food,40);assert.ok(rules.neutral>0);await p.screenshot({path:'qa-screenshots/innovations-'+width+'.png'});
  const a=await p.evaluate(()=>{
   const pair=sites.filter(s=>s.type==='watchtower'&&s.r===myRealm).map(from=>({from,dest:sites.find(s=>s.r!==myRealm&&s.type!=='land'&&s.type!=='barbarian'&&route(from.id,s.id)?.hours>=4)})).find(x=>x.dest);const {from,dest}=pair;
   state.site[from.id].troops=200;state.site[dest.id].owner='alder';state.site[dest.id].def=100;state.innovations=10000;
   origin=from.id;target=dest.id;amount=110;send();const o=state.orders.find(o=>o.type==='march'&&o.to===dest.id);armyInfo(o.id);return {id:o.id,end:o.end,to:o.to,preview:armyArrivalForecast(o).forecasts.get(o.id)};
  });
  assert.equal(a.preview.kind,'battle');assert.ok(await p.locator('#armyInfoModal .committed-battle .battle-columns').count());assert.match(await p.locator('#armyInfoForecast').innerText(),/Alderhold/);
  const b=await p.evaluate(({id,to})=>{
   const o=state.orders.find(x=>x.id===id);state.site[to].owner='frost';state.site[to].def=150;
   upgradeInnovation('warfare');appointCouncil('marshal','aldric');upgradeInnovation('logistics');refreshArmyInfo();return {end:o.end,preview:armyArrivalForecast(o).forecasts.get(id)};
  },a);
  assert.ok(b.end<a.end);assert.equal(b.preview.defender,'frost');assert.notDeepEqual(a.preview,b.preview);assert.match(await p.locator('#armyInfoForecast').innerText(),/Frostmere/);assert.match(await p.locator('#armyInfoForecast').innerText(),/Predicted victor/i);
  await p.screenshot({path:'qa-screenshots/army-preview-'+width+'.png'});
  const friendly=await p.evaluate(({id,to})=>{const o=state.orders.find(x=>x.id===id),before=JSON.stringify(o);state.site[to].owner=myRealm;state.site[to].troops=20;refreshArmyInfo();return {same:JSON.stringify(o)===before,forecast:armyArrivalForecast(o).forecasts.get(id)};},a);
  assert.ok(friendly.same);assert.equal(friendly.forecast.kind,'reinforce');assert.match(await p.locator('#armyInfoForecast').innerText(),/Reinforces/);await p.screenshot({path:'qa-screenshots/friendly-arrival-'+width+'.png'});
  await p.evaluate(({to})=>{state.site[to].owner='frost';state.site[to].def=150;refreshArmyInfo();},a);
  const meeting=await p.evaluate(({id})=>{const o=state.orders.find(x=>x.id===id),r=routeData((o.routeHexes||o.hexes).slice().reverse());state.orders.push({id:'qa-reciprocal',type:'enemy',owner:'frost',from:o.to,to:o.from,n:20,detected:true,...routeOrder(r,world())});refreshArmyInfo();const encounter=localEncounter(world());return {at:encounter?.at,end:o.end,forecast:armyArrivalForecast(o).forecasts.get(id)};},a);
  assert.equal(meeting.forecast.kind,'encounter');assert.ok(meeting.at<meeting.end);assert.match(await p.locator('#armyInfoForecast').innerText(),/Mid-path battle/);await p.screenshot({path:'qa-screenshots/encounter-'+width+'.png'});
  const survived=await p.evaluate(({id,at})=>{process(at);const o=state.orders.find(x=>x.id===id);return {end:o?.end,troops:o?.n,enemy:state.orders.some(x=>x.id==='qa-reciprocal')};},{id:a.id,at:meeting.at});assert.equal(survived.end,meeting.end);assert.ok(survived.troops>0&&survived.troops<110);assert.equal(survived.enemy,false);await p.close();
 }
 // Actual local Worker persistence and per-player projections, no production campaigns.
 const c=await call('/api/games',{name:'Combat QA',mapVersion:11,temporary:true}),id=c.lobby.id,path='/api/games/'+id,t=c.sessionToken;
 try{
  await call(path+'/claim',{kingdom:'sol'},t);await call(path+'/start',{},t);
  const get=()=>call(path+'/view?mapVersion=11&economyVersion=57',undefined,t);
  const projection=await get(),m=campaignMap(11),sites=m.sites.map(s=>({...s,...projection.layout[s.id]})),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
  const pair=sites.filter(s=>s.type==='watchtower'&&s.r==='sol').map(from=>({from,to:sites.find(s=>s.r!=='sol'&&!projection.site[s.id].intelHidden&&['mine','forest','harbor','town'].includes(s.type)&&G.paths(by,from.hex,8).dist.has(s.hex))})).find(x=>x.to);assert.ok(pair);const {from,to}=pair;
  const action=async(kind,payload)=>{const a=await call(path+'/actions',{kind,payload,commandId:crypto.randomUUID(),mapVersion:11,economyVersion:57},t);assert.ok(a.outcome?.ok,JSON.stringify(a).slice(0,200));return a;};
  await action('ATTACK',{from:from.id,to:to.id,n:40});
  const first=(await get()).orders.find(o=>o.type==='march');assert.equal(first.forecast.kind,'battle');assert.equal(first.forecast.defender,projection.site[to.id].owner);await action('WAYPOINT',{orderId:first.id,to:from.id});assert.equal((await get()).orders.find(o=>o.id===first.id).waypoint,from.id);const locked=await call(path+'/actions',{kind:'WAYPOINT',payload:{orderId:first.id,to:null},commandId:crypto.randomUUID(),mapVersion:11,economyVersion:57},t);assert.equal(locked.outcome?.ok,false);assert.equal((await get()).orders.find(o=>o.id===first.id).waypoint,from.id);
  await action('RESEARCH',{key:'logistics'});const updated=(await get()).orders.find(o=>o.type==='march');assert.equal(first.id,updated.id);assert.ok(updated.end<first.end);
  await action('COUNCIL',{role:'marshal',id:'aldric'});const warmed=(await get()).orders.find(o=>o.type==='march');assert.equal(warmed.forecast.kind,'battle');assert.ok(warmed.forecast.as>=updated.forecast.as);
  console.log('Isolated Worker accepted active march Logistics and Warmaster changes; forecast projected.');
 }finally{await call(path+'/delete',{confirm:id},t);}
 assert.deepEqual(errors,[]);console.log('Committed combat desktop/mobile UI and Worker checks passed.');
}finally{await browser.close();}

