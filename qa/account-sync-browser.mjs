import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev';
const KEY='kingdoms-beta-account-cache-v1';
const username='qa-sync-'+randomUUID().slice(0,8),nickname='Different Player Name',campaign='Cross-device QA';
const auth=createHash('sha256').update('kingdoms-account-v1:auth:'+username).digest('hex');
async function req(path,data,token,expected=200){
 const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});
 assert.equal(r.status,expected,path);return r.json();
}
const browser=await chromium.launch();
const errors=[];
async function device(viewport){
 const context=await browser.newContext({viewport}),page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(pub+'/api/**',async route=>{
  const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;
  const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});
 });
 await page.goto(base);await page.waitForFunction(()=>window.Multiplayer);
 return page;
}
const status=page=>page.locator('#multiplayerStatus');
async function waitStatus(page,needle){await page.waitForFunction(n=>document.getElementById('multiplayerStatus').textContent.includes(n),needle);}
const saved=(page,id)=>page.evaluate(([k,id])=>JSON.parse(localStorage.getItem(k)||'{}')[id],[KEY,id]);
async function connect(page,name){
 await page.evaluate(()=>Multiplayer.show('resume'));
 await page.getByRole('textbox',{name:'Username'}).fill(name);await page.getByRole('button',{name:'Connect username'}).click();await waitStatus(page,'Username connected.');
 const notes=page.locator('#whatsNewModal');if(await notes.isVisible()){await page.locator('#whatsNewDismiss').check();await page.locator('#whatsNewContinue').click();await notes.waitFor({state:'hidden'});}
}
async function openContinue(page){await page.evaluate(()=>Multiplayer.show('resume'));await waitStatus(page,'linked to ');}
async function sync(page){await page.getByRole('button',{name:'Sync',exact:true}).click();await page.waitForFunction(()=>document.getElementById('multiplayerStatus').textContent.includes('linked to '));}
let id,hostToken;
try{
 const created=await req('/api/games',{name:'QA Host',campaignName:campaign,mapVersion:16,temporary:true,listed:false},undefined,201);
 id=created.lobby.id;hostToken=created.sessionToken;
 const path='/api/games/'+id;
 await req(path+'/claim',{kingdom:'sol'},hostToken);
 const phone=await device({width:390,height:844});await connect(phone,username);
 await phone.evaluate(()=>Multiplayer.show('join'));
 await phone.getByRole('textbox',{name:'Player name'}).fill(nickname);
 await phone.getByRole('textbox',{name:'Campaign code'}).fill(id);
 await phone.locator('#multiplayerBody form').getByRole('button',{name:'Join game',exact:true}).click();
 await phone.getByRole('button',{name:'Alderhold — Available'}).click();
 await phone.getByRole('button',{name:'Alderhold — Your kingdom'}).waitFor();
 const original=await saved(phone,id);assert.ok(original?.token);assert.equal(original.name,nickname);assert.equal(original.unsynced,undefined);
 const account=await req('/api/account',undefined,auth);assert.equal(account.sessions.length,1);assert.equal(account.sessions[0].id,id);
 // Recovery may only insert a missing link, not overwrite a concurrent/existing record.
 await req('/api/account',{action:'link',id,ciphertext:account.sessions[0].ciphertext},auth,409);
 await req(path+'/start',{},hostToken);
 // Fresh PC can sign in using the same normalized account username, distinct from nickname.
 const pc=await device({width:1440,height:1000});await connect(pc,'  '+username.toUpperCase()+'  ');
 assert.equal((await saved(pc,id)).token,original.token);await pc.getByRole('button',{name:'Reconnect'}).click();
 await pc.getByRole('button',{name:'Enter campaign'}).click();
 await pc.locator('#campaignPlayers').getByText(nickname+' (you)',{exact:true}).waitFor();
 await pc.screenshot({path:'qa-screenshots/normal-desktop.png'});
 // Reproduce the reported symptom: a valid phone token with no unsynced flag,
 // but its encrypted link is absent from the account. Only the test account is changed.
 await req('/api/account',{action:'remove',id},auth);
 assert.equal((await req('/api/account',undefined,auth)).sessions.length,0);
 const fresh=await device({width:1440,height:1000});await connect(fresh,username);
 await sync(fresh);assert.equal(await fresh.getByRole('button',{name:'Reconnect'}).count(),0);
 assert.match(await status(fresh).innerText(),/0 campaigns linked/);
 await fresh.screenshot({path:'qa-screenshots/empty-desktop.png'});
 await phone.reload();await openContinue(phone);assert.equal((await saved(phone,id)).token,original.token);assert.equal((await saved(phone,id)).unsynced,true);
 assert.match(await status(phone).innerText(),/saved only on this device/);await phone.screenshot({path:'qa-screenshots/recover-mobile.png'});
 await sync(phone);assert.match(await status(phone).innerText(),/1 campaign recovered and linked/);
 assert.equal((await saved(phone,id)).unsynced,undefined);assert.equal((await req('/api/account',undefined,auth)).sessions.length,1);
 await sync(fresh);assert.equal((await saved(fresh,id)).token,original.token);
 await fresh.getByRole('button',{name:'Reconnect'}).click();await fresh.getByRole('button',{name:'Enter campaign'}).click();
 await fresh.locator('#campaignPlayers').getByText(nickname+' (you)',{exact:true}).waitFor();
 const lobby=await req(path,undefined,original.token);assert.equal(lobby.players.length,2);assert.equal(lobby.players.find(p=>p.id===lobby.me).kingdom,'alder');
 // Invalid local credentials remain locally recoverable but cannot be uploaded.
 const invalidId='1'.repeat(32);
 await phone.evaluate(([k,invalidId])=>{const cache=JSON.parse(localStorage.getItem(k));cache[invalidId]={id:invalidId,token:crypto.randomUUID()+crypto.randomUUID(),name:'Expired',campaignName:'Expired QA'};localStorage.setItem(k,JSON.stringify(cache));},[KEY,invalidId]);
 await phone.reload();await openContinue(phone);await sync(phone);
 assert.match(await status(phone).innerText(),/Could not verify or upload/);
 assert.equal((await req('/api/account',undefined,auth)).sessions.length,1);
 assert.ok((await saved(phone,invalidId)).unsynced);
 // Unreadable unrelated account row must not hide a valid campaign.
 const corruptId='2'.repeat(32);await req('/api/account',{action:'save',id:corruptId,ciphertext:'AAAA'},auth);
 const other=await device({width:1440,height:1000});await connect(other,username);assert.equal((await saved(other,id)).token,original.token);
 assert.match(await status(other).innerText(),/1 unreadable account record/);
 await req('/api/account',{action:'remove',id:corruptId},auth);
 // Different account remains empty; display name is not an account credential.
 const wrong=await device({width:1440,height:1000});await connect(wrong,'different-player-name');
 assert.equal(await wrong.getByRole('button',{name:'Reconnect'}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('Cross-device account sign-in, missing-link recovery/readback, same player and kingdom, invalid-token and corrupt-row protection verified.');
}finally{
 try{if(id&&hostToken)await req('/api/games/'+id+'/delete',{confirm:id},hostToken);}finally{await browser.close();}
}
