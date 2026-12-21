import {balanceFood} from '../qa/fixture57.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as legacy from './engine.mjs';
import * as modern from './engine-v36.mjs';
import {SITES as legacySites} from './world-v30.mjs';
import {SITES as modernSites} from './world-v36.mjs';
const G=globalThis.KingdomsV36;

test('Fortification blocks fixed damage after all attack bonuses and tower provides one defense',()=>{
 assert.equal(G.fortificationBonus(1),1);assert.equal(G.fortificationBonus(2),2);assert.equal(G.fortificationBonus(4),4);
 assert.equal(G.deterministicBattle(41,39,1,1,0).won,true);
 assert.equal(G.deterministicBattle(41,39,1,1,1).won,false);
 assert.equal(G.battleDamage(300,200,3,1,2).attDamage,4);
 assert.equal(G.battleDamage(300,200,3,1,0,true).attDamage,5);
 assert.equal(G.battleDamage(100,100,1,1,99).attDamage,1);
 for(const [a,d] of [[100,100],[110,100],[5,4],[101,100],[0,2],[5,0]]){
  assert.deepEqual(G.deterministicBattle(a,d,1,1,0),G.deterministicBattle(a,d));
  assert.deepEqual(G.deterministicBattle(a,d,1,1,0,true),G.deterministicBattle(a,d,1,1,1));
 }
});
for(const [name,e,sites] of [['legacy',legacy,legacySites],['modern',modern,modernSites]]){
 test(name+' Fortification builds in cities using current cost, time, cap and old-save defaults',()=>{
  const w=e.createWorld(0,1234);w.raids={};const v=w.site.sol0;
  assert.equal(v.b.fortification,0);
  // Old saves had no Fortification key.
  for(const a of Object.values(w.site))delete a.b.fortification;
  const previousEconomy=e.economy(w,'sol');
  v.b.fortification=2;assert.deepEqual(e.economy(w,'sol'),previousEconomy);delete v.b.fortification;
  const before=w.realms.sol.gold;e.apply(w,'sol','BUILD',{siteId:'sol0',building:'fortification'},0);
  const o=w.orders.at(-1);assert.equal(before-w.realms.sol.gold,360);assert.equal(o.end,5*e.H);
  assert.throws(()=>e.apply(w,'sol','BUILD',{siteId:'sol0',building:'fortification'},0),/busy/);
  const land=sites.find(s=>(w.layout?.[s.id]?.type??s.type)==='land'&&w.site[s.id].owner==='sol');
  assert.ok(land);assert.throws(()=>e.apply(w,'sol','BUILD',{siteId:land.id,building:'fortification'},0),/Invalid construction/);
  const clone=JSON.parse(JSON.stringify(w));e.advance(w,o.end);e.advance(clone,o.end);assert.deepEqual(w,clone);assert.equal(v.b.fortification,1);
  assert.equal(e.view(w,'sol',o.end).site.sol0.b.fortification,1);assert.ok(!('b' in e.view(w,'alder',o.end).site.sol0));
  const balance=w.realms.sol.gold;e.apply(w,'sol','BUILD',{siteId:'sol0',building:'fortification'},o.end);
  assert.equal(balance-w.realms.sol.gold,439);const level2=w.orders.at(-1);e.advance(w,level2.end);assert.equal(v.b.fortification,2);
  v.b.fortification=4;assert.throws(()=>e.apply(w,'sol','BUILD',{siteId:'sol0',building:'fortification'},level2.end),/maximum level/);
 });
 test(name+' authoritative city combat uses defender fortifications only',()=>{
  for(const [fort,expected] of [[0,true],[1,false]]){
   const w=e.createWorld(0,1234);w.raids={};w.site.sol1.owner='alder';w.site.sol1.troops=39;w.site.sol1.b.barracks=0;w.site.sol1.b.fortification=fort;w.site.sol0.troops=41;w.site.sol0.b.fortification=6;balanceFood(e,w,'sol');balanceFood(e,w,'alder');
   e.apply(w,'sol','ATTACK',{from:'sol0',to:'sol1',n:41},0);
   const o=w.orders[0];e.advance(w,o.end);
   const battle=w.realms.sol.reports.find(r=>r.battle?.site==='sol1').battle;
   assert.equal(battle.won,expected);assert.equal(battle.as,expected?1:0);assert.equal(battle.ds,expected?0:19);
   assert.equal(w.site.sol1.owner,expected?'sol':'alder');
   assert.equal(w.site.sol1.b.fortification,fort);
  }
 });
}
