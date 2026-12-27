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
 await api(path,null,null,401);await api(path,randomUUID()+randomUUID(),null,401);
 await api(game+'/claim',a,{kingdom:'sol'});await api(game+'/claim',b,{kingdom:'alder'});await api(game+'/start',a,{});
 assert.deepEqual((await api(path,b)).entries,[]);
 const id=randomUUID();await api(path,a,{id,text:'First idea',author:'Forged'});await api(path,a,{id,text:'First idea'});assert.equal((await api(path,b)).entries.length,1);assert.equal((await api(path,b)).entries[0].author,'Alice');
 await api(path,b,{id:randomUUID(),text:' '},400);
 browser=await chromium.launch();
 for(const [name,token,viewport] of [['Bob',b,{width:390,height:844}],['Alice',a,{width:1440,height:1000}]]){
  const context=await browser.newContext({viewport}),page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({id,token,name})=>localStorage.setItem('kingdoms-multiplayer-sessions-v1',JSON.stringify({[id]:{id,token,name}})),{id:host.lobby.id,token,name});
  await page.route(pub+'/api/**',async route=>{const u=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;const response=await route.fetch({url:base+u.pathname+u.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});});
  await page.goto(base+'/?game='+host.lobby.id);await page.getByRole('button',{name:'Suggestion Box'}).click();await page.getByText('First idea',{exact:true}).waitFor();
  await page.locator('#suggestionText').fill('Idea from '+name+' <script>');await page.locator('#suggestionSubmit').click();await page.getByText('Suggestion submitted.').waitFor();
  assert.match(await page.locator('#suggestionList').innerText(),new RegExp('Idea from '+name));assert.equal(await page.locator('#suggestionList script').count(),0);
  assert.ok(await page.locator('#suggestionModal').evaluate(e=>e.scrollWidth<=e.clientWidth+1));await page.screenshot({path:'qa-screenshots/suggestions-'+name+'.png'});
  await page.getByRole('button',{name:'Close',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Enter campaign'}).isVisible());assert.deepEqual(errors,[]);await context.close();
 }
 assert.equal((await api(path,a)).entries.length,3);assert.deepEqual((await api(path,b)).entries,(await api(path,a)).entries);
 console.log('Authenticated Worker and two-device suggestion UI checks passed');
}finally{await browser?.close();if(host)await api(game+'/delete',host.sessionToken,{confirm:host.lobby.id});}
