import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
const browser=await chromium.launch(),errors=[];
mkdirSync('qa-screenshots',{recursive:true});
try{
 for(const [width,height,map] of [[1440,900,3],[390,844,8]]){
  const page=await browser.newPage({viewport:{width,height}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"Offline QA"}}'}));
  await page.goto('http://127.0.0.1:8787',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Test Mode/}).click();
  await page.getByRole('button',{name:new RegExp('^'+map+'-player map')}).click();
  await page.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  const city=await page.evaluate(()=>{
   const from=towns()[0],to=own().find(s=>s.id!==from.id&&s.type!=='land'&&route(from.id,s.id)?.hours);
   if(!to)throw Error('Missing fixture destination');
   const start=world(),r=route(from.id,to.id),o={id:'qa-compact',type:'transfer',owner:myRealm,from:from.id,to:to.id,n:100,...routeOrder(r,start)};
   state.site[from.id].troops=250;state.orders=[o];tab('World Map');focusMap(from.id);closeMapPopup();drawArmies();
   return from.id;
  });
  const result=await page.evaluate(city=>{
   const army=document.getElementById('army-qa-compact'),site=document.getElementById('site-'+city),stationed=document.querySelector('.stationed-army[data-site="'+city+'"]');
   const matrix=army.transform.baseVal.consolidate().matrix,p=timedPosition(state.orders[0]),point=(el,x,y)=>{const a=new DOMPoint(x,y).matrixTransform(el.getScreenCTM());return {x:a.x,y:a.y};};
   const badge=point(army,0,33);
   const uncovered=[];
   for(let x=-20;x<=20;x+=4)for(let y=-20;y<=20;y+=4){const q=point(site,x,y);if(document.elementFromPoint(q.x,q.y)?.closest('.site')===site)uncovered.push(q);}
   return {scale:matrix.a,expected:mapIconScale()*.72,stationed:stationed.transform.baseVal.consolidate().matrix.a,positionError:Math.hypot(matrix.e-p.x,matrix.f-p.y),arrow:getComputedStyle(army.querySelector('.direction')).pointerEvents,badge,uncovered,hitBadge:document.elementFromPoint(badge.x,badge.y)?.closest('.soldier')===army};
  },city);
  assert.ok(Math.abs(result.scale-result.expected)<.00001);
  assert.ok(result.scale<result.stationed);
  assert.ok(result.positionError<.1);
  assert.equal(result.arrow,'none');
  assert.ok(result.hitBadge,JSON.stringify(result));
  assert.ok(result.uncovered.length>0,JSON.stringify(result));
  await page.screenshot({path:'qa-screenshots/compact-'+width+'.png'});
  await page.mouse.click(result.badge.x,result.badge.y);
  assert.equal(await page.locator('#armyInfoModal').evaluate(e=>e.open),true);
  await page.getByRole('button',{name:'Close army information'}).click();
  const click=result.uncovered[0];await page.mouse.click(click.x,click.y);
  assert.equal(await page.evaluate(()=>target),city);
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('Compact march scale, position, army badge clicks and exposed town clicks verified across desktop and mobile.');
}finally{await browser.close();}
