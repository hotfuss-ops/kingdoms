import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import {ProjectionCache} from '../multiplayer/sync.mjs';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev',browser=await chromium.launch(),H=E.H;
async function request(path,body,token){
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});assert.ok(r.ok,path+' '+r.status);return r.json();
}
// Check the actual Worker action endpoint, authenticated role appointment, and forged-id rejection.
// This is an isolated local, expiring lobby; always delete it even if an assertion fails.
const created=await request('/api/games',{name:'Sabotage QA',campaignName:'Sabotage QA',mapVersion:16,temporary:true,listed:false});
const gid=created.lobby.id,token=created.sessionToken,path='/api/games/'+gid;
try {
 await request(path+'/claim',{kingdom:'sol'},token);await request(path+'/start',{},token);
 const command=(kind,payload)=>request(path+'/actions',{commandId:crypto.randomUUID(),kind,payload,economyVersion:57,mapVersion:16},token);
 const appointed=await command('COUNCIL',{role:'shadows',id:'aldric'});assert.equal(appointed.outcome.ok,true);assert.equal(appointed.state.council.seats.shadows,'aldric');
 const denied=await command('SABOTAGE',{orderId:'forged-foreign-order',expectedCost:1});assert.equal(denied.outcome.ok,false);assert.match(denied.outcome.message,/reference expired/);
} finally {await request(path+'/delete',{confirm:gid},token);}
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  // Deterministic two-player projection harness using the same real server engine and opaque IDs
  // as the Worker command endpoint. No production campaign or live clock manipulation.
  const now=Date.now(),w=E.createWorld(now-H,1234,{},16);w.raids={};const map=E.campaignMap(16),by=Object.fromEntries(map.hexes.map(h=>[h.id,h]));
  const named=map.sites.map(s=>({...s,...w.layout?.[s.id]})).find(s=>s.type!=='land'&&w.site[s.id].owner==='alder'&&by[s.hex].neighbors.length),next=by[named.hex],h=by[next.neighbors[0]];
  const order={id:'fixture',type:name==='desktop'?'transfer':'return',owner:'sol',from:h.site,to:next.site,n:101,start:now-H,end:now+3*H,hexes:[h.id,next.id],points:[[h.x,h.y],[next.x,next.y]],legs:[{hex:next.id,hours:4,arrivalHours:4}]};
  w.orders.push(order);E.advance(w,now);assert.ok(E.view(w,'alder',now).orders.some(o=>o.id===order.id&&o.sabotageAvailable),'Test army must be detected and eligible before mounting browser');const persisted=new Map(),storage={load:k=>JSON.parse(persisted.get(k)||'[]'),save:(k,ids)=>persisted.set(k,JSON.stringify(ids))};let cache=new ProjectionCache(undefined,storage);
  const snap=k=>({...cache.current(w,k,now,E.view).state,revision:w.revision,serverNow:now});
  const pages={};const errors=[];
  for(const k of ['alder','sol']){
   const page=await browser.newPage({viewport});pages[k]=page;page.on('pageerror',e=>errors.push(e.message));
   await page.route(pub+'/api/**',async route=>{const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
   await page.exposeFunction('qaDispatch',(kind,p)=>{try{const payload=kind==='SABOTAGE'?{...p,orderId:cache.resolveOrder(k,p.orderId)}:p;E.apply(w,k,kind,payload,now);return {outcome:{ok:true},state:snap(k)};}catch(e){return {outcome:{ok:false,message:e.message},state:snap(k)};}});
   await page.goto(base);await page.evaluate(s=>KingdomsLive.enter(s,(kind,p)=>window.qaDispatch(kind,p)),snap(k));
  }
  const defender=pages.alder,attacker=pages.sol;
  await defender.evaluate(()=>tab('Intrigue'));assert.match(await defender.locator('.intel-cost').innerText(),/151.5/);
  await defender.evaluate(()=>tab('Kingdom Council'));assert.equal(await defender.locator('.council-seat').count(),7);assert.equal(await defender.locator('.council-seat-mobile').count(),7);assert.doesNotMatch(await defender.locator('.council-room-panel').innerText(),/ambassador/i);
  await defender.screenshot({path:'qa-screenshots/council-'+name+'.png'});
  await defender.locator('#advisor-shadows:visible,#advisor-mobile-shadows:visible').first().click();await defender.locator('#councilConfirmModal button').last().click();await defender.waitForFunction(()=>state.council.seats.shadows==='aldric');
  await defender.evaluate(()=>tab('Intrigue'));assert.match(await defender.locator('.intel-cost').innerText(),/75.75/);
  const gold=w.realms.alder.gold;await defender.screenshot({path:'qa-screenshots/sabotage-before-'+name+'.png'});
  // Simulate eviction after the browser has drawn the detected order.
  cache=new ProjectionCache(undefined,storage);
  defender.once('dialog',d=>d.accept());await defender.getByRole('button',{name:'Sabotage',exact:true}).click();
  await defender.waitForFunction(()=>state.orders.some(o=>o.sabotage));
  assert.equal(w.realms.alder.gold,gold-75.75);assert.equal(order.end,now+3.75*H);
  assert.match(await defender.locator('.sabotage-info').innerText(),/75.75 gold/);assert.ok(await defender.getByRole('button',{name:'Sabotaged',exact:true}).isDisabled());
  await defender.screenshot({path:'qa-screenshots/sabotage-after-'+name+'.png'});
  await attacker.evaluate(s=>KingdomsLive.receive(s),snap('sol'));await attacker.evaluate(()=>{tab('Army');armyInfo(state.orders.find(o=>o.sabotage).id)});
  assert.match(await attacker.locator('#armyInfoForecast .sabotage-info').innerText(),/75.75 gold/);
  assert.equal(await attacker.evaluate(()=>state.orders.find(o=>o.sabotage).end),order.end);
  await attacker.screenshot({path:'qa-screenshots/sabotaged-army-'+name+'.png'});
  assert.deepEqual(errors,[]);await defender.close();await attacker.close();
 }
}finally{await browser.close();}
