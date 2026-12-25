import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev';
async function call(path,body,token,status=200){
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(result));return result;
}
const browser=await chromium.launch(),errors=[],created=[];
let host,guest,desktop;
async function pageFor(width,height){
 const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));
 await page.route(pub+'/api/**',async route=>{
  const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;
  const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});
 });
 await page.goto(base);return page;
}
const waitTitle=(page,title)=>page.waitForFunction(t=>document.getElementById('multiplayerTitle').textContent===t,title);
async function connect(page,mode,user){
 await page.getByRole('button',{name:new RegExp('^'+mode+' game')}).click();
 await page.getByLabel('Username',{exact:true}).fill(user);
 await page.getByRole('button',{name:'Connect username'}).click();
 await waitTitle(page,mode+' game');
 const notes=page.locator('#whatsNewModal');if(await notes.isVisible()){await page.locator('#whatsNewDismiss').check();await page.locator('#whatsNewContinue').click();await notes.waitFor({state:'hidden'});}
}
const directory=async()=>await call('/api/games');
try{
 assert.equal((await call('/api/health')).campaignDirectoryVersion,1);
 const cap=await call('/api/capacity');
 await call('/api/games',{name:'Invalid',campaignName:'   ',listed:true,temporary:true},undefined,400);
 assert.equal((await call('/api/capacity')).used,cap.used);
 const privateGame=await call('/api/games',{name:'Private host',campaignName:'Hidden test',listed:false,temporary:true},undefined,201);created.push(privateGame);
 const old=await call('/api/games',{name:'Legacy host',temporary:true},undefined,201);created.push(old);
 assert.equal(old.lobby.campaignName,null);
 const alternate=await call('/api/games',{name:'Other host',campaignName:'War of the Three Crowns',listed:true,mapVersion:17,temporary:true},undefined,201);created.push(alternate);
 host=await pageFor(1440,900);
 await connect(host,'Host','named-host');
 const name=host.getByLabel('Game name',{exact:true});
 await host.getByRole('button',{name:'Create lobby'}).click();
 assert.match(await host.locator('#multiplayerStatus').innerText(),/Enter a game name/);
 await name.fill('The Winter Crown');
 await host.getByLabel('Show in Join Game list').isChecked().then(assert.ok);
 await host.locator('#mpTemporary').check();
 await host.waitForFunction(()=>[...document.querySelectorAll('#mpMapVersion option')].every(o=>!o.disabled));
 await host.screenshot({path:'qa-screenshots/named-host-desktop.png'});
 const creation=host.waitForResponse(r=>new URL(r.url()).pathname==='/api/games'&&r.request().method()==='POST'&&r.status()===201);
 await host.getByRole('button',{name:'Create lobby'}).click();
 const hosted=await (await creation).json();created.push(hosted);
 await waitTitle(host,'The Winter Crown');
 assert.equal(hosted.lobby.campaignName,'The Winter Crown');assert.equal(hosted.lobby.listed,true);
 assert.equal((await call('/api/games/'+hosted.lobby.id,undefined,hosted.sessionToken)).campaignName,'The Winter Crown');
 let listing=await directory();assert.deepEqual(listing.campaigns.map(g=>g.campaignName),['The Winter Crown','War of the Three Crowns']);
 assert.ok(!JSON.stringify(listing).includes('Private host'));assert.ok(!JSON.stringify(listing).includes('Hidden test'));assert.ok(!JSON.stringify(listing).includes(old.lobby.id));assert.ok(!JSON.stringify(listing).includes(hosted.sessionToken));assert.ok(!Object.hasOwn(listing.campaigns[0],'invitation'));assert.ok(!Object.hasOwn(listing.campaigns[0],'players'));
 guest=await pageFor(390,844);await connect(guest,'Join','named-guest');
 const winter=guest.locator('.campaign-list-row').filter({hasText:'The Winter Crown'});
 await winter.waitFor();assert.match(await winter.innerText(),/3-player map · 1\/3 players · Waiting for players/);
 assert.equal(await guest.locator('.campaign-list-row').count(),2);
 await guest.screenshot({path:'qa-screenshots/named-join-mobile.png'});
 desktop=await pageFor(1440,900);await connect(desktop,'Join','named-desktop');await desktop.locator('.campaign-list-row').filter({hasText:'The Winter Crown'}).waitFor();
 await desktop.screenshot({path:'qa-screenshots/named-join-desktop.png'});
 await winter.getByRole('button',{name:'Join',exact:true}).click();await waitTitle(guest,'The Winter Crown');
 listing=await directory();assert.equal(listing.campaigns.find(g=>g.id===hosted.lobby.id).playerCount,2);
 // A saved name is restored on another visit to Continue.
 await guest.locator('#menuMultiplayer').getByRole('button',{name:'Back',exact:true}).click();
 await guest.getByRole('button',{name:/^Continue Resume/}).click();
 await guest.locator('.save-detail strong').filter({hasText:'The Winter Crown'}).waitFor();
 await guest.screenshot({path:'qa-screenshots/named-continue-mobile.png'});
 // Ensure existing invitation-only routes work.
 const invited=await call('/api/join/'+privateGame.lobby.invitation.code,{name:'Invited'},undefined,201);assert.equal(invited.lobby.campaignName,'Hidden test');
 const last=await call('/api/games/'+hosted.lobby.id+'/join',{name:'Last'},undefined,201);
 listing=await directory();assert.equal(listing.campaigns.find(g=>g.id===hosted.lobby.id).joinable,false);
 await desktop.getByRole('button',{name:'Refresh',exact:true}).click();await desktop.locator('.campaign-list-row').filter({hasText:'The Winter Crown'}).getByRole('button',{name:'Full',exact:true}).waitFor();assert.ok(await desktop.locator('.campaign-list-row').filter({hasText:'The Winter Crown'}).getByRole('button',{name:'Full',exact:true}).isDisabled());
 await call('/api/games/'+alternate.lobby.id+'/claim',{kingdom:'sol'},alternate.sessionToken);
 await call('/api/games/'+alternate.lobby.id+'/start',{},alternate.sessionToken);
 listing=await directory();assert.equal(listing.campaigns.find(g=>g.id===alternate.lobby.id).status,'running');assert.equal(listing.campaigns.find(g=>g.id===alternate.lobby.id).joinable,false);
 await desktop.getByRole('button',{name:'Refresh',exact:true}).click();await desktop.locator('.campaign-list-row').filter({hasText:'War of the Three Crowns'}).getByRole('button',{name:'Running',exact:true}).waitFor();
 await call('/api/games/'+alternate.lobby.id+'/delete',{confirm:alternate.lobby.id},alternate.sessionToken);created.splice(created.indexOf(alternate),1);
 assert.ok(!(await directory()).campaigns.some(g=>g.id===alternate.lobby.id));
 // Mobile host form can fit without horizontal overflow.
 await desktop.close();desktop=await pageFor(390,844);await connect(desktop,'Host','named-mobilehost');
 await desktop.getByLabel('Game name',{exact:true}).fill('Realm of the North');
 assert.ok(await desktop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await desktop.screenshot({path:'qa-screenshots/named-host-mobile.png'});
 assert.deepEqual(errors,[]);
 console.log('Named lobby host, list, join, continue, privacy, capacity, full/running and delete verified.');
}finally{
 for(const c of created.reverse()){try{await call('/api/games/'+c.lobby.id+'/delete',{confirm:c.lobby.id},c.sessionToken);}catch(e){console.error(e.message);}}
 await browser.close();
}
