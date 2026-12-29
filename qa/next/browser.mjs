import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8787';
async function request(path,data,token){
 const r=await fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});
 const body=await r.json();assert.ok(r.ok,path+' '+r.status+' '+body.error?.message);return body;
}
const browser=await chromium.launch();
try{
 for(const width of [1380,390]){
  const p=await browser.newPage({viewport:{width,height:860}}),errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
  await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await p.goto(base);
  const ev=s=>p.evaluate(s),screen=name=>p.screenshot({path:'qa-screenshots/'+width+name+'.png'});
  await ev('startTest(21)');
  console.log(await ev('[mapVersion,state.ruleset,state.research.warfare,document.querySelector("#menuStatus")?.innerText]'));
  assert.equal(await ev('state.ruleset'),'next-1');
  await ev('update()');await screen('grid');
  await ev("tab('Army');transferFrom='sol0';transferTo='sol1';transferAmount=17;sendTransfer()");
  await screen('army');
  assert.equal(await ev("!!document.querySelector('#transferForm')"),false);
  await p.locator('[data-undo]').first().click({timeout:4000});
  assert.equal(await ev('state.site.sol0.troops'),250);
  await ev("tab('State of the Realm');setGlobalStatsMode('war')");
  console.log(await ev('document.querySelector(".trend").innerText'));
  await screen('chart');
  await ev("tab('Game Overview');incomeDialog('food')");
  console.log(await ev('document.querySelector("#reportBody").innerText'));
  await ev("closeReport();tab('World Map');nextReport({t:world(),msg:'Test',battle:{site:'sol0',attacker:'Solgard',defender:'Mirefen',a:100,d:30,al:12,dl:30,as:88,ds:0,victorSide:'attacker',review:localReview(100,30,'sol','mire',world(),byId('sol0'))}})");
  await screen('report');assert.deepEqual(errors,[]);await p.close();
 }
}finally{await browser.close()}
const created=await request('/api/games',{name:'Next QA',campaignName:'Next QA',mapVersion:21,temporary:true,listed:false});
const gid=created.lobby.id,token=created.sessionToken,path='/api/games/'+gid;
try {
 await request(path+'/claim',{kingdom:'sol'},token);await request(path+'/start',{},token);
 const command=(kind,payload)=>request(path+'/actions',{commandId:crypto.randomUUID(),kind,payload,economyVersion:57,mapVersion:21},token);
 const sent=await command('TRANSFER',{from:'sol0',to:'sol1',n:10});
 assert.ok(sent.outcome.ok,sent.outcome.message);
 assert.equal(sent.state.ruleset,'next-1');
 const cancelled=await command('CANCEL_MARCH',{orderId:sent.state.orders.find(o=>o.type==='transfer').id});
 assert.ok(cancelled.outcome.ok,cancelled.outcome.message);
 assert.equal(cancelled.state.site.sol0.troops,250);
}finally{await request(path+'/delete',{confirm:gid},token)}
