import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
import '../../simulation.js';
const N=globalThis.KingdomsNext,H=E.H;
test('military food economy defaults, day 1 and day 7, no construction/raids',()=>{
 const w=E.createWorld(0,1234,{},21,1500,'next-1');w.raids={};
 for(const [hour,base,surplus,rate,attack] of [[0,40,10,.041,0],[24,52,-2,.04,-1],[168,124,-74,.04,-1]]){
  E.advance(w,hour*H);const e=E.economy(w,'sol');
  assert.equal(e.food,50);assert.equal(e.royalFood,0);assert.equal(e.civilianFood,0);assert.equal(e.granary,0);assert.equal(e.farms,1);
  assert.equal(e.armyBaseFood,base);assert.equal(e.provisioning.surplus,surplus);assert.equal(e.growthRate,rate);assert.equal(e.provisioning.attack,attack);
 }
});
test('all four exact thresholds and fractional growth budget',()=>{
 for(const [production,level,demand] of [[39.99,0,40],[40,1,40],[48,1,40],[49.99,1,40],[50,2,50],[56,2,50],[59.99,2,50],[60,3,60]]) {
  const p=N.foodPlan(production,40,3);assert.equal(p.level,level);assert.equal(p.demand,demand);
 }
 assert.equal(N.foodPlan(100,40,1).surplus,60);
 assert.equal(N.foodPlan(60,40,2).demand,50);
 assert.equal(N.foodPlan(60,40,3).attack,2);
 assert.equal(N.foodPlan(56,40,3).attack,1);
 assert.equal(N.foodPlan(48,40,2).attack,0);
 assert.equal(N.foodPlan(0,0,3).level,1);
 assert.equal(N.foodPlan(0,40,3).attack,-1);
 const a=[['a',1000,1],['b',1000,0]];
 assert.equal(N.growthPlan(a,150,50).realmRate,.05);
 assert.deepEqual(N.growthPlan(a,150,50).growth,{a:75,b:25});
 assert.equal(N.growthPlan(a,40,50).realmRate,.04);
});
test('server rejects unsupported levels, saves selection and downgrades after recruitment',()=>{
 const w=E.createWorld(0,1234,{},21,1500,'next-1');w.raids={};
 assert.throws(()=>E.apply(w,'sol','PROVISION_ARMY',{level:3},0),/Insufficient/);
 E.apply(w,'sol','PROVISION_ARMY',{level:2},0);let e=E.economy(w,'sol');
 assert.equal(e.provisioning.attack,1);assert.equal(e.consume,50);assert.equal(e.provisioning.surplus,0);
 const loaded=JSON.parse(JSON.stringify(w));E.advance(loaded,4*H);
 assert.equal(loaded.realms.sol.provisioningTarget,1);assert.equal(E.economy(loaded,'sol').provisioning.attack,0);
 E.advance(loaded,24*H);assert.equal(E.economy(loaded,'sol').provisioning.attack,-1);
 assert.equal(E.view(loaded,'sol',24*H).provisioningTarget,1);
});
test('granaries, Provisioning and field medics projection; legacy stays unchanged',()=>{
 const w=E.createWorld(0,1234,{},21,1500,'next-1');
 w.site.sol0.b.granary=2;w.realms.sol.research.provisioning=5;w.realms.sol.research.fieldMedics=3;
 assert.equal(E.economy(w,'sol').food,350);
 assert.equal(E.view(w,'sol',0).research.fieldMedics,3);
 const old=E.createWorld(0,1234,{},17,1500);const e=E.economy(old,'sol');
 assert.ok(e.food>350);assert.ok(e.civilianFood>0);assert.ok(e.granary>0);
 assert.throws(()=>E.apply(old,'sol','PROVISION_ARMY',{level:2},0));
});

test('forecast and resolved battle share new premium provisioning modifiers',()=>{
 const w=E.createWorld(1234,1234,{},21,1500,'next-1');w.raids={};
 const dest=w.site.sol1;dest.owner='mire';dest.troops=38;dest.b.barracks=0;dest.b.fortification=1;
 w.site.sol0.b.barracks=0;w.site.mire0.b.barracks=0;
 w.realms.sol.research.warfare=2;w.realms.mire.research.warfare=2;
 w.realms.sol.research.provisioning=1;w.realms.mire.research.provisioning=1;
 E.apply(w,'sol','PROVISION_ARMY',{level:3},1234);
 E.apply(w,'mire','PROVISION_ARMY',{level:2},1234);
 E.apply(w,'sol','ATTACK',{from:'sol0',to:'sol1',n:101},1234);
 const o=w.orders[0],forecast=E.view(w,'sol',1234).orders.find(x=>x.id===o.id).forecast;
 E.advance(w,o.end);const b=w.realms.sol.reports.find(r=>r.battle).battle;
 assert.equal(b.review.att.provisions,2);assert.equal(b.review.def.provisions,1);
 assert.equal(b.as,forecast.as);assert.equal(b.ds,forecast.ds);
});
