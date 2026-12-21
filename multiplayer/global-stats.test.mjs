import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as legacy from './engine.mjs';
import * as modern from './engine-v36.mjs';
import {SITES as LEGACY_SITES,HEXES as LEGACY_HEXES,REALMS as LEGACY_REALMS} from './world-v30.mjs';
import {SITES as MODERN_SITES,HEXES as MODERN_HEXES,REALMS as MODERN_REALMS} from './world-v36.mjs';
import {ProjectionCache,mergeProjection} from './sync.mjs';

for(const [name,engine,sites,hexes,realms] of [
 ['legacy',legacy,LEGACY_SITES,LEGACY_HEXES,LEGACY_REALMS],['modern',modern,MODERN_SITES,MODERN_HEXES,MODERN_REALMS]
]){
 test(name+' global stats are authoritative, identical for all players and read-only',()=>{
  const w=engine.createWorld(0,1234),clone=structuredClone(w);
  const a=engine.view(w,'sol',0),b=engine.view(w,'alder',0);
  assert.deepEqual(w,clone);
  assert.deepEqual(a.globalStats,b.globalStats);
  assert.deepEqual(a.globalStats.map(r=>r.realm),realms);
  for(const row of a.globalStats){
   const realm=row.realm,owned=sites.filter(s=>w.site[s.id].owner===realm);
   assert.deepEqual(Object.keys(row).sort(),['realm','controlledHexes','innovationLevels','goldPerTurn','population','troops'].sort());
   assert.equal(row.controlledHexes,hexes.filter(h=>w.site[h.site].owner===realm).length);
   assert.equal(row.population,owned.filter(s=>(w.layout?.[s.id]?.type??s.type)==='town').reduce((n,s)=>n+w.site[s.id].pop,0));
   assert.equal(row.population,5000);
   assert.equal(row.innovationLevels,1);
   assert.equal(row.goldPerTurn,engine.economy(w,realm).gold-engine.economy(w,realm).upkeep);
   assert.equal(row.troops,owned.reduce((n,s)=>n+w.site[s.id].troops,0));
  }
  assert.ok(!('troops' in a.site.alder0));
  assert.ok(!('b' in a.site.alder0));
  assert.ok(!('realms' in a));
 });
 test(name+' global stats include captured hexes, research levels, income, marching troops and reserve; sync carries aggregate changes',()=>{
  const w=engine.createWorld(0,3456),cache=new ProjectionCache(()=>String(++token));let token=0;
  const initial=cache.response(w,'alder',0,null,engine.view),old=initial.state;
  const sol0=old.globalStats.find(r=>r.realm==='sol');
  const source=sites.find(s=>s.id==='sol0'),dest=sites.find(s=>s.id!==source.id&&s.r==='sol'&&s.type==='town'&&(engine.expeditionRoute??engine.route)(w,'sol',source.id,s.id));
  assert.ok(dest);
  engine.apply(w,'sol','TRANSFER',{from:source.id,to:dest.id,n:10},0);
  const afterTransfer=engine.view(w,'alder',0);
  assert.equal(afterTransfer.globalStats.find(r=>r.realm==='sol').troops,sol0.troops);
  assert.ok(!afterTransfer.orders.some(o=>o.owner==='sol'&&o.type==='transfer'));
  engine.apply(w,'sol','RESEARCH',{key:'mining'},0);
  w.realms.sol.research.warfare=2;w.realms.sol.reserve=7;
  const land=sites.find(s=>s.r!=='sol'&&w.site[s.id].owner!=='sol'&&(w.layout?.[s.id]?.type??s.type)==='land');
  assert.ok(land);w.site[land.id].owner='sol';w.revision++;
  const full=engine.view(w,'alder',0),sol=full.globalStats.find(r=>r.realm==='sol');
  assert.equal(sol.innovationLevels,3);assert.equal(sol.troops,sol0.troops+7);
  assert.equal(sol.controlledHexes,sol0.controlledHexes+1);
  assert.equal(sol.goldPerTurn,engine.economy(w,'sol').gold-engine.economy(w,'sol').upkeep);
  assert.ok(!('troops' in full.site.sol0));assert.ok(!('b' in full.site.sol0));assert.equal(full.research.mining,0);
  const response=cache.response(w,'alder',0,initial.token,engine.view);
  const next=response.sync==='delta'?mergeProjection(old,response.patch):response.state;
  assert.deepEqual(next.globalStats,full.globalStats);
 });
}
test('local aggregate supports defender representation and excludes neutral realms and construction',()=>{
 const rows=globalThis.KingdomsGlobalStats.aggregate({realms:['sol','alder'],sites:[{id:'a',type:'town'},{id:'b',type:'town'},{id:'c',type:'land'},{id:'d',type:'town'}],hexes:['a','b','c','d'].map(site=>({site})),siteState:{a:{owner:'sol',pop:100,troops:15},b:{owner:'alder',pop:80,def:25},c:{owner:'sol',pop:99,troops:0},d:{owner:'neutral',pop:120,def:50}},orders:[{type:'march',n:10},{type:'enemy',owner:'alder',n:5},{type:'build',owner:'alder',n:999},{type:'raid',owner:'neutral',n:100}],researchKeys:['warfare','mining'],researchFor:k=>k==='sol'?{warfare:3,mining:1,obsolete:100}:{},goldFor:k=>k==='sol'?38.5:35,reserveFor:k=>k==='sol'?2:3,troopsAt:v=>v.troops??v.def,orderRealm:o=>o.owner??'sol'});
 assert.deepEqual(rows,[{realm:'sol',controlledHexes:2,innovationLevels:4,goldPerTurn:38.5,population:100,troops:27},{realm:'alder',controlledHexes:1,innovationLevels:0,goldPerTurn:35,population:80,troops:33}]);
});
