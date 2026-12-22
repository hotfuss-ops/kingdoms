import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as modern from '../multiplayer/engine-v36.mjs';
import * as legacy from '../multiplayer/engine.mjs';
import {mkdirSync} from 'node:fs';
const browser=await chromium.launch(),errors=[];
mkdirSync('qa-screenshots',{recursive:true});
async function open(width,height){
 const page=await browser.newPage({viewport:{width,height}});
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"Offline QA"}}'}));
 await page.goto('http://127.0.0.1:8787',{waitUntil:'domcontentloaded'});
 return page;
}
async function city(page,id='sol0'){
 await page.evaluate(()=>tab('Kingdom'));const c=page.locator('.citycard[data-city="'+id+'"]');if(await c.getAttribute('open')===null)await c.locator('summary').click();return c;
}
async function start(page){
 await page.getByRole('button',{name:/Test Mode/}).click();await page.getByRole('button',{name:/3-player map/}).click();await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
}
try{
 for(const [width,height,file] of [[1440,900,'desktop'],[390,844,'mobile'],[320,700,'small-mobile']]){
  const page=await open(width,height);await start(page);
  const c=await city(page),fort=c.locator('.cityrow').filter({hasText:'Fortification'}),bar=c.locator('.cityrow').filter({hasText:'Barracks'});
  assert.equal(await bar.locator('.city-cost').innerText(),'421');
  assert.equal(await fort.locator('.city-cost').innerText(),'360');
  assert.match(await fort.locator('.city-cost .city-output').getAttribute('title'),/Base 300 gold \+ 20% city development \(4 completed levels\)/);
  await fort.scrollIntoViewIfNeeded();await page.screenshot({path:'qa-screenshots/development-'+file+'.png'});
  const other=await city(page,'sol1');assert.equal(await other.locator('.cityrow').filter({hasText:'Fortification'}).locator('.city-cost').innerText(),'315');
  await fort.getByRole('button',{name:'Build'}).click();assert.match(await page.locator('#buildConfirmCost').innerText(),/360/);
  await page.getByRole('button',{name:'Confirm build'}).click();assert.equal(await page.evaluate(()=>state.gold),640);
  assert.equal(await fort.locator('.city-cost').innerText(),'Paid');
  await page.evaluate(()=>advance(6));assert.equal(await fort.locator('.city-cost').innerText(),'439');
  if(file!=='small-mobile'){
   // An army departs on day 1 and arrives on day 2. A neutral city's new level is applied at arrival, not departure.
   const fixture=await page.evaluate(()=>{
    state.orders=[];state.start=world()-22*H;
    const dest=byId('sol1');state.site.sol1.owner='mire';state.site.sol1.def=100;state.site.sol1.troops=0;state.site.sol1.b.barracks=0;state.site.sol1.b.fortification=0;state.site.sol0.troops=105;
    tab('World Map');const r=route('sol0',dest.id);return {current:neutralLevel(),arrival:neutralLevel(world()+Math.round(r.hours*H)),hours:r.hours};
   });assert.equal(fixture.current,1);assert.equal(fixture.arrival,2);
   await page.evaluate(()=>{chooseTarget('sol0');selectArmyOrigin('sol0');chooseTarget('sol1');});
   await page.locator('#popupTroops').fill('105');
   assert.match(await page.locator('#movePreview').innerText(),/Neutral Warfare Lv. 2 at arrival/);
   await page.screenshot({path:'qa-screenshots/neutral-preview-'+file+'.png'});
   await page.locator('#moveConfirm').click();await page.waitForFunction(()=>state.orders.some(o=>o.type==='march'&&o.to==='sol1'));
   const result=await page.evaluate(()=>{const o=state.orders.find(o=>o.type==='march'&&o.to==='sol1');const f=armyArrivalForecast(o);armyInfo(o.id);return {id:o.id,m:f.rows[0].m,expected:KingdomsV36.deterministicBattle(105,100,combatStrength(myRealm,o.end,true,o.n),2)};});
   assert.deepEqual(result.m,result.expected);assert.match(await page.locator('#armyInfoForecast').innerText(),/Neutral Warfare Lv. 2/);
   await page.screenshot({path:'qa-screenshots/neutral-arrival-'+file+'.png'});
   await page.getByRole('button',{name:'Close army information'}).click();
   const actual=await page.evaluate(id=>{const o=state.orders.find(o=>o.id===id);state.orders=state.orders.filter(x=>x.id!==id);finish(o);return state.reports.find(r=>r.battle?.site==='sol1').battle;},result.id);
   assert.equal(actual.won,result.expected.won);assert.equal(actual.as,result.expected.as);assert.equal(actual.ds,result.expected.ds);
   // Test a raid from a neutral region on day 5, with a matching predicted and actual outcome.
   const raid=await page.evaluate(()=>{
    const dest=byId('sol0'),camp=sites.find(s=>s.type==='barbarian'),now=world();state.start=now-4*24*H;state.site.sol0.troops=100;state.site.sol0.b.barracks=0;state.site.sol0.b.fortification=0;
    const o={id:'neutral-warfare-raid',type:'enemy',owner:camp.r,raid:true,victim:myRealm,from:camp.id,to:dest.id,n:105,start:now,end:now+H,points:[[camp.x,camp.y],[dest.x,dest.y]],legs:[{hex:dest.hex,hours:1,arrivalHours:1}],hexes:[camp.hex,dest.hex],detected:true};
    state.orders=[o];const forecast=armyArrivalForecast(o).rows[0].m,expected=KingdomsV36.deterministicBattle(105,100,5,combatStrength(myRealm,o.end,false));finishRaid(o);return {forecast,expected,actual:state.site.sol0.troops};
   });assert.deepEqual(raid.forecast,raid.expected);assert.equal(raid.actual,raid.expected.ds);
  }
  await page.close();
 }
 // Actual server command implementation via disconnected fixtures.
 for(const [name,e] of [['modern',modern],['legacy',legacy]]){
  const page=await open(1440,900),t=Date.now(),w=e.createWorld(t,1234);w.raids={};
  await page.exposeFunction('qaDispatch',(kind,payload)=>{
   try{e.apply(w,'sol',kind,payload,t);return {outcome:{ok:true},state:e.view(w,'sol',t)};}
   catch(err){return {outcome:{ok:false,message:err.message},state:e.view(w,'sol',t)};}
  });
  await page.evaluate(s=>window.KingdomsLive.enter(s,(kind,payload)=>window.qaDispatch(kind,payload)),e.view(w,'sol',t));
  const c=await city(page),fort=c.locator('.cityrow').filter({hasText:'Fortification'});
  assert.equal(await fort.locator('.city-cost').innerText(),'360');
  await fort.getByRole('button',{name:'Build'}).click();await page.getByRole('button',{name:'Confirm build'}).click();
  await page.waitForFunction(()=>state.orders.some(o=>o.type==='build'&&o.building==='fortification'));
  assert.equal(w.realms.sol.gold,640);const o=w.orders.at(-1);e.advance(w,o.end);
  await page.evaluate(s=>window.KingdomsLive.receive(s),e.view(w,'sol',o.end));
  assert.equal(await fort.locator('.city-cost').innerText(),'439');
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('City development costs and UI, completed-level surcharge, neutral Warfare arrival forecasts, real solo attacks/raids and both multiplayer commands passed.');
}finally{await browser.close();}
