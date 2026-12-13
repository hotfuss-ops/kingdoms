import assert from 'node:assert/strict';
import {createWorld,advance,apply,view,economy,H,route,detectionHours} from './engine.mjs';
import {SITES,REALMS} from './world-v30.mjs';
const world=createWorld(0,1234);
assert.equal(Object.keys(world.site).length,912);
for(const realm of REALMS){
 const towns=SITES.filter(s=>s.type==='town'&&world.site[s.id].owner===realm);
 assert.equal(towns.length,3);
 assert.equal(towns.reduce((n,s)=>n+world.site[s.id].pop,0),5000);
 assert.equal(world.realms[realm].gold,3220);
 assert.ok(economy(world,realm).food>=0);
}
apply(world,'sol','BUILD',{siteId:'sol0',building:'granary'},0);
assert.equal(world.realms.sol.gold,2920);
assert.equal(world.realms.alder.gold,3220);
assert.throws(()=>apply(world,'alder','BUILD',{siteId:'sol0',building:'granary'},0));
assert.throws(()=>apply(world,'sol','FAST_FORWARD',{hours:24},0));
assert.throws(()=>apply(world,'sol','BUILD',{siteId:'sol0',building:'academy'},0));
advance(world,5*H);
assert.equal(world.site.sol0.b.granary,1);
advance(world,6*H);
assert.equal(world.site.sol0.b.granary,2);
assert.equal(world.site.alder0.b.granary,1);
const rival=view(world,'alder',6*H);
assert.ok(!('troops' in rival.site.sol0));
assert.ok(!('b' in rival.site.sol0));
assert.equal(rival.realm,'alder');
assert.ok(!('realms' in rival));
assert.ok(!rival.orders.some(o=>o.type==='build'&&o.owner==='sol'));
const saved=JSON.parse(JSON.stringify(world));
advance(world,72*H);advance(saved,72*H);
assert.deepEqual(world,saved);
const w=createWorld(0,5),from='sol0',dest=SITES.find(s=>s.r==='sol'&&s.type==='town'&&s.id!==from&&route(w,'sol',from,s.id));
assert.ok(dest);
const starting=w.site[from].troops;
apply(w,'sol','TRANSFER',{from,to:dest.id,n:10},0);
assert.equal(w.site[from].troops,starting-10);
const o=w.orders.find(o=>o.type==='transfer');
assert.equal(o.owner,'sol');assert.ok(o.end>0);
advance(w,o.end);
assert.ok(!w.orders.some(x=>x.id===o.id));
assert.ok(w.site[dest.id].troops>=10);
console.log('Multiplayer engine regression tests passed');

import {createWorld as createModern,advance as advanceModern,apply as applyModern,economy as economyModern,H as modernHour,detectionHours as detectionModern} from './engine-v36.mjs';
import {SITES as MODERN_SITES,REALMS as MODERN_REALMS} from './world-v36.mjs';
const growthModel=globalThis.KingdomsV36;
for(const [food,expected] of [[0,0],[5,3],[10,5],[11,6],[15,8],[20,10]])assert.equal(growthModel.populationGain(100,growthModel.foodGrowthRate(food,10,.05)),expected);
for(const seed of [1,12345,987654]){
 const w=createModern(0,seed);
 for(const k of MODERN_REALMS){
  const towns=MODERN_SITES.filter(s=>s.type==='town'&&w.site[s.id].owner===k),before=towns.reduce((n,s)=>n+w.site[s.id].pop,0),income=economyModern(w,k);
  assert.equal(before,5000);assert.equal(income.food,550);assert.equal(income.consume,500);assert.equal(income.armyFood,0);
  assert.ok(income.pop>=275&&income.pop<=277);
  for(const s of towns)assert.equal(income.growth[s.id],growthModel.populationGain(w.site[s.id].pop,.055));
  w.realms[k].food=100000;
 }
 advanceModern(w,modernHour);
 for(const k of MODERN_REALMS){assert.equal(w.realms[k].food,0);const income=economyModern(w,k);assert.equal(income.food,550);assert.ok(income.pop>=275&&income.pop<=277);const towns=MODERN_SITES.filter(s=>s.type==='town'&&w.site[s.id].owner===k);assert.equal(towns.reduce((n,s)=>n+w.site[s.id].pop,0),5000);}
 advanceModern(w,23*modernHour);
 for(const k of MODERN_REALMS){const towns=MODERN_SITES.filter(s=>s.type==='town'&&w.site[s.id].owner===k);assert.equal(towns.reduce((n,s)=>n+w.site[s.id].pop,0),5000);}
 advanceModern(w,24*modernHour);
 for(const k of MODERN_REALMS){const towns=MODERN_SITES.filter(s=>s.type==='town'&&w.site[s.id].owner===k);const p=towns.reduce((n,s)=>n+w.site[s.id].pop,0);assert.ok(p>=5275&&p<=5277);}
}
console.log('V41 food and growth regression tests passed');

for(const [create,act] of [[createWorld,apply],[createModern,applyModern]]){
 for(const [population,cap] of [[100,2],[1000,3],[2000,4],[5000,5],[10000,6]]){
  const w=create(0,123);const city=w.site.sol0;city.pop=population;city.b.barracks=cap-1;
  act(w,'sol','BUILD',{siteId:'sol0',building:'barracks'},0);
  const x=create(0,123);x.site.sol0.pop=population;x.site.sol0.b.barracks=cap;
  assert.throws(()=>act(x,'sol','BUILD',{siteId:'sol0',building:'barracks'},0),/maximum level/);
 }
}
console.log('Daily settlement growth and city building caps regression tests passed');

for(const [create,advanceGame,gameSites,realms,hour] of [[createWorld,advance,SITES,REALMS,H],[createModern,advanceModern,MODERN_SITES,MODERN_REALMS,modernHour]]){
 const w=create(0,1234),regions=[...new Set(gameSites.map(s=>s.r))],populations=k=>gameSites.filter(s=>s.r===k&&s.type==='town').map(s=>w.site[s.id].pop).sort((a,b)=>a-b);
 for(const k of regions)assert.deepEqual(populations(k),realms.includes(k)?[1000,1500,2500]:[150,500,850]);
 advanceGame(w,23*hour);
 for(const k of regions.filter(k=>!realms.includes(k)))assert.deepEqual(populations(k),[150,500,850]);
 advanceGame(w,24*hour);
 for(const k of regions.filter(k=>!realms.includes(k)))assert.deepEqual(populations(k),[157,523,889]);
 const captured=gameSites.find(s=>s.type==='town'&&!realms.includes(s.r)),x=create(0,1234);
 x.site[captured.id].owner='sol';const p=x.site[captured.id].pop;const inc=(create===createWorld?economy:economyModern)(x,'sol').growth[captured.id];advanceGame(x,24*hour);assert.equal(x.site[captured.id].pop,p+inc);
}
for(const [p0,expected] of [[100,85],[200,73],[1000,43],[1500,36],[2500,26]]){let p=p0,d=0;while(p<10000){p+=growthModel.populationGain(p,.055);d++;}assert.equal(d,expected);}
console.log('V43 fixed settlement seeds, neutral daily growth, conquest and progression tests passed');

// Both authoritative multiplayer engines charge the same progressive research costs.
for(const [create,command] of [[createWorld,apply],[createModern,applyModern]]){
 const w=create(0,1234),realm=w.realms.sol;
 for(const cost of [40,93,164,256,374,526,718,960,1264,1643]){
  realm.innovations=cost-1;
  assert.throws(()=>command(w,'sol','RESEARCH',{key:'economy'},0));
  realm.innovations=cost;
  command(w,'sol','RESEARCH',{key:'economy'},0);
  assert.equal(realm.innovations,0);
 }
 assert.equal(realm.research.economy,10);
}

// Compounded research output: both engines, including council and building sources.
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
for(const [create,read,detect] of [[createWorld,economy,detectionHours],[createModern,economyModern,detectionModern]]){
 const w=create(0,1234),q=w.realms.sol.research;
 const base=read(w,'sol'),warning=detect(w,'sol');
 q.economy=2;q.provisioning=2;q.intelligence=2;
 let e=read(w,'sol');near(e.gold,base.gold*1.21);near(e.food,base.food*1.21);near(detect(w,'sol'),warning*1.21);
 assert.equal(e.upkeep,base.upkeep);assert.equal(e.consume,base.consume);assert.equal(e.innovations,base.innovations);assert.equal(e.footmen,base.footmen);
 q.economy=0;q.provisioning=0;q.intelligence=0;q.prosperity=1;
 e=read(w,'sol');assert.ok(e.pop>base.pop);
 q.prosperity=0;w.realms.sol.council.seats.steward='aldric';const stewardBase=read(w,'sol');q.prosperity=2;assert.ok(read(w,'sol').pop>stewardBase.pop);
}
