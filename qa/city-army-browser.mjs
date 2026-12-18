import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createWorld,view} from '../multiplayer/engine-v36.mjs';
import {mkdirSync} from 'node:fs';
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}), errors=[];
mkdirSync('qa-screenshots',{recursive:true});
async function open(width,height){
 const page=await browser.newPage({viewport:{width,height}});
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"Offline QA"}}'}));
 await page.goto('http://127.0.0.1:8787',{waitUntil:'domcontentloaded'});
 return page;
}
async function start(page){
 await page.getByRole('button',{name:/Test Mode/}).click();
 await page.getByRole('button',{name:/3-player map/}).click();
 await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
 await page.getByRole('button',{name:'Kingdom',exact:true}).click();
}
try{
 for(const [width,height,file] of [[1440,900,'desktop'],[390,844,'mobile'],[320,700,'small-mobile']]){
  const page=await open(width,height); await start(page);
  const city=page.locator('.citycard[data-city="sol0"]');
  assert.equal(await city.locator('.building-idle').count(),1);
  assert.match(await page.locator('.realm-strip [aria-label^="Food production"]').innerText(),/\(\+1% growth\/day\)/);
  assert.deepEqual(await page.evaluate(()=>[foodGrowthModifier({food:500,consume:500}),foodGrowthModifier({food:400,consume:500}),foodGrowthModifier({food:0,consume:0})]),['+0%','−1%','+0%']);
  await city.locator('summary').click();
  assert.equal(await city.locator('.citytable-head').innerText(),'Building\nCurrent\nUpgraded\nCost');
  const barracks=city.locator('.cityrow').filter({hasText:'Barracks'});
  const expected=await page.evaluate(()=>buildCost(constructionLevel('sol0','barracks'),'sol0'));
  assert.equal(await barracks.locator('.city-cost').innerText(),String(expected));
  assert.equal(await barracks.getByRole('button',{name:'Build'}).count(),1);
  await city.scrollIntoViewIfNeeded();
  await page.screenshot({path:'qa-screenshots/cities-'+file+'.png'});
  const fit=await city.locator('.citytable').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,rows:[...e.querySelectorAll('.cityrow')].map(r=>[r.clientWidth,r.scrollWidth])}));
  assert.ok(fit.scroll<=fit.width+2,JSON.stringify(fit));
  await barracks.getByRole('button',{name:'Build'}).click();assert.match(await page.locator('#buildConfirmCost').innerText(),new RegExp(String(expected)));
  await page.getByRole('button',{name:'Confirm build'}).click();
  await city.locator('summary').click();assert.equal(await city.locator('.building-active').count(),1);assert.equal(await city.getAttribute('open'),null);
  await city.locator('.map-goto').click();assert.equal(await page.evaluate(()=>current),'World Map');assert.equal(await page.evaluate(()=>target),'sol0');
  await page.evaluate(()=>tab('Army'));
  await page.screenshot({path:'qa-screenshots/army-list-'+file+'.png'});
  await page.locator('.garrison-line .map-goto').first().click();assert.equal(await page.evaluate(()=>current),'World Map');
  if(file!=='small-mobile'){
   // An own reinforcement arrives alongside a detected hostile raid.
   const data=await page.evaluate(()=>{
    let dest=byId('sol0'),src=byId('sol1'),end=state.nextTick+H,now=world();
    state.site.sol0.troops=20;state.site.sol0.b.barracks=1;
    const order={id:'qa-reinforce',owner:myRealm,type:'transfer',from:src.id,to:dest.id,n:100,start:now,end,points:[[src.x,src.y],[dest.x,dest.y]],legs:[{hex:dest.hex,hours:(end-now)/H,arrivalHours:(end-now)/H}],hexes:[src.hex,dest.hex]};
    const camp=sites.find(s=>s.type==='barbarian'),enemy={...order,id:'qa-raid',type:'enemy',owner:camp.r,from:camp.id,n:80,raid:true,victim:myRealm,detected:true,points:[[camp.x,camp.y],[dest.x,dest.y]],hexes:[camp.hex,dest.hex]};
    state.orders=state.orders.filter(o=>o.type==='build');state.orders.push(order,enemy);
    tab('Army');const result=armyArrivalForecast(order);
    const saved=state.orders;state.orders=[order];const peaceful=armyForecastMarkup(order);state.orders=[enemy,order];const reversed=armyArrivalForecast(order);state.orders=saved;
    return {rows:result.rows.map(r=>({kind:r.kind,defenders:r.defenders,m:r.m})),tied:result.tied,peaceful,reversed:reversed.rows[0].defenders,expected:KingdomsV36.deterministicBattle(80,130,1,royalRates().strength)};
   });
   assert.match(data.peaceful,/No battle predicted/);assert.equal(data.reversed,30);assert.equal(data.tied,true);assert.equal(data.rows[0].kind,'reinforce');assert.equal(data.rows[1].defenders,130); assert.deepEqual(data.rows[1].m,data.expected);
   await page.locator('.field-line .map-goto').click();assert.equal(await page.evaluate(()=>current),'World Map');
   await page.evaluate(()=>document.getElementById('army-qa-reinforce').dispatchEvent(new MouseEvent('click',{bubbles:true})));
   assert.match(await page.locator('#armyInfoForecast').innerText(),/Predicted victor: Solgard/);
   assert.match(await page.locator('#armyInfoForecast').innerText(),/Simultaneous arrivals/);
   await page.screenshot({path:'qa-screenshots/army-forecast-'+file+'.png'});
   await page.getByRole('button',{name:'Close army information'}).click();
   if(file==='desktop'){await page.evaluate(()=>{tab('Kingdom');toggleStrategyLayout()});
   await page.locator('.citycard[data-city="sol0"] summary').click();
   await page.screenshot({path:'qa-screenshots/cities-classic.png'});}
  }
  await page.close();
 }
 // Multiplayer snapshot exposes no rival garrison. Check both unknown defense and own defense with unknown rival Warfare.
 const w=createWorld(Date.now(),1234),snapshot=view(w,'sol',w.processedThrough),page=await open(1440,900);
 await page.evaluate(s=>window.KingdomsLive.enter(s,async()=>({outcome:{ok:false}})),snapshot);
 const result=await page.evaluate(()=>{
  let start=world(),end=state.nextTick+H,own=byId('sol0'),rival=byId('alder0');
  let o={id:'own-hidden',type:'march',owner:myRealm,from:own.id,to:rival.id,n:100,start,end,points:[[own.x,own.y],[rival.x,rival.y]],legs:[{hex:rival.hex,hours:(end-start)/H,arrivalHours:(end-start)/H}],hexes:[own.hex,rival.hex]};
  let enemy={...o,id:'enemy-visible',type:'enemy',owner:'alder',from:rival.id,to:own.id,detected:true};
  state.orders.push(o,enemy);
  return [armyForecastMarkup(o),armyForecastMarkup(enemy)];
 });
 assert.match(result[0],/enemy garrison and Warfare are private/);assert.doesNotMatch(result[0],/Predicted victor/);
 assert.match(result[1],/Baseline victor/);assert.match(result[1],/Enemy Warfare is unknown/);
 await page.close();assert.deepEqual(errors,[]);
 console.log('City status, cost, food modifier, navigation, simultaneous-arrival forecasts, privacy and responsive layouts passed.');
}finally{await browser.close();}
