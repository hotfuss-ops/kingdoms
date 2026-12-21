import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8787',browser=await chromium.launch();
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
  const p=await browser.newPage({viewport}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base);
  await p.getByRole('button',{name:/^Test Mode/}).click();
  await p.getByRole('button',{name:/^3-player map/}).click();
  await p.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  await p.evaluate(()=>tab('Kingdom Council'));
  const council=p.locator('#content');
  assert.equal(await council.locator('.council-seat').count(),6);
  assert.equal(await council.locator('.council-seat-mobile').count(),6);
  assert.equal(await council.locator('.vignette').count(),0);
  assert.doesNotMatch(await council.innerText(),/Ambassador/);
  const selector=council.locator('#advisor-mobile-architect:visible');
  await (await selector.count()?selector:council.locator('#advisor-architect')).click();
  const confirm=p.locator('#councilConfirmModal');
  assert.match(await confirm.innerText(),/Grand Architect/);
  await confirm.locator('button').last().click();
  await p.waitForFunction(()=>state.council.seats.architect);
  assert.equal(await p.evaluate(()=>buildMinutes(1,state.council)),285);
  await p.screenshot({path:'qa-screenshots/council-'+name+'.png'});
  await p.evaluate(()=>tab('Kingdom'));
  const city=p.locator('.citycard[data-city="sol0"]');
  assert.equal(await city.locator('.citybadge img.settlement-art').count(),1);
  await city.locator('summary').click();
  const b=city.locator('.cityrow').filter({hasText:'Fortification'}).getByRole('button',{name:'Build',exact:true});
  await b.click();
  const modal=p.locator('#buildConfirmModal');
  assert.match(await modal.innerText(),/4h 45m/);
  await modal.getByRole('button',{name:'Cancel'}).click();
  await p.screenshot({path:'qa-screenshots/city-art-'+name+'.png'});
  await p.evaluate(()=>tab('Game Overview'));
  const guide=p.locator('.combat-guide');
  assert.match(await guide.innerText(),/99 · winner/);
  assert.ok(await guide.evaluate(el=>[...el.querySelectorAll('table')].every(t=>t.scrollWidth<=t.clientWidth+1&&t.getBoundingClientRect().right<=el.getBoundingClientRect().right+1)));
  await guide.locator('.combat-step').first().scrollIntoViewIfNeeded();
  await p.screenshot({path:'qa-screenshots/combat-guide-'+name+'.png'});
  assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await browser.close();}
