import test from 'node:test';
import assert from 'node:assert/strict';
import {warChroniclesFor,initializeChronicleArchive,archiveCapture,archiveBattle} from './war-chronicles.mjs';
import {diffProjection,mergeProjection,ProjectionCache} from './sync.mjs';
const original={status:'running',campaignName:'FEMBOY 5P INVITATIONAL',mapVersion:17,players:Array(5),startedAt:Date.parse('2026-12-22T10:00:00Z')};
test('original campaign has eight dated verified entries, ordered chronologically',()=>{
 const entries=warChroniclesFor(original);
 assert.deepEqual(entries.map(e=>e.date),['2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01']);
 assert.equal(entries.at(-4).title,'The Blackwater Massacre');assert.match(entries.at(-4).paragraphs.join(' '),/727 warriors/);
 assert.equal(entries.at(-3).title,'The War of the Shifting Banners');assert.match(entries.at(-3).paragraphs.join(' '),/only sixteen remained/);
});
test('other campaigns and lobby copies do not inherit historical entries',()=>{
 for(const patch of [{campaignName:'Another game'},{startedAt:Date.parse('2026-12-29')},{mapVersion:18},{status:'lobby'},{players:[]}])assert.deepEqual(warChroniclesFor({...original,...patch}),[]);
 assert.deepEqual(warChroniclesFor(null),[]);
});
test('chronicle field synchronizes through normal projection deltas',()=>{
 const a={site:{},warChronicles:[]},b={site:{},warChronicles:warChroniclesFor(original)};
 assert.deepEqual(mergeProjection(a,diffProjection(a,b)),b);
});

const midnight=Date.parse('2027-01-02T00:00:00Z'), DAY=86400000;
function capture(id,t,actor='Solgard',previous='Alderhold'){return {id,t,category:'world',msg:'World event · '+actor+' captured Thornwood Circle of Power from '+previous+' · 9 hexes claimed.'};}
const battle={id:'b',t:midnight+1000,msg:'Victory · Blackwater',battle:{attacker:'Solgard',defender:'Alderhold',a:120,d:80,al:30,dl:80,as:90,ds:0,victorSide:'attacker',delta:{gold:42},army:'secret'}};
test('archive seeds retained public history, rejects foreign private data, and survives truncation and reload',()=>{
 const w={version:2,processedThrough:midnight+2000,worldEvents:[capture('1',midnight+100)],realms:{sol:{reports:[battle]}}};
 assert.equal(initializeChronicleArchive(w,original),true);assert.equal(initializeChronicleArchive(w,original),false);
 archiveCapture(w,w.worldEvents[0]);archiveCapture(w,capture('2',midnight+500,'Alderhold','Solgard'));
 archiveBattle(w,'alder',{...battle,id:'foreign'});archiveBattle(w,'sol',{...battle,id:'encounter',battle:{...battle.battle,encounter:true}});
 for(let i=0;i<120;i++)archiveCapture(w,capture('x'+i,midnight+10000+i));
 assert.equal(Object.keys(w.chronicleArchive.days['2027-01-02']).length,123);
 w.worldEvents=[];w.realms.sol.reports=[];const saved=JSON.parse(JSON.stringify(w));
 assert.equal(warChroniclesFor(original,saved,midnight+DAY).length,8,'simulation must catch up');
 saved.processedThrough=midnight+DAY;
 const now=warChroniclesFor(original,saved);assert.equal(now.length,9);assert.equal(now.at(-1).date,'2027-01-02');
 assert.match(now.at(-1).paragraphs.join(' '),/122 times/);assert.match(now.at(-1).paragraphs.join(' '),/110 fell/);
 assert.doesNotMatch(JSON.stringify(saved.chronicleArchive),/secret|delta|foreign|encounter/);
 assert.deepEqual(warChroniclesFor({...original,campaignName:'other'},saved),[]);
 saved.processedThrough+=DAY;assert.equal(warChroniclesFor(original,saved).at(-1).title,'A Day of Quiet Annals');
});
test('victory closes final day at midnight; projection salt refreshes even without a new world revision',()=>{
 const w={version:2,revision:1,processedThrough:midnight+2000,worldEvents:[capture('1',midnight+100)],realms:{sol:{reports:[]}},orders:[],site:{}};
 initializeChronicleArchive(w,original);w.victory={at:midnight+3000};
 const cache=new ProjectionCache(()=>String(++i));let i=0;
 const project=(w,k,now)=>({site:{},orders:[],reports:[],worldEvents:[],warChronicles:warChroniclesFor(original,w,now)});
 const a=cache.current(w,'sol',midnight+DAY-1,project,'2027-01-01');
 const b=cache.current(w,'sol',midnight+DAY,project,'2027-01-02');
 assert.notEqual(a.token,b.token);assert.equal(b.state.warChronicles.length,9);
 assert.equal(warChroniclesFor(original,w,midnight+10*DAY).length,9);
});

test('modern game records captures before rolling logs trim without changing the combat result',async()=>{
 const E=await import('./engine-v36.mjs'),w=E.createWorld(midnight,1234,{},17,1000);w.raids={};
 const sites=E.campaignMap(17).sites.map(s=>({...s,...w.layout[s.id]})),froms=sites.filter(s=>s.r==='sol'&&s.type!=='land');
 let from,to;
 for(const f of froms){const dest=sites.find(s=>s.type==='town'&&w.site[s.id].owner!=='sol'&&E.expeditionRoute(w,'sol',f.id,s.id));if(dest){from=f;to=dest;break;}}
 assert.ok(from&&to,'reachable hostile settlement');w.site[to.id].owner='alder';w.site[to.id].troops=20;w.site[from.id].troops=300;
 const baseline=structuredClone(w);initializeChronicleArchive(w,original);
 for(const x of [w,baseline]){E.apply(x,'sol','ATTACK',{from:from.id,to:to.id,n:250},midnight);const order=x.orders.find(o=>o.type==='march');E.advance(x,order.end);}
 const events=Object.values(w.chronicleArchive.days['2027-01-02']);assert.ok(events.some(e=>e.kind==='capture'));assert.ok(events.some(e=>e.kind==='battle'));
 assert.equal(E.view(w,'sol',w.processedThrough).chronicleArchive,undefined);
 delete w.chronicleArchive;assert.deepEqual(w,baseline);
});
