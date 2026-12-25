import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import * as E from '../multiplayer/engine-v36.mjs';

const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev';
const username='qa-patch-'+randomUUID().slice(0,8);
const auth=createHash('sha256').update('kingdoms-account-v1:auth:'+username).digest('hex');
const browser=await chromium.launch(process.env.KINGDOMS_CHROMIUM?{executablePath:process.env.KINGDOMS_CHROMIUM,args:['--no-sandbox']}:{});
const errors=[];
async function req(data,expected=200){
 const response=await fetch(base+'/api/account',{method:data?'POST':'GET',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
 assert.equal(response.status,expected);return response.json();
}
async function device(viewport,extraPatch=false){
 const context=await browser.newContext({viewport}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(pub+'/api/**',async route=>{
  const u=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;
  const response=await route.fetch({url:base+u.pathname+u.search,headers});
  await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});
 });
 if(extraPatch)await page.route('**/multiplayer-client.js?*',async route=>{
  const response=await route.fetch();const body=(await response.text()).replace('const PATCH_NOTES=[','const PATCH_NOTES=[{version:71,date:"Future test",changes:["Future improvement"]},');
  await route.fulfill({response,body});
 });
 await page.goto(base);await page.waitForFunction(()=>window.Multiplayer);
 return page;
}
const modal=p=>p.locator('#whatsNewModal');
async function connect(page,name){
 await page.evaluate(()=>Multiplayer.show('resume'));
 await page.getByRole('textbox',{name:'Username'}).fill(name);
 await page.getByRole('button',{name:'Connect username'}).click();
 await page.waitForFunction(()=>document.getElementById('multiplayerStatus').textContent.includes('Username connected.'));
}
async function dismiss(page,remember){
 await modal(page).waitFor({state:'visible'});
 if(remember)await page.locator('#whatsNewDismiss').check();
 await page.locator('#whatsNewContinue').click();
 await modal(page).waitFor({state:'hidden'});
}
const desktop={width:1440,height:1000},mobile={width:390,height:844};
try{
 const pc=await device(desktop);await connect(pc,username);
 await modal(pc).waitFor({state:'visible'});assert.match(await modal(pc).innerText(),/V70/);
 await pc.screenshot({path:'qa-screenshots/v70-notes-desktop.png'});
 await dismiss(pc,false);assert.equal((await req()).dismissedPatchThrough,0);
 await pc.reload();await dismiss(pc,true);assert.equal((await req()).dismissedPatchThrough,70);
 await req({action:'dismissPatchNotes',version:69});assert.equal((await req()).dismissedPatchThrough,70);
 await req({action:'dismissPatchNotes',version:-1},400);
 const phone=await device(mobile);await connect(phone,'  '+username.toUpperCase()+'  ');assert.equal(await modal(phone).isVisible(),false);
 await phone.reload();await phone.waitForTimeout(600);assert.equal(await modal(phone).isVisible(),false);
 const other=await device(mobile);await connect(other,username+'-b');
 await modal(other).waitFor({state:'visible'});await other.screenshot({path:'qa-screenshots/v70-notes-mobile.png'});await dismiss(other,false);
 const future=await device(mobile,true);await connect(future,username);
 await modal(future).waitFor({state:'visible'});assert.match(await modal(future).innerText(),/Future improvement/);assert.doesNotMatch(await modal(future).innerText(),/V70/);await dismiss(future,false);
 // Real engine snapshots, not production campaigns. Same-site order-only changes
 // must update the persistent map, and enemy projects must not be visible.
 const now=Date.now(),w=E.createWorld(now,1234,{},16),own='sol0',rival='alder0';
 const idle=E.view(w,'sol',now);
 E.apply(w,'sol','BUILD',{siteId:own,building:'barracks'},now);
 E.apply(w,'alder','BUILD',{siteId:rival,building:'barracks'},now);
 const building=E.view(w,'sol',now);
 assert.ok(building.orders.some(o=>o.type==='build'&&o.to===own));assert.ok(!building.orders.some(o=>o.type==='build'&&o.to===rival));
 E.advance(w,now+24*E.H);const completed=E.view(w,'sol',now+24*E.H);
 for(const [name,viewport] of [['desktop',desktop],['mobile',mobile]]){
  const p=await device(viewport);
  await p.evaluate(s=>enterMultiplayer(s,()=>Promise.reject(Error('Read-only QA'))),idle);
  const marker=p.locator('#constructionLayer [data-site="'+own+'"]');
  assert.equal(await marker.count(),0);
  await p.evaluate(s=>receiveMultiplayer(s),building);
  assert.equal(await marker.count(),1);assert.equal(await p.locator('#constructionLayer [data-site="'+rival+'"]').count(),0);
  await p.evaluate(id=>focusMap(id),own);
  await p.screenshot({path:'qa-screenshots/v70-hammer-'+name+'.png'});
  await p.evaluate(s=>receiveMultiplayer(s),completed);
  assert.equal(await marker.count(),0);
  await p.evaluate(()=>openMainMenu());
  await p.evaluate(()=>startTest(16));await p.waitForFunction(()=>!document.getElementById('gameShell').hidden);
  assert.equal(await marker.count(),0);
  await p.evaluate(()=>build('sol0','barracks'));assert.equal(await marker.count(),1);
  await p.evaluate(()=>advance(24));assert.equal(await marker.count(),0);
 }
 assert.deepEqual(errors,[]);
 console.log('V70 desktop/mobile construction start and completion, privacy, username dismissal, cross-device, future release and stale-write checks passed.');
}finally{await browser.close();}
