import {balanceFood} from '../qa/fixture57.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as legacy from './engine.mjs';
import * as modern from './engine-v36.mjs';
import {SITES as legacySites} from './world-v30.mjs';
import {SITES as modernSites} from './world-v36.mjs';
const G=globalThis.KingdomsV36,DAY=86400000;
test('City cost uses existing completed levels only, with non-compounding 5% and no Palace or retired building keys',()=>{
 assert.equal(G.cityBuildingLevels({}),0);
 assert.equal(G.cityBuildingLevels({barracks:2,academy:2,granary:2,tradepost:2,fortification:1,palace:1,spies:99}),9);
 assert.equal(G.cityDevelopmentCost(300,{}),300);
 assert.equal(G.cityDevelopmentCost(300,{barracks:1}),315);
 assert.equal(G.cityDevelopmentCost(351,{barracks:2,academy:2,granary:2,tradepost:2,fortification:1}),509);
 assert.equal(G.cityDevelopmentCost(504,{barracks:2,academy:2,granary:2,tradepost:2,fortification:1}),731);
 assert.equal(G.cityDevelopmentCost(300,{barracks:6,academy:6,granary:6,tradepost:6,fortification:5}),735);
});
test('Neutral Warfare starts at 1 on day 1 and upgrades every elapsed 24 hours',()=>{
 const start=123456789;
 for(const [offset,expected] of [[-1,1],[0,1],[DAY-1,1],[DAY,2],[2*DAY-1,2],[2*DAY,3],[3*DAY-1,3],[3*DAY,4],[4*DAY-1,4],[4*DAY,5],[7*DAY-1,7],[7*DAY,8],[10*DAY,11],[100*DAY,101],[NaN,1]]){
  assert.equal(G.neutralWarfareLevel(start,start+offset),expected);
 }
});
for(const [name,e,sites] of [['legacy',legacy,legacySites],['modern',modern,modernSites]]){
 test(name+' city-specific construction cost is debited exactly once and changes only after completion',()=>{
  const w=e.createWorld(0,1234);w.raids={};const b=w.site.sol0.b;
  assert.equal(G.cityBuildingLevels(b),4);
  const old=JSON.parse(JSON.stringify(w));delete old.site.sol0.b.fortification;old.site.sol0.b.spies=7;
  e.apply(old,'sol','BUILD',{siteId:'sol0',building:'fortification'},0);
  assert.equal(old.realms.sol.gold,640);
  assert.equal(G.cityBuildingLevels(old.site.sol0.b),4);
  const o=old.orders.find(x=>x.type==='build');assert.equal(o.end,5*e.H);
  assert.throws(()=>e.apply(old,'sol','BUILD',{siteId:'sol0',building:'granary'},0),/busy/);
  const save=JSON.parse(JSON.stringify(old));e.advance(old,o.end);e.advance(save,o.end);assert.deepEqual(old,save);
  assert.equal(G.cityBuildingLevels(old.site.sol0.b),5);
  const balance=old.realms.sol.gold;
  e.apply(old,'sol','BUILD',{siteId:'sol0',building:'fortification'},o.end);
  assert.equal(balance-old.realms.sol.gold,439);
  old.realms.sol.gold+=1000;const other=old.site.sol1.b;const before=old.realms.sol.gold;
  e.apply(old,'sol','BUILD',{siteId:'sol1',building:'fortification'},o.end);
  assert.equal(before-old.realms.sol.gold,Math.round(300*(100+5*G.cityBuildingLevels(other))/100));
 });
 test(name+' neutral Warfare affects both offense and defense',()=>{
  for(const [at,owner,level] of [[DAY-1,'mire',1],[DAY,'mire',2],[2*DAY,'mire',3],[4*DAY,'mire',5],[7*DAY,'alder',0]]){
   const start=1234000,w=e.createWorld(start,1234);w.raids={};w.site.sol1.owner=owner;w.site.sol1.b.barracks=0;w.site.sol1.troops=100;
   const route=(name==='modern'?e.expeditionRoute:e.route)(w,'sol','sol0','sol1');assert.ok(route);
   const departure=start+at-Math.round(route.hours*e.H);
   assert.ok(departure>=start);e.advance(w,departure);w.site.sol0.troops=105;balanceFood(e,w,'sol');if(owner==='alder')balanceFood(e,w,'alder');
   e.apply(w,'sol','ATTACK',{from:'sol0',to:'sol1',n:105},departure);const o=w.orders.find(x=>x.type==='march');
   assert.equal(o.end,start+at);
   const expected=G.deterministicBattle(105,100,1,owner==='alder'?1:level);
   const cloned=JSON.parse(JSON.stringify(w));e.advance(w,o.end);e.advance(cloned,o.end);assert.deepEqual(w,cloned);
   const battle=w.realms.sol.reports.find(r=>r.battle?.site==='sol1').battle;
   assert.equal(battle.won,expected.won);assert.equal(battle.as,expected.as);assert.equal(battle.ds,expected.ds);
  }
 });
 test(name+' neutral raiders gain their timed Warfare on offense',()=>{
  const w=e.createWorld(0,1234);w.raids={};w.site.sol1.owner='mire';w.site.sol0.b.barracks=0;
  const r=e.route(w,'mire','sol1','sol0','sol');assert.ok(r);
  const end=4*DAY,start=end-Math.round(r.hours*e.H);
  assert.ok(start>=0);e.advance(w,start);w.site.sol0.troops=100;balanceFood(e,w,'sol');
  const n=105;w.orders.push({id:'neutral-raid-qa',owner:'mire',type:'raid',from:'sol1',to:'sol0',n,start,end,victim:'sol',hexes:r.hexes,legs:r.legs,points:r.points});
  const expected=G.deterministicBattle(n,100,5,1);
  e.advance(w,end);const report=w.realms.sol.reports.find(x=>x.battle?.raid&&x.battle.site==='sol0').battle;
  assert.equal(report.as,expected.as);assert.equal(report.ds,expected.ds);assert.equal(w.site.sol0.owner,'sol');
 });
}
