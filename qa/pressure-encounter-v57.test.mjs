import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import * as E from '../multiplayer/engine-v36.mjs';
import {balanceFood} from './fixture57.mjs';
const G=globalThis.KingdomsV36,H=E.H;
test('pressure: strongest single named location, distance 3, equal pressure neutral; no recursive paint',()=>{
 const ids=Array.from({length:11},(_,i)=>'h'+i),X=Object.fromEntries(ids.map((id,i)=>[id,{id,site:id,neighbors:[ids[i-1],ids[i+1]].filter(Boolean)}])),S=Object.fromEntries(ids.map((id,i)=>[id,{id,hex:id,type:[0,4].includes(i)?'town':'land'}])),w=Object.fromEntries(ids.map(id=>[id,{owner:id==='h0'?'sol':'alder'}]));
 G.repaintTerritory(X,S,w);assert.deepEqual(ids.map(id=>w[id].owner),['sol','sol','unclaimed','alder','alder','alder','alder','alder','unclaimed','unclaimed','unclaimed']);
 w.h4.owner='sol';G.repaintTerritory(X,S,w);assert.equal(w.h2.owner,'sol');assert.equal(w.h8.owner,'unclaimed');assert.equal(w.h7.owner,'sol');
});
test('seven city thresholds, all food thresholds, growth slope and default economy',()=>{
 for(const [pop,tier] of [[0,1],[499,1],[500,2],[999,2],[1000,3],[1799,3],[1800,4],[2999,4],[3000,5],[4999,5],[5000,6],[7999,6],[8000,7]])assert.equal(G.settlementTier(pop),tier);
 for(const [food,bonus,growth] of [[0,-1,0],[95,-1,.035],[95.01,0,.03501],[100,0,.04],[109.99,0,.04999],[110,1,.05],[115,1,.055],[120,2,.06]]){assert.equal(G.provisioning(food,100).attack,bonus);assert.ok(Math.abs(G.foodGrowthRate(food,100)-growth)<1e-8);}
 assert.equal(G.validateCampaignSettings().neutralPopulation,1300);
 const w=E.createWorld(0,1234,{},11),income=E.economy(w,'sol');assert.equal(income.gold,24);assert.equal(income.civilianFood,500);assert.equal(income.armyFood,40);assert.equal(income.consume,540);assert.equal(G.provisioning(income.food,income.consume).attack,1);
 const clone=JSON.parse(JSON.stringify(w));clone.realms.sol.research.defensiveTactics=2;clone.realms.sol.research.warfare=0;assert.ok(G.migrateWorldInnovations(clone));assert.equal(clone.realms.sol.research.defensiveTactics,undefined);assert.equal(clone.realms.sol.research.warfare,1);assert.equal(clone.realms.sol.innovations,w.realms.sol.innovations+334);assert.equal(G.migrateWorldInnovations(clone),false);
});
for(const version of [2,9,10,11])test(version+' seeded/captured pressure matches sources; benchmark only on ownership changes',()=>{
 const w=E.createWorld(0,1234,{},version),m=E.campaignMap(version),S=Object.fromEntries(m.sites.map(s=>[s.id,{...s,...w.layout[s.id]}])),X=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 assert.equal(w.pressureVersion,1);const expected=G.pressureOwners(X,S,w.site);assert.deepEqual(Object.fromEntries(Object.entries(w.site).map(([id,v])=>[id,v.owner])),expected);
 const source=Object.values(S).find(s=>s.type==='watchtower'&&s.r==='sol'),target=Object.values(S).find(s=>s.type!=='land'&&s.r!=='sol'&&E.expeditionRoute(w,'sol',source.id,s.id));assert.ok(target);w.site[source.id].troops=1000;E.apply(w,'sol','ATTACK',{from:source.id,to:target.id,n:999},0);const o=w.orders.find(o=>o.type==='march');E.advance(w,o.end);assert.equal(w.site[target.id].owner,'sol');assert.deepEqual(Object.fromEntries(Object.entries(w.site).map(([id,v])=>[id,v.owner])),G.pressureOwners(X,S,w.site));
 const times=[];for(let i=0;i<100;i++){w.site[source.id].owner=i%2?'sol':'alder';const at=performance.now();G.repaintTerritory(X,S,w.site);times.push(performance.now()-at);}times.sort((a,b)=>a-b);console.log(version,'pressure p95 ms',times[95].toFixed(2));assert.ok(times[95]<100,'pressure computation is bounded');
});
test('exact reciprocal marches encounter, asymmetric logistics, tie deterministic, winner continues',()=>{
 const w=E.createWorld(0,4321);w.raids={};const m=E.campaignMap(2),S=m.sites.map(s=>({...s,...w.layout[s.id]}));
 const from=S.find(s=>s.type==='watchtower'&&s.r==='sol'),to=S.find(s=>s.type==='town'&&s.r!=='sol'&&E.expeditionRoute(w,'sol',from.id,s.id)?.hours>=4);assert.ok(to);w.site[to.id].owner='alder';w.site[to.id].troops=80;w.site[from.id].troops=160;balanceFood(E,w,'sol');balanceFood(E,w,'alder');
 E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:150},0);E.advance(w,H);E.apply(w,'alder','ATTACK',{from:to.id,to:from.id,n:70},H);
 const a=w.orders.find(o=>o.owner==='sol'&&o.type==='march'),d=w.orders.find(o=>o.owner==='alder'&&o.type==='march');assert.deepEqual(a.hexes,d.hexes.slice().reverse());const e=G.nextEncounter(w.orders,H);assert.ok(e.at>a.start&&e.at<a.end);assert.equal(e.attacker.id,a.id);const before=a.end;
 E.advance(w,2*H);w.realms.alder.innovations=100;E.apply(w,'alder','RESEARCH',{key:'logistics'},2*H);const refreshed=G.nextEncounter(w.orders,2*H);assert.ok(refreshed.at<=e.at);assert.ok(refreshed.at<Math.min(a.end,d.end));w.intel.sol[d.id]=2*H;w.intel.alder[a.id]=2*H;assert.equal(E.view(w,'sol',2*H).orders.find(o=>o.id===a.id).forecast.kind,'encounter');
 const cloned=JSON.parse(JSON.stringify(w));E.advance(w,refreshed.at);E.advance(cloned,refreshed.at);assert.deepEqual(w,cloned);assert.equal(w.orders.filter(o=>o.type==='march').length,1);assert.equal(w.orders.find(o=>o.type==='march').id,a.id);assert.equal(a.end,before);assert.ok(a.n>0&&a.n<150);assert.ok(w.realms.sol.reports.some(r=>r.battle?.encounter));assert.ok(w.realms.alder.reports.some(r=>r.battle?.encounter));assert.equal(w.site[to.id].owner,'alder');E.advance(w,a.end);assert.equal(w.site[to.id].owner,'sol');
});
test('no fights for shared route with different endpoints, same direction, or transfers',()=>{
 const a={id:'a',from:'u',to:'v',owner:'sol',type:'march',n:10,start:0,end:2*H,hexes:['u','v'],legs:[{hex:'v',hours:2,arrivalHours:2}],points:[[0,0],[1,0]]};
 const b={...a,id:'b',from:'v',to:'u',owner:'alder',hexes:['v','u'],legs:[{hex:'u',hours:2,arrivalHours:2}],points:[[1,0],[0,0]]};
 assert.equal(G.nextEncounter([a,b]).at,H);assert.equal(G.nextEncounter([a,b]).attacker.owner,'alder');
 assert.equal(G.nextEncounter([a,{...b,type:'transfer'}]),null);assert.equal(G.nextEncounter([a,{...b,to:'w'}]),null);assert.equal(G.nextEncounter([a,{...a,id:'c',owner:'alder'}]),null);
});
