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
  await ev('update();mapFit()');await screen('grid');
  assert.equal(await ev('document.querySelectorAll("#persistentMap .ancient-city").length'),1);
  assert.equal(await ev('vpRate(myRealm)'),1);
  assert.match(await ev("document.querySelector('#victoryStatus button').title"),/1 capital VP/);
  assert.deepEqual(await ev("['grassland','forest','river','hill'].map(terrain=>travelHours({terrain,nextGrid:true}))"),[2.5,3,3.5,3]);
  assert.ok(await ev("route('sol0','sol1').legs.every(l=>l.hours===KingdomsNext.travel(hexBy[l.hex]))"));
  await ev("tab('Game Overview')");
  assert.match(await ev("document.querySelector('.game-overview').textContent"),/ordinary land 2.5 hours, forests 3 hours, hills 3 hours, mountains and water impassable, and rivers 3.5 hours/);
  await ev("tab('World Map')");

  assert.equal(await ev('economy().food'),50);
  assert.equal(await ev('economy().granary'),0);
  assert.equal(await ev('economy().consume'),40);
  await ev("tab('Army');setProvisioning(2)");
  assert.equal(await ev('economy().consume'),48);
  assert.equal(await ev("document.querySelector('#provisionSlider').value"),'2');
  await ev("setProvisioning(1);tab('Kingdom')");
  const harbor=await ev("own().find(s=>s.type==='harbor').id");
  await ev("setHarborOutput('"+harbor+"','food')");
  assert.equal(await ev('economy().food'),53);
  assert.equal(await ev('economy().gold'),18);
  await ev("incomeDialog('food')");
  assert.match(await ev("document.querySelector('#reportBody').textContent"),/Food harbors 3/);
  await ev("closeReport();setHarborOutput('"+harbor+"','gold')");
  await ev("tab('World Map')");
  await ev("report('A royal alert',world()-100,null,{site:'sol1'});report('An expired alert',world()-25*H,null,{site:'sol1'});report('500 footmen dispatched to Solgard.',world()-100,null,{site:'sol1'});update()");
  assert.equal(await ev("document.querySelector('#reports').textContent.includes('expired alert')"),false);
  assert.equal(await ev("document.querySelector('#reports').textContent.includes('footmen dispatched')"),false);
  assert.equal(await p.locator('#mapOrdersPanel').isVisible(),false);
  await ev("document.querySelector('[aria-controls=reports]').click()");
  assert.equal(await ev("document.querySelector('#reports').hidden"),true);
  await ev("document.querySelector('[aria-controls=reports]').click();document.querySelector('#reports [data-chronicle-report]').click()");
  assert.equal(await ev("document.querySelector('#battleModal').open"),true);
  await ev("document.querySelector('#reportBody button').click()");
  assert.equal(await ev('target'),'sol1');
  // Local detected army on a one-leg route: actual confirmation click, decline then accept.
  await p.evaluate(()=>{
   const h=hexBy[byId('sol0').hex],from=hexBy[h.neighbors[0]],now=world();
   state.orders.push({id:'p2-sabotage',type:'enemy',owner:'alder',from:from.site,to:'sol0',n:20,detected:true,start:now-H,end:now+3*H,hexes:[from.id,h.id],points:[[from.x,from.y],[h.x,h.y]],legs:[{hex:h.id,hours:4,arrivalHours:4}]});
   tab('Intrigue');
  });
  const gold=await ev('state.gold');
  const sabotage=p.getByRole('button',{name:'Sabotage March',exact:true});
  let preview='';
  p.once('dialog',d=>{preview=d.message();return d.dismiss()});await sabotage.click();
  assert.match(preview,/Current ETA:/);assert.match(preview,/Estimated new ETA:/);assert.equal(await ev('state.gold'),gold);
  p.once('dialog',d=>d.accept());await sabotage.click();
  await p.waitForFunction(()=>state.orders.find(o=>o.id==='p2-sabotage')?.sabotage);
  assert.equal(await ev('state.gold'),gold-30);
  assert.equal(await ev("state.orders.find(o=>o.id==='p2-sabotage').sabotage.cost"),30);
  await ev("state.orders=state.orders.filter(o=>o.id!=='p2-sabotage');state.gold="+gold+";tab('Army')");
  await ev("tab('World Map');rangeOrigin='sol0';origin='sol0';target='sol1';amount=17;moveFromMap()");
  assert.ok(await ev("state.orders.find(o=>o.type==='transfer')?.undoUntil>world()"));
  await ev("tab('Army')");
  await screen('army');
  assert.equal(await ev("!!document.querySelector('#transferForm')"),false);
  await ev("armyInfo(state.orders.find(o=>o.type==='transfer').id)");
  await ev("setArmyWaypoint('sol0')");
  await p.locator('#armyInfoWaypoint [data-waypoint-undo]').click({timeout:4000});
  assert.equal(await ev("state.orders.find(o=>o.type==='transfer').waypoint"),undefined);
  await p.locator('#armyInfoStats [data-undo]').click({timeout:4000});
  assert.equal(await ev("document.querySelector('#armyInfoModal').open"),false);
  assert.equal(await ev('state.site.sol0.troops'),250);
  await ev("state.offset+=28*H;state.raids={};process();update()");
  assert.ok(await ev("state.militaryHistory.length>=8"));
  await ev("tab('State of the Realm');setGlobalStatsMode('war')");
  console.log(await ev('document.querySelector(".trend").innerText'));
  await ev("document.querySelector('.trend').scrollIntoView();selectMilitaryTime(460)");
  await screen('chart');
  await ev("document.querySelector('.trend button:nth-of-type(2)').click()");
  assert.equal(await ev('historyMetric'),1);
  assert.ok(await ev("document.querySelector('#trendSlider').value < Number(document.querySelector('#trendSlider').max)"));
  await ev("selectMilitarySample(document.querySelector('#trendSlider').max)");
  assert.equal(await ev('historySelected'),null);
  await ev("setGlobalStatsMode('chronicles')");
  assert.ok(await ev("document.querySelectorAll('.war-chronicle-entry').length>=1"));
  await screen('daily-chronicle');

  await ev("tab('Game Overview');incomeDialog('food')");
  console.log(await ev('document.querySelector("#reportBody").innerText'));
  await ev("closeReport();tab('World Map');nextReport({t:world(),msg:'Test',battle:{site:'sol0',attacker:'Solgard',defender:'Mirefen',a:100,d:30,al:12,dl:30,as:88,ds:0,victorSide:'attacker',review:localReview(100,30,'sol','mire',world(),byId('sol0'))}})");
  await screen('report');
  await ev("closeReport();tab('Kingdom Council')");
  assert.equal(await ev("document.querySelector('.council-capacity b').textContent.trim()"),'0 / 3');
  await ev("councilToggle('cleric')");
  assert.match(await ev("document.querySelector('#councilConfirmName').textContent"),/High Cleric/);
  await ev("confirmCouncilAppointment()");
  assert.equal(await ev("state.council.seats.cleric"),'aldric');
  await ev("tab('Innovations')");
  assert.match(await ev("document.body.innerText"),/Field Medics/);
  assert.match(await ev("document.body.innerText"),/Farming/);
  assert.deepEqual(errors,[]);await p.close();
 }
 for(const v of [20,21,22,23]){
  const p=await browser.newPage({viewport:{width:1800,height:1350}});
  await p.goto(base);
  await p.evaluate(async version=>{await startTest(version);update();mapFit()},v);
  await p.locator('#persistentMap svg[aria-label="Hex territory map"]').first().screenshot({path:'qa-screenshots/grid-'+v+'.png',timeout:8000});
  await p.close();
 }
}finally{await browser.close()}
const created=await request('/api/games',{name:'Next QA',campaignName:'Next QA',mapVersion:21,temporary:true,listed:false});
const gid=created.lobby.id,token=created.sessionToken,path='/api/games/'+gid;
try {
 await request(path+'/claim',{kingdom:'sol'},token);await request(path+'/start',{},token);
 const command=(kind,payload)=>request(path+'/actions',{commandId:crypto.randomUUID(),kind,payload,economyVersion:57,mapVersion:21},token);
 const chosen=await command('PROVISION_ARMY',{level:2});
 assert.ok(chosen.outcome.ok,chosen.outcome.message);
 assert.equal(chosen.state.income.consume,48);
 const harbor=Object.keys(chosen.state.site).find(id=>chosen.state.site[id].owner==='sol'&&chosen.state.site[id].harborMode==='gold');
 assert.ok(harbor);
 const switched=await command('HARBOR_OUTPUT',{siteId:harbor,mode:'food'});
 assert.ok(switched.outcome.ok,switched.outcome.message);
 assert.equal(switched.state.income.food,53);
 const sent=await command('TRANSFER',{from:'sol0',to:'sol1',n:10});
 assert.ok(sent.outcome.ok,sent.outcome.message);
 assert.equal(sent.state.ruleset,'next-1');
 const payload={orderId:sent.state.orders.find(o=>o.type==='transfer').id};
 const queued=await command('WAYPOINT',{...payload,to:'sol0'});assert.ok(queued.outcome.ok,queued.outcome.message);
 const unwound=await command('CANCEL_WAYPOINT',payload);assert.ok(unwound.outcome.ok,unwound.outcome.message);
 assert.equal(unwound.state.orders.find(o=>o.id===payload.orderId).waypoint,undefined);
 const cancelId=crypto.randomUUID();
 const cancelRequest=()=>request(path+'/actions',{commandId:cancelId,kind:'CANCEL_MARCH',payload,economyVersion:57,mapVersion:21},token);
 const cancelled=await cancelRequest();
 assert.ok(cancelled.outcome.ok,cancelled.outcome.message);
 assert.equal(cancelled.state.site.sol0.troops,250);
 const retry=await cancelRequest();
 assert.ok(retry.outcome.ok);
 assert.equal(retry.state.site.sol0.troops,250);
 const duplicate=await command('CANCEL_MARCH',payload);assert.equal(duplicate.outcome.ok,false);assert.equal(duplicate.state.site.sol0.troops,250);
}finally{await request(path+'/delete',{confirm:gid},token)}
