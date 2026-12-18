import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as modern from '../multiplayer/engine-v36.mjs';
import * as legacy from '../multiplayer/engine.mjs';
import {mkdirSync} from 'node:fs';

const browser=await chromium.launch(),errors=[];
mkdirSync('qa-screenshots',{recursive:true});
async function pageFor(width,height){
 const page=await browser.newPage({viewport:{width,height}});
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"Offline QA"}}'}));
 await page.goto('http://127.0.0.1:8787',{waitUntil:'domcontentloaded'});
 return page;
}
async function sendModern(page,from,n,expected){
 await page.evaluate(from=>{tab('World Map');origin=from;chooseTarget(from);selectArmyOrigin(from);chooseTarget('sol1');},from);
 await page.locator('#popupTroops').fill(String(n));
 const confirm=page.locator('#moveConfirm');
 assert.equal(await confirm.isEnabled(),true,'Attack should remain available with another army in transit');
 if(expected===2)assert.match(await page.locator('#movePreview').innerText(),/Other attacks en route/);
 await confirm.click();
 await page.waitForFunction(count=>state.orders.filter(o=>o.type==='march'&&o.to==='sol1').length===count,expected);
}
async function assertOrders(page){
 const result=await page.evaluate(()=>({orders:state.orders.filter(o=>o.type==='march'&&o.to==='sol1').map(o=>({id:o.id,n:o.n,from:o.from,end:o.end})),first:state.site.sol0.troops,second:state.site.sol2.troops}));
 assert.deepEqual(result.orders.map(o=>[o.from,o.n]),[['sol0',80],['sol0',30],['sol2',15]]);
 assert.equal(new Set(result.orders.map(o=>o.id)).size,3);
 assert.equal(result.first,0);assert.equal(result.second,0);
 await page.evaluate(()=>tab('Army'));
 assert.equal(await page.locator('.field-line').count(),3);
 await page.locator('.field-line .map-goto').first().click();
 await page.evaluate(id=>armyInfo(id),result.orders[0].id);
 assert.match(await page.locator('#armyInfoForecast').innerText(),/Predicted battles at destination/);
 assert.equal(await page.locator('#armyInfoForecast .army-forecast-row').count(),3);
 await page.getByRole('button',{name:'Close army information'}).click();
}
try{
 // Desktop and mobile real Test Mode UI, no server calls.
 for(const [width,height,file] of [[1440,900,'desktop'],[390,844,'mobile']]){
  const page=await pageFor(width,height);
  await page.getByRole('button',{name:/Test Mode/}).click();
  await page.getByRole('button',{name:/3-player map/}).click();
  await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  await page.evaluate(()=>{state.site.sol1.owner='mire';state.site.sol1.def=20;state.site.sol1.troops=0;state.site.sol0.troops=110;state.site.sol2.troops=15;state.orders=[];tab('World Map');});
  await sendModern(page,'sol0',80,1);
  await sendModern(page,'sol0',30,2);
  await sendModern(page,'sol2',15,3);
  await assertOrders(page);
  await page.evaluate(()=>tab('Army'));
  await page.screenshot({path:'qa-screenshots/multiple-armies-'+file+'.png'});
  await page.close();
 }
 // Multiplayer UI calls the real server command handler using an isolated in-memory campaign fixture.
 for(const [name,engine] of [['modern',modern],['legacy',legacy]]){
  const page=await pageFor(1440,900),t=Date.now(),w=engine.createWorld(t,1234);w.raids={};
  w.site.sol1.owner='mire';w.site.sol1.troops=20;w.site.sol1.b.barracks=0;
  w.site.sol0.troops=110;w.site.sol2.troops=15;
  await page.exposeFunction('qaDispatch',(kind,payload)=>{
   try{engine.apply(w,'sol',kind,payload,t);return {outcome:{ok:true},state:engine.view(w,'sol',t)};}
   catch(e){return {outcome:{ok:false,message:e.message},state:engine.view(w,'sol',t)};}
  });
  await page.evaluate(s=>window.KingdomsLive.enter(s,(kind,payload)=>window.qaDispatch(kind,payload)),engine.view(w,'sol',t));
  if(name==='modern'){
   await sendModern(page,'sol0',80,1);await sendModern(page,'sol0',30,2);await sendModern(page,'sol2',15,3);
   await assertOrders(page);
  }else{
   for(const [from,n,count] of [['sol0',80,1],['sol0',30,2],['sol2',15,3]]){
    await page.evaluate(()=>{tab('World Map');chooseTarget('sol1');});
    const attack=page.getByRole('button',{name:'Order attack',exact:true});assert.equal(await attack.isEnabled(),true);await attack.click();
    await page.locator('#popupOrigin').selectOption(from);await page.locator('#popupTroops').fill(String(n));
    const confirm=page.locator('#popupAttackConfirm');assert.equal(await confirm.isEnabled(),true);await confirm.click();
    await page.waitForFunction(n=>state.orders.filter(o=>o.type==='march'&&o.to==='sol1').length===n,count);
   }
   assert.equal(w.orders.filter(o=>o.type==='march'&&o.to==='sol1').length,3);
  }
  assert.equal(w.site.sol0.troops,0);assert.equal(w.site.sol2.troops,0);
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('Multiple independent attacks on one destination passed in desktop and mobile Test Mode, modern multiplayer and legacy multiplayer.');
}finally{await browser.close();}
