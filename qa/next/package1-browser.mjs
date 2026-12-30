import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(import.meta.dirname,'../..');
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path.startsWith('/api/')){res.writeHead(503,{'Content-Type':'application/json'});res.end('{}');return;}
 try {
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/'))throw Error('Invalid path');
  const data=await readFile(file);
  res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg'})[extname(file)]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 for(const width of [1380,390]){
  const p=await browser.newPage({viewport:{width,height:860}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  await p.goto(base);
  await p.evaluate(()=>startTest(27));
  assert.equal(await p.evaluate(()=>state.ruleset),'next-1');
  assert.equal(await p.evaluate(()=>state.research.warfare),0);
  await p.evaluate(()=>tab('Kingdom'));
  const count=p.locator('.realm-site-count[title="Pastures"] b');
  assert.equal(await count.textContent(),String(await p.evaluate(()=>own().filter(s=>s.type==='farm').length)));
  const countFits=await p.locator('.realm-resource-counts').evaluate(el=>el.scrollWidth<=el.clientWidth+1);
  assert.ok(countFits);
  await p.evaluate(()=>tab('Army'));
  assert.equal(await p.locator('#transferForm').count(),0);
  const titles=await p.locator('.panel.section h3').allTextContents();
  assert.ok(titles.indexOf('Armies in the field')>=0&&titles.indexOf('Armies in the field')<titles.indexOf('Location garrisons'));
  assert.ok(await p.evaluate(()=>armyPage({footmen:0,armyFood:100,food:100,consume:100},0).includes('Adequately provisioned')));
  const chron=await p.evaluate(()=>{
   const before=multiplayerRunning;multiplayerRunning=true;
   const old=state.warChronicles;state.warChronicles=[{date:'2026-12-25',title:'Old',paragraphs:['Old']},{date:'2026-12-29',title:'New',paragraphs:['New']},{date:'2026-12-27',title:'Middle',paragraphs:['Middle']}];
   try{const container=document.createElement('div');container.innerHTML=renderWarChronicles();return {shown:[...container.querySelectorAll('time')].map(e=>e.dateTime),original:state.warChronicles.map(e=>e.date)};}
   finally{state.warChronicles=old;multiplayerRunning=before;}
  });
  assert.deepEqual(chron.shown,['2026-12-29','2026-12-27','2026-12-25']);
  assert.deepEqual(chron.original,['2026-12-25','2026-12-29','2026-12-27']);
  assert.deepEqual(errors,[]);
  await p.close();console.log('Package 1 real browser passed at '+width+'px');
 }
} finally {await browser?.close();await new Promise(r=>server.close(r));}
