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
 const health=await call('/api/health');assert.equal(health.waypointForecastVersion,1);assert.equal(health.committedOrdersVersion,1);assert.equal(health.movementRange,8);assert.equal(health.economyVersion,57);assert.equal(health.territorialPressureVersion,1);assert.equal(health.midPathCombatVersion,1);assert.equal(health.settlementTierVersion,7);assert.equal(health.provisioningVersion,1);assert.equal(health.committedCombatVersion,1);assert.equal(health.logisticsRescheduleVersion,1);assert.equal(health.terrainTravelVersion,1);
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await pageFor({width,height});
  await p.getByRole('button',{name:/^Test Mode/}).click();await p.getByRole('button',{name:/^3-player map/}).click();await p.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  const a=await p.evaluate(()=>{
   const pair=sites.filter(s=>s.type==='watchtower'&&state.site[s.id].owner===myRealm).map(from=>({from,dest:sites.find(s=>state.site[s.id].owner!==myRealm&&s.type!=='land'&&s.type!=='barbarian'&&!troopHidden(s)&&route(from.id,s.id)?.hours>0)})).find(x=>x.dest);if(!pair)throw Error('No visible reachable hostile location');const {from,dest}=pair;
   state.site[from.id].troops=200;state.site[dest.id].owner='alder';state.site[dest.id].def=100;state.innovations=10000;
   origin=from.id;target=dest.id;amount=110;send();const o=state.orders.find(o=>o.type==='march'&&o.to===dest.id);armyInfo(o.id);return {id:o.id,end:o.end,to:o.to,preview:armyArrivalForecast(o).forecasts.get(o.id)};
  });
  assert.equal(a.preview.kind,'battle');assert.ok(await p.locator('#armyInfoModal .committed-battle .battle-columns').count());assert.match(await p.locator('#armyInfoForecast').innerText(),/Alderhold/);
  const b=await p.evaluate(({id,to})=>{
   const o=state.orders.find(x=>x.id===id);state.site[to].owner='frost';state.site[to].def=150;
   refreshArmyInfo();return {end:o.end,preview:armyArrivalForecast(o).forecasts.get(id)};
  },a);
  assert.equal(b.end,a.end);assert.equal(b.preview.defender,'frost');assert.notDeepEqual(a.preview,b.preview);assert.match(await p.locator('#armyInfoForecast').innerText(),/Frostmere/);assert.match(await p.locator('#armyInfoForecast').innerText(),/Predicted victor/i);
  await p.screenshot({path:'qa-screenshots/army-preview-'+width+'.png'});
  const friendly=await p.evaluate(({id,to})=>{const o=state.orders.find(x=>x.id===id),before=JSON.stringify(o);state.site[to].owner=myRealm;state.site[to].troops=20;refreshArmyInfo();return {same:JSON.stringify(o)===before,forecast:armyArrivalForecast(o).forecasts.get(id)};},a);
  assert.ok(friendly.same);assert.equal(friendly.forecast.kind,'reinforce');assert.match(await p.locator('#armyInfoForecast').innerText(),/Reinforces/);await p.screenshot({path:'qa-screenshots/friendly-arrival-'+width+'.png'});
  const arrived=await p.evaluate(({id,to})=>{const o=state.orders.find(x=>x.id===id);state.orders=state.orders.filter(x=>x.id!==id);finish(o);return {troops:state.site[to].troops,owner:state.site[to].owner};},a);assert.equal(arrived.owner,'sol');assert.equal(arrived.troops,130);
  const queued=await p.evaluate(()=>{
   const owned=sites.filter(s=>state.site[s.id].owner===myRealm&&s.type!=='land'),target=owned.find(s=>s.type!=='town'&&s.type!=='watchtower'&&owned.some(m=>m.id!==s.id&&localWaypointRoute(m.id,s.id)?.hours)),mid=owned.find(s=>s.id!==target.id&&localWaypointRoute(s.id,target.id)?.hours);
   const other=owned.find(s=>s.id!==target.id&&s.id!==mid.id&&localWaypointRoute(s.id,mid.id)?.hours)||target;
   if(!target||!mid)throw Error('Missing waypoint fixture');
   const start=world(),h=3600000,second=localWaypointRoute(mid.id,target.id);state.orders=[];state.site[target.id].troops=0;state.site[mid.id].troops=0;
   const direct={id:'qa-direct',type:'transfer',from:mid.id,to:target.id,n:100,...routeOrder(second,start),end:start+h};
   const first={id:'qa-waypoint',type:'transfer',from:other.id,to:mid.id,n:100,...routeOrder(localWaypointRoute(other.id,mid.id),start),end:start+2*h,waypoint:target.id};
   const attack={id:'qa-attacker',type:'enemy',owner:'alder',detected:true,from:mid.id,to:target.id,n:11,...routeOrder(second,start),end:start+3*h+Math.round(second.hours*h)};
   state.orders.push(direct,first,attack);const forecast=armyArrivalForecast(attack);armyInfo(attack.id);
   const f=forecast.forecasts.get(attack.id),q=forecast.orders.find(o=>o.queued),snapshot=simulationSnapshot(),projected=KingdomsSimulation.project(snapshot.base,start+2*h+Math.round(second.hours*h),snapshot.ctx);
   return {defenders:f.defenders,queued:q.n,arrived:projected.state.site[target.id].troops,atFirst:projected.state.site[mid.id].troops,range:second.hexes.length-1};
  });
  assert.equal(queued.defenders,200);assert.equal(queued.queued,100);assert.equal(queued.arrived,200);assert.ok(queued.range<=8);
  assert.match(await p.locator('#armyInfoForecast').innerText(),/queued waypoint/);await p.screenshot({path:'qa-screenshots/waypoint-forecast-'+width+'.png'});
  await p.close();
 }
 // Actual local Worker persistence and per-player projections, no production campaigns.
 const c=await call('/api/games',{name:'Combat QA',mapVersion:16,temporary:true}),id=c.lobby.id,path='/api/games/'+id,t=c.sessionToken;
 try{
  await call(path+'/claim',{kingdom:'sol'},t);await call(path+'/start',{},t);
  const get=()=>call(path+'/view?mapVersion=16&economyVersion=57',undefined,t);
  const projection=await get(),m=campaignMap(16),sites=m.sites.map(s=>({...s,...projection.layout[s.id]})),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
  const pair=sites.filter(s=>s.type==='watchtower'&&s.r==='sol').map(from=>({from,to:sites.find(s=>s.r!=='sol'&&!projection.site[s.id].intelHidden&&['mine','forest','harbor','town'].includes(s.type)&&G.symmetricPath(by,from.hex,s.hex,8))})).find(x=>x.to);assert.ok(pair);const {from,to}=pair;
  const action=async(kind,payload)=>{const a=await call(path+'/actions',{kind,payload,commandId:crypto.randomUUID(),mapVersion:16,economyVersion:57},t);assert.ok(a.outcome?.ok,JSON.stringify(a).slice(0,200));return a;};
  await action('ATTACK',{from:from.id,to:to.id,n:40});
  const first=(await get()).orders.find(o=>o.type==='march');assert.equal(first.forecast.kind,'battle');assert.equal(first.forecast.defender,projection.site[to.id].owner);await action('WAYPOINT',{orderId:first.id,to:from.id});assert.equal((await get()).orders.find(o=>o.id===first.id).waypoint,from.id);const locked=await call(path+'/actions',{kind:'WAYPOINT',payload:{orderId:first.id,to:null},commandId:crypto.randomUUID(),mapVersion:16,economyVersion:57},t);assert.equal(locked.outcome?.ok,false);assert.equal((await get()).orders.find(o=>o.id===first.id).waypoint,from.id);
  await action('RESEARCH',{key:'logistics'});const updated=(await get()).orders.find(o=>o.type==='march');assert.equal(first.id,updated.id);assert.ok(updated.end<first.end);
  await action('COUNCIL',{role:'marshal',id:'aldric'});const warmed=(await get()).orders.find(o=>o.type==='march');assert.equal(warmed.forecast.kind,'battle');assert.ok(warmed.forecast.as>=updated.forecast.as);
  console.log('Isolated Worker accepted active march Logistics and Warmaster changes; forecast projected.');
 }finally{await call(path+'/delete',{confirm:id},t);}
 assert.deepEqual(errors,[]);console.log('Committed combat desktop/mobile UI and Worker checks passed.');
}finally{await browser.close();}

