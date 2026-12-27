import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
const G=globalThis.KingdomsV36;
const sum=xs=>Object.values(xs).reduce((a,b)=>a+b,0);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
test('city growth uses 50/50 population and completed Granaries, retaining old integer total',()=>{
 const rows=[['a',2500,1],['b',1500,3],['c',1000,0]];
 const p=G.cityGrowthPlan(rows,550,500,.04);
 near(p.rates.a,.0375);near(p.rates.b,.0875);near(p.rates.c,.025);
 assert.deepEqual(p.growth,{a:94,b:131,c:25});assert.equal(p.total,250);
 for(const production of [0,301,499,500,583,1000])for(const rows of [[['a',1,1],['b',991,0],['c',39,4]],[['a',3,0],['b',6,0]],[['a',0,2],['b',40,3]]]){
  const p=G.cityGrowthPlan(rows,production,500);assert.equal(sum(p.growth),sum(G.growthByTown(rows,production,500)));
  assert.equal(sum(p.growth),p.total);assert.ok(Object.values(p.growth).every(n=>Number.isSafeInteger(n)&&n>=0));
 }
 assert.deepEqual(G.cityGrowthPlan([['a',13,0],['b',31,0]],500,500).rates,{a:.04,b:.04});
 assert.equal(G.cityGrowthPlan(rows,100,500).total,0);
});
const fresh=()=>{const w=E.createWorld(0,1234,{},16,1500);w.raids={};return w;};
const named=w=>E.campaignMap(w.mapVersion).sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.type!=='land');
test('server reports projected city rates and applies exactly the projected daily allocation',()=>{
 const w=fresh(),k='sol',ts=named(w).filter(s=>s.type==='town'&&w.site[s.id].owner===k);
 for(const s of ts)w.site[s.id].b.barracks=0;
 const e=E.economy(w,k),p=G.cityGrowthPlan(ts.map(s=>[s.id,w.site[s.id].pop,w.site[s.id].b.granary]),e.food,e.consume,E.campaignMap(16).rules.populationGrowth);
 assert.deepEqual(e.growth,p.growth);assert.deepEqual(e.growthRates,p.rates);
 const before=Object.fromEntries(ts.map(s=>[s.id,w.site[s.id].pop]));
 E.advance(w,24*E.H);
 for(const s of ts)assert.equal(w.site[s.id].pop-before[s.id],p.growth[s.id]);
});
function transfer(w){const k='sol',from='sol0',to='sol1';assert.ok(E.expeditionRoute(w,k,from,to));w.site[to].troops=35;E.apply(w,k,'TRANSFER',{from,to,n:50},0);return w.orders.at(-1);}
test('queue is owned, persists through serialization, locks the committed waypoint, and only sends travelling troops',()=>{
 let w=fresh();const o=transfer(w),k='sol',rival=E.campaignMap(16).playerKeys.find(x=>x!==k);const p={orderId:o.id,to:'sol0'};
 assert.throws(()=>E.apply(w,rival,'WAYPOINT',p,0),/no longer marching/);
 assert.throws(()=>E.apply(w,k,'WAYPOINT',{...p,to:o.to},0),/outside movement/);
 assert.throws(()=>E.apply(w,k,'WAYPOINT',{...p,to:'not-a-site'},0),/outside movement/);
 E.apply(w,k,'WAYPOINT',p,0);assert.equal(E.view(w,k,0).orders.find(x=>x.id===o.id).waypoint,'sol0');
 w.intel[rival]={[o.id]:0};assert.ok(!Object.hasOwn(E.view(w,rival,0).orders.find(x=>x.id===o.id),'waypoint'));
 assert.throws(()=>E.apply(w,k,'WAYPOINT',{...p,to:null},0),/cannot be changed/);assert.equal(o.waypoint,p.to);
 E.apply(w,k,'WAYPOINT',p,0);w=JSON.parse(JSON.stringify(w));
 E.advance(w,o.end);const second=w.orders.find(x=>x.owner===k&&x.from===o.to&&x.to==='sol0');
 assert.ok(second);assert.equal(second.n,50);assert.equal(second.type,'transfer');assert.equal(second.start,o.end);assert.equal(w.site[o.to].troops,35);assert.ok(!second.waypoint);
 E.advance(w,second.end);assert.ok(!w.orders.find(x=>x.id===second.id));
});
test('successful attack queues only survivors; destination ownership evaluated on first arrival',()=>{
 const w=fresh(),k='sol',from='sol0',to=named(w).filter(s=>w.site[s.id].owner!==k&&['mine','forest','harbor','farm'].includes(s.type)).find(s=>E.expeditionRoute(w,k,from,s.id));
 assert.ok(to);w.site[to.id].troops=20;E.apply(w,k,'ATTACK',{from,to:to.id,n:150},0);const first=w.orders.at(-1);
 E.apply(w,k,'WAYPOINT',{orderId:first.id,to:from},0);
 E.advance(w,first.end);const second=w.orders.find(x=>x.from===to.id&&x.to===from&&x.owner===k);
 assert.ok(second);assert.equal(second.type,'transfer');assert.ok(second.n>0&&second.n<150);assert.equal(w.site[to.id].troops,0);
});
test('defeated attack does not launch a waypoint',()=>{
 const w=fresh(),k='sol',from='sol0',to=named(w).filter(s=>w.site[s.id].owner!==k&&['mine','forest','harbor','farm'].includes(s.type)).find(s=>E.expeditionRoute(w,k,from,s.id));
 assert.ok(to);w.site[to.id].troops=2000;E.apply(w,k,'ATTACK',{from,to:to.id,n:1},0);const first=w.orders.at(-1);
 E.apply(w,k,'WAYPOINT',{orderId:first.id,to:from},0);E.advance(w,first.end);
 assert.ok(!w.orders.some(x=>x.from===to.id&&x.to===from&&x.owner===k));assert.notEqual(w.site[to.id].owner,k);
});
test('transfer attacks captured destination and continues committed waypoint',()=>{
 const w=fresh(),o=transfer(w),k='sol',rival=E.campaignMap(16).playerKeys.find(x=>x!==k);
 E.apply(w,k,'WAYPOINT',{orderId:o.id,to:'sol0'},0);w.site[o.to].owner=rival;w.site[o.to].troops=0;w.site[o.to].b.barracks=0;
 const prior=structuredClone(o);assert.equal(E.view(w,k,0).orders.find(x=>x.id===o.id).forecast.defender,rival);
 E.advance(w,o.end-1);assert.deepEqual(w.orders.find(x=>x.id===o.id),prior);
 E.advance(w,o.end);assert.equal(w.site[o.to].owner,k);assert.ok(w.orders.some(x=>x.from===o.to&&x.to==='sol0'&&x.owner===k));
});
