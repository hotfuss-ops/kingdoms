import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev';
async function call(path,body,token){
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();assert.ok(r.ok,path+' '+r.status+' '+JSON.stringify(data).slice(0,400));return data;
}
const health=await call('/api/health');assert.deepEqual(health.mapVersions,[2,9,10,11,12,13,14,15,16,17,18,19]);assert.deepEqual(health.newMapVersions,[16,17,18,19]);assert.equal(health.kingdomBorderVersion,1);assert.equal(health.warlordVersion,2);
const browser=await chromium.launch(),errors=[];
async function pageFor(viewport){
 const p=await browser.newPage({viewport});p.on('pageerror',e=>errors.push(e.message));
 await p.route(pub+'/api/**',async route=>{const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
 await p.goto(base);return p;
}
async function menu(p){
 await p.getByRole('button',{name:/^Continue Resume/}).click();
 await p.locator('#menuMultiplayer').waitFor({state:'visible'});
 assert.ok(!await p.locator('#menuContinue').isVisible());
 await p.getByRole('button',{name:'Test games',exact:true}).click();
 await p.locator('#menuContinue').waitFor({state:'visible'});
 assert.ok(!await p.locator('#menuMultiplayer').isVisible());
 await p.getByRole('button',{name:'Multiplayer',exact:true}).click();
 await p.locator('#menuMultiplayer').waitFor({state:'visible'});
}
try{
 for(const [w,h] of [[1440,900],[390,844]]){
  const p=await pageFor({width:w,height:h});await menu(p);await p.screenshot({path:'qa-screenshots/continue-'+w+'.png'});await p.close();
 }
 for(const [v,n,count] of [[16,3,912],[17,5,1520],[18,6,1688],[19,8,2160]]){
  const p=await pageFor({width:1440,height:900});
  await p.getByRole('button',{name:/^Test Mode/}).click();await p.getByRole('button',{name:new RegExp('^'+n+'-player map')}).click();
  await p.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  const a=await p.evaluate(()=>({v:mapVersion,n:playerRealms.size,tiles:sites.length,range:logisticsRange(),art:currentTerrainArt(),as:battleModel(100,100).as,ds:battleModel(100,100).ds}));
  assert.equal(a.v,v);assert.equal(a.n,n);assert.equal(a.tiles,count);assert.equal(a.range,8);assert.equal(a.ds,0);const terrain=await p.evaluate(()=>{const cost=t=>travelHours({terrain:t,road:false,travelModifiers:[]}),pair=sites.filter(s=>s.r===myRealm&&s.type!=='land').map(origin=>({origin,target:sites.find(s=>s.type!=='land'&&s.id!==origin.id&&route(origin.id,s.id)?.legs.some(l=>['forest','mountain'].includes(hexBy[l.hex].terrain)))})).find(x=>x.target),r=pair&&route(pair.origin.id,pair.target.id);return {costs:['grassland','forest','mountain','river','marsh','snow','desert'].map(cost),legs:r?.legs.map(l=>[l.hours,cost(hexBy[l.hex].terrain)]),hours:r?.hours};});assert.deepEqual(terrain.costs,[2,2.5,3,2,2,2,2]);assert.ok(terrain.legs?.length);assert.ok(terrain.legs.every(([a,b])=>a===b));assert.equal(terrain.hours,terrain.legs.reduce((s,[h])=>s+h,0));
  if(n!==3)assert.equal(a.art,'assets/map-realm-'+n+'-ink.webp');
  assert.ok((await p.request.get(base+'/'+a.art)).ok());
  await p.evaluate(()=>{tab('World Map')});await p.waitForTimeout(500);
  const borders=await p.evaluate(()=>{
   const layer=()=>document.querySelector('#persistentMap [data-region-boundaries="kingdom"]');
   const expected=()=>{const dirs=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]],edges=new Set();for(const h of hexes){const k=ownerOf(h);if(!playerRealms.has(k))continue;for(const [q,r] of dirs){const id='h'+(h.q+q)+'_'+(h.r+r),n=hexBy[id];if(n&&ownerOf(n)===k)continue;edges.add([h.id,id].sort().join('|'));}}return [...edges].sort();};
   const actual=()=>[...layer().querySelectorAll('line')].map(e=>e.dataset.boundaryEdge).sort();
   const before=actual(),expectedBefore=expected(),names=()=>[...document.querySelectorAll('#persistentMap .neutral-region-label')].map(e=>e.dataset.realm).sort(),labels=names();
   const saved=JSON.parse(JSON.stringify(state)),s=sites.find(s=>s.type!=='land'&&state.site[s.id].owner!==myRealm&&!playerRealms.has(s.r));state.site[s.id].owner=myRealm;repaintLocalTerritory();render();const after=actual(),expectedAfter=expected(),labelsAfter=names();
   state=saved;render();return {before,expectedBefore,after,expectedAfter,labels,labelsAfter,restored:actual()};
  });
  assert.deepEqual(borders.before,borders.expectedBefore);assert.ok(borders.before.length);assert.notDeepEqual(borders.before,borders.after);assert.deepEqual(borders.after,borders.expectedAfter);assert.deepEqual(borders.restored,borders.before);assert.deepEqual(borders.labels,borders.labelsAfter);assert.equal(borders.labels.length,{3:9,5:15,6:16,8:20}[n]);console.log('Live kingdom-only borders updated after simulated capture',n,borders.before.length);
  assert.match(await p.locator('.resourcelegend').innerText(),/Black borders · kingdom territory/);
  await p.screenshot({path:'qa-screenshots/map-'+n+'.png'});
  await p.getByRole('button',{name:'Fit',exact:true}).click();await p.waitForTimeout(300);await p.screenshot({path:'qa-screenshots/fit-'+n+'.png'});
  if(n!==3){await p.evaluate(()=>{focusMap(myRealm+'0');setMapZoom(3)});await p.waitForTimeout(300);await p.screenshot({path:'qa-screenshots/map-'+n+'-zoom.png'});}
  const b=await p.evaluate(()=>{appointCouncil('marshal','aldric');return {attack:combatStrength(myRealm,world(),true),defense:combatStrength(myRealm,world(),false),survivors:battleModel(100,100).as,expected:KingdomsV36.deterministicBattle(100,100,1.05*1.15,1).as};});
  assert.ok(Math.abs(b.attack-1.05*1.15)<1e-8);assert.ok(Math.abs(b.defense-1.05*1.15)<1e-8);assert.equal(b.survivors,b.expected);
  if(n===3){await p.evaluate(()=>tab('Kingdom Council'));assert.match(await p.locator('#advisor-marshal').innerText(),/\+15% attack \/ defense/);await p.screenshot({path:'qa-screenshots/warmaster-council-desktop.png'});}
  await p.evaluate(()=>openMainMenu());await p.getByRole('button',{name:/^Continue Resume/}).click();await p.getByRole('button',{name:'Test games',exact:true}).click();assert.match(await p.locator('#savedCampaigns').innerText(),new RegExp(n+'-player test'));
  await p.close();console.log('Browser map',n,'passed');
  const c=await call('/api/games',{name:'Realm QA '+n,mapVersion:v,victoryTarget:2000,temporary:true}),id=c.lobby.id,path='/api/games/'+id,t=c.sessionToken;
  try{
   assert.equal(c.lobby.maxPlayers,n);assert.equal(c.lobby.mapVersion,v);assert.equal(c.lobby.victoryTarget,2000);assert.equal(c.lobby.kingdoms.length,n);
   const participants=[{token:t,realm:c.lobby.kingdoms[0]}];
   await call(path+'/claim',{kingdom:participants[0].realm},t);
   for(const [i,realm] of c.lobby.kingdoms.slice(1).entries()){
    const x=await call(path+'/join',{name:'Realm QA seat '+(i+2)});await call(path+'/claim',{kingdom:realm},x.sessionToken);participants.push({token:x.sessionToken,realm});
   }
   await call(path+'/start',{},t);
   const last=participants.at(-1),projection=await call(path+'/view?mapVersion='+v+'&economyVersion=57',undefined,last.token);
   assert.equal(projection.mapVersion,v);assert.equal(projection.victoryTarget,2000);assert.equal(Object.keys(projection.vp).length,n);assert.ok(Object.values(projection.site).filter(s=>s.monsters).length<{3:9,5:15,6:16,8:20}[n]);assert.ok(Object.values(projection.site).some(s=>s.intelHidden));assert.ok(Object.values(projection.site).filter(s=>s.intelHidden).every(s=>s.monsters===undefined&&s.publicTroops===undefined));assert.equal(projection.globalStats.length,n);assert.equal(Object.keys(projection.site).length,count);
   assert.ok('b' in projection.site[last.realm+'0']);assert.ok(!('b' in projection.site[c.lobby.kingdoms[0]+'0']));
   const wrong=await fetch(base+path+'/view?mapVersion='+2+'&economyVersion=57',{headers:{Authorization:'Bearer '+last.token}});assert.equal(wrong.status,426);
   if(n===8){
    const multi=await pageFor({width:1440,height:900});
    await multi.evaluate(({id,token})=>localStorage.setItem('kingdoms-multiplayer-sessions-v1',JSON.stringify({[id]:{id,token,name:'Realm QA seat 8',host:false}})),{id,token:last.token});
    await multi.reload();await multi.getByRole('button',{name:/^Continue Resume/}).click();await multi.getByRole('button',{name:'Reconnect',exact:true}).click();await multi.getByRole('button',{name:'Enter campaign',exact:true}).click();
    await multi.waitForFunction(()=>!document.getElementById('gameShell').hidden);assert.deepEqual(await multi.evaluate(()=>({mapVersion,myRealm,tiles:sites.length})),{mapVersion:v,myRealm:last.realm,tiles:count});
    await multi.screenshot({path:'qa-screenshots/multiplayer-8.png'});await multi.close();
   }
   console.log('Isolated Worker',n,'seat campaign passed');
  }finally{await call(path+'/delete',{confirm:id},t);}
 }
 for(const n of [3,5,6,8]){const mobile=await pageFor({width:390,height:844});await mobile.getByRole('button',{name:/^Test Mode/}).click();await mobile.getByRole('button',{name:new RegExp('^'+n+'-player map')}).click();await mobile.waitForFunction(()=>!document.getElementById('gameShell').hidden);assert.equal(await mobile.evaluate(()=>currentTerrainArt()),n===3?'assets/map.jpg':'assets/map-realm-'+n+'-ink.webp');await mobile.screenshot({path:'qa-screenshots/map-'+n+'-mobile.png'});await mobile.getByRole('button',{name:'Fit',exact:true}).click();await mobile.waitForTimeout(300);await mobile.screenshot({path:'qa-screenshots/fit-'+n+'-mobile.png'});await mobile.close();}
 const host=await pageFor({width:1440,height:900});await host.evaluate(()=>localStorage.setItem('kingdoms-beta-username-v1','realmqa'));await host.reload();await host.getByRole('button',{name:/^Host game/}).click();await host.waitForFunction(()=>[...document.querySelectorAll('#mpMapVersion option')].length===4&&[...document.querySelectorAll('#mpMapVersion option')].every(o=>!o.disabled));await host.screenshot({path:'qa-screenshots/host.png'});await host.close();
 assert.deepEqual(errors,[]);console.log('All Realm browser and isolated Worker checks passed');
}finally{await browser.close();}

