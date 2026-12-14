import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8787';
async function call(path,body,token){
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const data=await r.json();return {status:r.status,data};
}
async function ok(path,body,token){const r=await call(path,body,token);assert.ok(r.status>=200&&r.status<300,path+' '+r.status+' '+JSON.stringify(r.data.error||{}));return r.data;}
const health=await ok('/api/health');assert.equal(health.version,56);assert.equal(health.economyVersion,56);
const createToken=crypto.randomUUID()+crypto.randomUUID();
const created=await ok('/api/games',{name:'QA host',createToken}),id=created.lobby.id,p='/api/games/'+id,tokens=[created.sessionToken],realms=['sol','alder','frost'];
let browser;
try{
 const retry=await ok('/api/games',{name:'QA host',createToken});assert.equal(retry.lobby.id,id);assert.equal(retry.sessionToken,tokens[0]);assert.equal(retry.lobby.players.length,1);
 for(let i=1;i<3;i++){const joinToken=crypto.randomUUID()+crypto.randomUUID(),body={name:'QA '+realms[i],joinToken},r=await ok(p+'/join',body);tokens.push(r.sessionToken);assert.equal((await ok(p+'/join',body)).sessionToken,r.sessionToken);}
 for(let i=0;i<3;i++)await ok(p+'/claim',{kingdom:realms[i]},tokens[i]);
 assert.equal((await call(p+'/start',{},tokens[1])).status,403);
 const started=await ok(p+'/start',{},tokens[0]);assert.equal((await ok(p+'/start',{},tokens[0])).startedAt,started.startedAt);
 assert.equal((await call(p+'/view?mapVersion=2&economyVersion=54',undefined,tokens[0])).status,426);
 assert.equal((await call(p+'/delete',{confirm:id},tokens[1])).status,403);
 const path=p+'/view?mapVersion=2&economyVersion=56',view=t=>ok(path,undefined,t),original=await Promise.all(tokens.map(view));
 for(let i=0;i<3;i++){assert.equal(original[i].resources.gold,1000);assert.equal(original[i].income.gold,30);assert.ok(!('food' in original[i].resources));assert.ok(!('upkeep' in original[i].income));assert.ok(!('armyFood' in original[i].income));for(let j=0;j<3;j++)if(j!==i){assert.ok(!('b' in original[i].site[realms[j]+'0']));assert.ok(!('troops' in original[i].site[realms[j]+'0']));}}
 browser=await chromium.launch();
 const contexts=[],pages=[],errors=[];
 for(let i=0;i<3;i++){
  const ctx=await browser.newContext({viewport:{width:1440,height:900}});
  await ctx.addInitScript(({id,t,name})=>{const key='kingdoms-multiplayer-sessions-v1';if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({[id]:{id,token:t,name}}));},{id,t:tokens[i],name:realms[i]});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/?game='+id);await page.waitForFunction(()=>multiplayerRunning&&!document.getElementById('gameShell').hidden);
  assert.equal(await page.evaluate(()=>myRealm),realms[i]);contexts.push(ctx);pages.push(page);
 }
 const host=pages[0],phase=()=>host.locator('#chronicleCommand').getAttribute('data-phase');
 // Commit a construction on the actual server, then lose BOTH HTTP responses.
 const received=[];let lose=true,stale=false,blockView=false;
 await host.route('**/api/games/'+id+'/actions',async route=>{
  const body=route.request().postDataJSON();received.push(body.commandId);
  const response=await route.fetch();
  if(lose){await route.abort('failed');return;}
  if(stale){const data=await response.json();data.state={sync:'delta',base:'invalid-baseline',patch:{}};await route.fulfill({response,json:data});return;}
  await route.fulfill({response});
 });
 await host.route('**/api/games/'+id+'/view?**',async route=>{if(blockView)await route.abort('failed');else await route.continue();});
 assert.equal(await host.evaluate(()=>multiAction('BUILD',{siteId:'sol0',building:'granary'})),false);
 assert.equal(await phase(),'unknown');assert.equal(received.length,2);assert.equal(received[0],received[1]);
 assert.equal((await view(tokens[0])).resources.gold,649);
 assert.equal((await view(tokens[0])).orders.filter(o=>o.type==='build').length,1);
 assert.equal((await view(tokens[1])).resources.gold,1000);
 // Reload restores the exact pending identifier and obtains the authoritative receipt.
 lose=false;await host.reload();await host.waitForFunction(()=>document.getElementById('chronicleCommand').dataset.phase==='confirmed');
 await host.waitForFunction(()=>state.gold===649);
 assert.equal(received[2],received[0]);assert.equal((await view(tokens[0])).resources.gold,649);
 await host.evaluate(()=>{if(chronicleCollapsed)toggleChronicle();setChronicleFilter('construction')});
 assert.equal(await host.locator('#orders [data-chronicle-order]').count(),1);
 assert.match(await host.locator('#orders').innerText(),/Granary/);
 await host.screenshot({path:'qa-screenshots/recovered-order.png'});
 console.log('V56 lost response twice, reconnect, same command ID and single gold debit passed');
 // Command is committed, but malformed projection and failed full refresh must
 // not mislabel it as rejected or send the purchase again.
 stale=true;blockView=true;
 assert.equal(await host.evaluate(()=>multiAction('RESEARCH',{key:'mining'})),true);
 assert.equal(await phase(),'confirmed-stale');assert.equal((await view(tokens[0])).research.mining,1);
 stale=false;blockView=false;await host.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await host.waitForFunction(()=>state.research.mining===1);
 assert.equal((await view(tokens[0])).resources.innovations,0);
 // Server rejection is definitive; a new valid command can follow.
 assert.equal(await host.evaluate(()=>multiAction('BUILD',{siteId:'alder0',building:'granary'})),false);assert.equal(await phase(),'rejected');
 assert.equal(await host.evaluate(()=>multiAction('COUNCIL',{role:'treasurer',id:'aldric'})),true);assert.equal(await phase(),'confirmed');
 assert.equal((await view(tokens[0])).council.seats.treasurer,'aldric');
 // Rival snapshots remain private, and server-side construction is absent from their Chronicle.
 for(let i=1;i<3;i++){assert.equal((await view(tokens[i])).resources.gold,1000);assert.equal(await pages[i].locator('#orders [data-chronicle-order]').count(),0);}
 await host.evaluate(()=>setChronicleFilter('all'));await host.screenshot({path:'qa-screenshots/chronicle.png'});
 // Two tabs using the same browser session must not submit concurrently.
 const other=await contexts[0].newPage();other.on('pageerror',e=>errors.push(e.message));await other.goto(base+'/?game='+id);await other.waitForFunction(()=>multiplayerRunning);
 let unblock,committed;const held=new Promise(r=>unblock=r),seen=new Promise(r=>committed=r);
 const pattern='**/api/games/'+id+'/actions';
 await host.route(pattern,async route=>{const response=await route.fetch();committed();await held;await route.fulfill({response});});
 const firstBuild=host.evaluate(()=>multiAction('BUILD',{siteId:'sol1',building:'granary'}));
 await seen;
 try{assert.equal(await other.evaluate(()=>multiAction('BUILD',{siteId:'sol2',building:'granary'})),false);assert.equal((await view(tokens[0])).orders.filter(o=>o.type==='build').length,2);}
 finally{unblock();}
 assert.equal(await firstBuild,true);await host.unroute(pattern);
 assert.equal((await view(tokens[0])).resources.gold,298);
 await other.close();await host.reload();await host.waitForFunction(()=>multiplayerRunning&&document.getElementById('chronicleCommand').dataset.phase==='confirmed');assert.equal(await host.evaluate(()=>state.gold),298);
 console.log('V56 cross-tab lock and durable last receipt passed');
 // Exercise a terminal client mismatch: pending order is NOT executed or deleted.
 await host.route('**/api/games/'+id+'/actions',route=>route.fulfill({status:426,contentType:'application/json',body:JSON.stringify({error:{code:'CLIENT_UPDATE',message:'Refresh required'}})}));
 assert.equal(await host.evaluate(()=>multiAction('RESEARCH',{key:'forestry'})),false);assert.equal(await phase(),'update');
 assert.equal((await view(tokens[0])).research.forestry,0);
 assert.deepEqual(errors,[]);
 console.log('V56 stale projection receipt, definitive rejection, new order, protocol mismatch, private Chronicle and three-player browser passed');
}finally{if(browser)await browser.close();await ok(p+'/delete',{confirm:id},tokens[0]);}
const deleted=await call('/api/games',{name:'QA host',createToken});assert.equal(deleted.status,410);
const c=await ok('/api/games',{name:'Slot reuse'});await ok('/api/games/'+c.lobby.id+'/delete',{confirm:c.lobby.id},c.sessionToken);
console.log('V56 idempotent host/start, deleted-attempt rejection and slot reuse passed');
