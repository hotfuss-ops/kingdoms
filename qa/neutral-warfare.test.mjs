import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import {G,villageFixture} from './neutral-warfare-fixture.mjs';
const DAY=24*E.H;
test('V67 screenshot scenario: 115 v 90, excellent provisioning, Warfare 1 each, exactly 36 casualties and 79 survivors',()=>{
 const level=G.neutralWarfareLevel(0,6*E.H);
 assert.equal(level,1);
 assert.deepEqual(G.battleDamage(115,90,3,level),{armySizeA:2,armySizeD:1,armor:0,attDamage:5,defDamage:2});
 assert.deepEqual(G.deterministicBattle(115,90,3,level),{won:true,al:36,dl:90,as:79,ds:0,rounds:36});
 assert.equal(G.deterministicBattle(115,90,3,G.neutralWarfareLevel(0,DAY)).as,61);
 assert.equal(G.deterministicBattle(115,90,3,G.neutralWarfareLevel(0,2*DAY)).as,43);
 assert.equal(G.deterministicBattle(115,90,3,G.neutralWarfareLevel(0,4*DAY)).as,7);
});
for(const version of [16,17,18,19])test('Map '+version+' authoritative village battle and pre-arrival forecast share level 1',()=>{
 const {w,from,to}=villageFixture(version);
 E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:115},0);
 const o=w.orders.find(o=>o.type==='march'),f=E.view(w,'sol',0).orders.find(x=>x.id===o.id).forecast;
 assert.ok(o.end<DAY);assert.ok(f);assert.deepEqual([f.won,f.as,f.ds],[true,79,0]);
 const saved=JSON.parse(JSON.stringify(w));
 E.advance(w,o.end);E.advance(saved,o.end);assert.deepEqual(w,saved);
 const actual=w.realms.sol.reports.find(r=>r.battle?.site===to.id).battle;
 assert.deepEqual([actual.won,actual.as,actual.ds,actual.al],[true,79,0,36]);
 assert.equal(w.site[to.id].owner,'sol');assert.equal(w.realms.sol.research.warfare,1);
});
test('Neutral monster raid on day 1 uses Warfare 1 in actual combat',()=>{
 const w=E.createWorld(0,1234,{},17,1000),m=E.campaignMap(17),ss=m.sites.map(s=>({...s,...w.layout[s.id]})),M=globalThis.KingdomsCircles;
 w.raids={};const camp=ss.find(s=>s.type==='barbarian'),target=ss.find(s=>s.id==='sol0');
 // An already marching whole-creature stack. Actual combat is resolved by the normal raid path.
 const n=50,end=E.H,roster=M.spawn(n,()=>0);w.site.sol0.troops=100;w.site.sol0.b.barracks=0;w.site.sol0.b.fortification=0;
 w.orders.push({id:'monster-raid',owner:camp.r,type:'raid',from:camp.id,to:target.id,n,start:0,end,victim:'sol',monsters:roster,hexes:[camp.hex,target.hex],legs:[{hex:target.hex,hours:1,arrivalHours:1}],points:[[camp.x,camp.y],[target.x,target.y]]});
 const e=E.economy(w,'sol'),bonus=G.combatAttack(w.realms.sol.research.warfare,w.realms.sol.council,e.food,e.consume);
 const expected=G.deterministicBattle(n,100,1,bonus);
 E.advance(w,end);const actual=w.realms.sol.reports.find(r=>r.battle?.raid&&r.battle.site==='sol0').battle;
 assert.deepEqual([actual.as,actual.ds,actual.al,actual.dl],[expected.as,expected.ds,expected.al,expected.dl]);
 assert.equal(w.site.sol0.troops,expected.ds);
});
