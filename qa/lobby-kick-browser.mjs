import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base='http://127.0.0.1:8787',pub='https://kingdoms.swkraths89.workers.dev';
async function call(path,body,token,status=200){
 const res=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await res.json();assert.equal(res.status,status,path+' '+JSON.stringify(result));return result;
}
const browser=await chromium.launch(),errors=[];
let hosted;
async function connect(mode,user,width,height){
 const page=await browser.newPage({viewport:{width,height}});
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.route(pub+'/api/**',async route=>{
  const url=new URL(route.request().url()),headers={...route.request().headers()};delete headers.origin;delete headers.referer;delete headers.host;
  const response=await route.fetch({url:base+url.pathname+url.search,headers});await route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});
 });
 await page.goto(base);
 await page.getByRole('button',{name:new RegExp('^'+mode+' game')}).click();
 await page.getByLabel('Username',{exact:true}).fill(user);
 await page.getByRole('button',{name:'Connect username'}).click();
 await page.waitForFunction(t=>document.getElementById('multiplayerTitle').textContent===t,mode+' game');
 const notes=page.locator('#whatsNewModal');if(await notes.isVisible()){await page.locator('#whatsNewDismiss').check();await page.locator('#whatsNewContinue').click();await notes.waitFor({state:'hidden'});}
 return page;
}
try{
 assert.equal((await call('/api/health')).lobbyKickVersion,1);
 const host=await connect('Host','kick-host',1440,900);
 await host.getByLabel('Game name',{exact:true}).fill('Kick QA');
 await host.locator('#mpTemporary').check();
 await host.waitForFunction(()=>[...document.querySelectorAll('#mpMapVersion option')].every(o=>!o.disabled));
 const creation=host.waitForResponse(r=>new URL(r.url()).pathname==='/api/games'&&r.request().method()==='POST'&&r.status()===201);
 await host.getByRole('button',{name:'Create lobby'}).click();
 hosted=await (await creation).json();
 const path='/api/games/'+hosted.lobby.id,guest=await connect('Join','kick-guest',390,844);
 const joinResponse=guest.waitForResponse(r=>new URL(r.url()).pathname===path+'/join'&&r.status()===201);
 await guest.locator('.campaign-list-row').filter({hasText:'Kick QA'}).getByRole('button',{name:'Join',exact:true}).click();
 const joined=await (await joinResponse).json();
 await guest.getByRole('button',{name:'Alderhold — Available'}).click();
 await host.getByRole('button',{name:'Alderhold — kick-guest'}).waitFor();
 assert.equal(await guest.getByRole('button',{name:/^Kick /}).count(),0);
 await call(path+'/kick',{playerId:hosted.lobby.me},joined.sessionToken,403);
 await call(path+'/kick',{playerId:hosted.lobby.me},hosted.sessionToken,400);
 await host.screenshot({path:'qa-screenshots/lobby-kick-host.png'});
 await host.getByRole('button',{name:'Kick kick-guest'}).click();
 await host.getByRole('button',{name:'Alderhold — Available'}).waitFor();
 await guest.getByText('Removed from lobby',{exact:true}).waitFor();
 await guest.screenshot({path:'qa-screenshots/lobby-kicked-mobile.png'});
 assert.equal((await call(path,undefined,joined.sessionToken,403)).error.code,'KICKED');
 assert.equal((await call(path+'/join',{name:'kick-guest',joinToken:joined.sessionToken},undefined,403)).error.code,'KICKED');
 assert.equal((await call(path,undefined,hosted.sessionToken)).players.length,1);
 assert.equal((await call('/api/games')).campaigns.find(x=>x.id===hosted.lobby.id).playerCount,1);
 const newcomer=await call(path+'/join',{name:'New guest'},undefined,201);
 await call(path+'/claim',{kingdom:'alder'},newcomer.sessionToken);
 await call(path+'/claim',{kingdom:'sol'},hosted.sessionToken);
 await call(path+'/start',{},hosted.sessionToken);
 await call(path+'/kick',{playerId:newcomer.lobby.me},hosted.sessionToken,409);
 assert.deepEqual(errors,[]);
}finally{
 if(hosted)await call('/api/games/'+hosted.lobby.id+'/delete',{confirm:hosted.lobby.id},hosted.sessionToken);
 await browser.close();
}
