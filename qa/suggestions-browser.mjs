import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev';
async function api(path,token,data,expected=200){const res=await fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});const result=await res.json();assert.equal(res.status,expected,JSON.stringify(result));return result;}
let host,game,browser;
try{
 host=await api('/api/games',null,{name:'Alice',campaignName:'Suggestion QA',temporary:true,mapVersion:16},201);game='/api/games/'+host.lobby.id;
 const bob=await api(game+'/join',null,{name:'Bob'},201);
 const a=host.sessionToken,b=bob.sessionToken,path=game+'/suggestions';
 await api(game+'/claim',a,{kingdom:'sol'});await api(game+'/claim',b,{kingdom:'alder'});await api(game+'/start',a,{});
 const first={id:randomUUID(),text:'First idea: show rally points on the campaign map.'};
 const second={id:randomUUID(),text:'Add a compact trade history so we can review what we bought and sold over the last few days. Keep the existing trade rules unchanged.'};
 await api(path,a,first);await api(path,a,{...second,author:'Forged'});await api(path,b,{id:randomUUID(),text:'Show a breakdown of the resource income in each city, including bonuses from the council and innovations.'});
 const aliceRow=(await api(path,b)).entries.find(e=>e.id===first.id);assert.equal(aliceRow.author,'Alice');
 await api(path,null,{action:'delete',member:aliceRow.member,id:first.id},401);await api(path,randomUUID()+randomUUID(),{action:'delete',member:aliceRow.member,id:first.id},401);
 browser=await chromium.launch();
 for(const [name,token,viewport] of [['Bob',b,{width:390,height:844}],['Alice',a,{width:1440,height:1000}],['Narrow',b,{width:320,height:700}]]){
  const context=await browser.newContext({viewport}),page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({id,token,name})=>localStorage.setItem('kingdoms-multiplayer-sessions-v1',JSON.stringify({[id]:{id,token,name}})),{id:host.lobby.id,token,name});
  await page.route(pub+'/api/**',async route=>{const u=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+u.pathname+u.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
  await page.goto(base+'/?game='+host.lobby.id);await page.getByRole('button',{name:'Suggestion Box'}).click();await page.getByText(second.text,{exact:true}).waitFor();
  assert.ok(await page.locator('#mainMenu').isHidden());assert.ok(await page.locator('#suggestionForm').isHidden());assert.ok(await page.locator('#suggestionPage').evaluate(e=>e.getBoundingClientRect().width===innerWidth&&e.getBoundingClientRect().height>=innerHeight&&document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'qa-screenshots/v73-'+name+'-all.png',fullPage:true});
  await page.locator('#suggestionFilter').selectOption(aliceRow.member);assert.equal(await page.locator('#suggestionList .suggestion-entry').count(),name==='Alice'?1:2);assert.equal(await page.locator('#suggestionList strong').filter({hasText:'Bob'}).count(),0);
  await page.screenshot({path:'qa-screenshots/v73-'+name+'-filtered.png',fullPage:true});
  if(name==='Bob'){
    const row=page.locator('.suggestion-entry').filter({hasText:first.text});page.once('dialog',d=>d.accept());await row.getByRole('button',{name:'Delete suggestion by Alice'}).click();await page.getByText('Suggestion deleted.').waitFor();assert.equal(await row.count(),0);assert.equal(await page.locator('#suggestionFilter').inputValue(),aliceRow.member);
    await api(path,a,first);assert.ok(!(await api(path,a)).entries.some(e=>e.id===first.id));
  }
  if(name==='Alice'){
    assert.equal(await page.getByText(first.text,{exact:true}).count(),0);
    await page.getByRole('button',{name:'Add suggestion'}).click();await page.locator('#suggestionText').fill('Idea from Alice <script>');await page.locator('#suggestionSubmit').click();await page.getByText('Suggestion submitted.').waitFor();assert.ok(await page.locator('#suggestionForm').isHidden());assert.equal(await page.locator('#suggestionFilter').inputValue(),'');assert.equal(await page.locator('#suggestionList script').count(),0);
  }
  await page.getByRole('button',{name:'Back',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Enter campaign'}).isVisible());assert.deepEqual(errors,[]);await context.close();
 }
 assert.deepEqual((await api(path,b)).entries,(await api(path,a)).entries);assert.equal((await api(path,a)).entries.length,3);
 console.log('Full-page desktop/mobile/320px, player filter, shared deletion, retry and cross-device Worker checks passed');
}finally{await browser?.close();if(host)await api(game+'/delete',host.sessionToken,{confirm:host.lobby.id});}
