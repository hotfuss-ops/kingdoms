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
async function city(page){await page.evaluate(()=>tab('Kingdom'));const c=page.locator('.citycard[data-city="sol0"]');if(await c.getAttribute('open')===null)await c.locator('summary').click();return c;}
async function fortRow(page){const c=await city(page);return c.locator('.cityrow').filter({hasText:'Fortification'});}
async function start(page){
 await page.getByRole('button',{name:/Test Mode/}).click();await page.getByRole('button',{name:/3-player map/}).click();await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
}
try{
 for(const [width,height,file] of [[1440,900,'desktop'],[390,844,'mobile'],[320,700,'small-mobile']]){
  const page=await open(width,height);await start(page);
  if(file==='desktop'){
   const old=await page.evaluate(()=>{
    const v=TestSaves.create('Old world',state,rules,formulas,world());for(const a of Object.values(v.state.site))delete a.b.fortification;
    TestSaves.check(v,sites.map(s=>s.id),Object.keys(regions),Object.keys(buildings),Object.keys(rules),Object.keys(DEFAULT_FORMULAS),DEFAULT_RULES);
    openMainMenu();enterTest(v);return state.site.sol0.b.fortification;
   });assert.equal(old,0);
  }
  const row=await fortRow(page);
  assert.match(await row.locator('.city-current').innerText(),/\+0%/);assert.match(await row.locator('.city-upgraded').innerText(),/\+2.5%/);assert.equal(await row.locator('.city-cost') .innerText(),'360');
  await row.scrollIntoViewIfNeeded();await page.screenshot({path:'qa-screenshots/fortification-before-'+file+'.png'});
  const fit=await row.evaluate(r=>({w:r.clientWidth,s:r.scrollWidth,c:[...r.children].map(c=>[c.clientWidth,c.scrollWidth])}));assert.ok(fit.s<=fit.w+2,JSON.stringify(fit));
  await row.getByRole('button',{name:'Build'}).click();assert.equal(await page.locator('#buildConfirmTitle').innerText(),'Fortification');assert.match(await page.locator('#buildConfirmCost').innerText(),/360/);
  await page.getByRole('button',{name:'Confirm build'}).click();
  assert.equal(await page.evaluate(()=>state.site.sol0.b.fortification),0);
  assert.match(await page.locator('.citycard[data-city="sol0"] .city-construction').getAttribute('title'),/Fortification/);
  await page.evaluate(()=>advance(6));
  assert.equal(await page.evaluate(()=>state.site.sol0.b.fortification),1);
  assert.match(await row.locator('.city-current').innerText(),/\+2.5%/);assert.match(await row.locator('.city-upgraded').innerText(),/\+5%/);
  assert.match(await page.locator('.citycard[data-city="sol0"] .city-yield[data-resource="shield"]').innerText(),/\+2.5%/);
  await row.scrollIntoViewIfNeeded();await page.screenshot({path:'qa-screenshots/fortification-after-'+file+'.png'});
  if(file==='desktop'){
   const result=await page.evaluate(()=>{
    const s=byId('sol1'),a=state.site[s.id],camp=sites.find(x=>x.type==='barbarian'),now=world(),end=now+H*2;
    a.troops=39;a.b.barracks=0;a.b.fortification=0;
    const raid={id:'fort-raid',type:'enemy',owner:camp.r,raid:true,victim:myRealm,from:camp.id,to:s.id,n:41,start:now,end,points:[[camp.x,camp.y],[s.x,s.y]],legs:[{hex:s.hex,hours:2,arrivalHours:2}],hexes:[camp.hex,s.hex],detected:true};
    const build={id:'fort-build',type:'build',to:s.id,building:'fortification',start:now,end:now+H};
    state.orders=[raid,build];
    const forecast=armyArrivalForecast(raid).rows[0];const markup=armyForecastMarkup(raid);
    build.end=end+H;const late=armyArrivalForecast(raid).rows[0];build.end=end-H;
    finish(build);finishRaid(raid);
    const actual=a.troops;
    a.troops=39;finishEnemy({...raid,raid:false});const enemyResult=a.troops;
    return {forecast:forecast.m,level:forecast.fort,markup,late:late.m,actual,enemyResult};
   });
   assert.equal(result.level,1);assert.equal(result.forecast.won,false);assert.equal(result.late.won,true);assert.match(result.markup,/Fortification \+2.5%/);assert.equal(result.actual,1);assert.equal(result.enemyResult,1);
   await page.evaluate(()=>{tab('Admin');$('labA').value=41;$('labD').value=39;$('labFort').value=1;combatLab();});
   assert.match(await page.locator('#combatLab').innerText(),/Defender/);
  }
  await page.close();
 }
 // Actual authenticated command handler, but only in isolated fixture worlds.
 for(const [name,e] of [['modern',modern],['legacy',legacy]]){
  const page=await open(1440,900),t=Date.now(),w=e.createWorld(t,1234);w.raids={};delete w.site.sol0.b.fortification;
  await page.exposeFunction('qaDispatch',(kind,payload)=>{
   try{e.apply(w,'sol',kind,payload,t);return {outcome:{ok:true},state:e.view(w,'sol',t)};}
   catch(err){return {outcome:{ok:false,message:err.message},state:e.view(w,'sol',t)};}
  });
  await page.evaluate(s=>window.KingdomsLive.enter(s,(kind,payload)=>window.qaDispatch(kind,payload)),e.view(w,'sol',t));
  const row=await fortRow(page);assert.match(await row.locator('.city-current').innerText(),/\+0%/);
  await row.getByRole('button',{name:'Build'}).click();await page.getByRole('button',{name:'Confirm build'}).click();
  await page.waitForFunction(()=>state.orders.some(o=>o.type==='build'&&o.building==='fortification'));
  const order=w.orders.find(o=>o.type==='build');assert.equal(order.building,'fortification');
  e.advance(w,order.end);
  await page.evaluate(s=>window.KingdomsLive.receive(s),e.view(w,'sol',order.end));
  assert.match(await row.locator('.city-current').innerText(),/\+2.5%/);assert.equal(w.site.sol0.b.fortification,1);
  assert.ok(!('b' in e.view(w,'alder',order.end).site.sol0));
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('Fortification UI, cost, completion, old saves, exact forecast with scheduled construction, raids, enemy battles and both multiplayer engines passed.');
}finally{await browser.close();}
