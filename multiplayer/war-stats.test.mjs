import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as legacy from './engine.mjs';
import * as modern from './engine-v36.mjs';
import {SITES,REALMS,REGIONS} from './world-v30.mjs';
import {diffProjection,mergeProjection} from './sync.mjs';
const A=globalThis.KingdomsGlobalStats;
const realms=['sol','alder','frost'],regions={sol:{name:'Solgard'},alder:{name:'Alder'},frost:{name:'Frost'}};
const report=(t=1)=>({t,battle:{site:'a',attacker:'Solgard',defender:'Alder',a:40,d:30,al:12,dl:30,as:28,ds:0}});
test('backfill deduplicates mirrored reports, preserves distinct identical battles, marks truncated history',()=>{
 const r=report(),other={...r,battle:{...r.battle,won:false,delta:{gold:-10}}},neutral={...r,battle:{...r.battle,defender:'Monster camp'}};
 const a=A.backfillWarStats(realms,regions,[[r,r,neutral],[other]]);
 assert.equal(a.kills.sol.alder,60);assert.equal(a.kills.alder.sol,24);assert.equal(a.kills.sol.frost,0);assert.equal(a.partial,false);
 assert.equal(A.backfillWarStats(realms,regions,[Array.from({length:200},()=>({msg:'event'}))]).partial,true);
 const w={};const before=A.warStatsFor(w,realms,regions,[[r],[other]]);assert.equal(w.warStats,undefined);
 A.addWarBattle(A.ensureWarStats(w,realms,regions,[[r],[other]]),'alder','frost',3,7);
 const saved=JSON.parse(JSON.stringify(w));assert.equal(A.warStatsFor(saved,realms,regions,[[]]).kills.sol.alder,before.kills.sol.alder);assert.equal(saved.warStats.kills.alder.frost,7);assert.equal(saved.warStats.kills.frost.alder,3);
});
for(const [name,E,sites,keys] of [['legacy',legacy,SITES,REALMS],['modern',modern,modern.campaignMap(2).sites,modern.campaignMap(2).playerKeys]]){
 test(name+' battle record, read-only view, sync, persistence',()=>{
  const w=E.createWorld(0,1234);w.raids={};const from=sites.find(s=>s.id==='sol0');
  const route=E.expeditionRoute??E.route;
  const to=sites.find(s=>s.id!==from.id&&(w.layout?.[s.id]?.type??s.type)==='town'&&w.site[s.id].owner!=='sol'&&route(w,'sol',from.id,s.id));
  assert.ok(to,'reachable hostile settlement');w.site[to.id].owner='alder';w.site[to.id].troops=30;w.site[from.id].troops=100;
  const initial=E.view(w,'sol',0);assert.equal(initial.warStats.kills.sol.alder,0);
  E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:90},0);const order=w.orders.find(o=>o.type==='march');E.advance(w,order.end);
  const sol=E.view(w,'sol',order.end),alder=E.view(w,'alder',order.end),b=w.realms.sol.reports.find(r=>r.battle?.site===to.id).battle;
  assert.equal(sol.warStats.kills.sol.alder,b.dl);assert.equal(sol.warStats.kills.alder.sol,b.al);assert.deepEqual(sol.warStats,alder.warStats);assert.deepEqual(mergeProjection(initial,diffProjection(initial,sol)).warStats,sol.warStats);
  const old=structuredClone(w);delete old.warStats;const original=structuredClone(old);assert.deepEqual(E.view(old,'sol',order.end).warStats,sol.warStats);assert.deepEqual(old,original);
  for(const k of keys)w.realms[k].reports=[];assert.deepEqual(E.view(JSON.parse(JSON.stringify(w)),'sol',order.end).warStats,sol.warStats);
 });
}

test('mid-path clash counts exactly once before winner reaches destination',()=>{
 const E=modern,w=E.createWorld(0,4321);w.raids={};const sites=E.campaignMap(2).sites.map(s=>({...s,...w.layout[s.id]}));
 const from=sites.find(s=>s.type==='watchtower'&&s.r==='sol'),to=sites.find(s=>s.type==='town'&&s.r!=='sol'&&E.expeditionRoute(w,'sol',from.id,s.id)?.hours>=4);
 assert.ok(to);w.site[to.id].owner='alder';w.site[to.id].troops=80;w.site[from.id].troops=160;
 E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:150},0);E.advance(w,E.H);E.apply(w,'alder','ATTACK',{from:to.id,to:from.id,n:70},E.H);
 const e=globalThis.KingdomsV36.nextEncounter(w.orders,E.H);assert.ok(e);
 E.advance(w,e.at);
 const b=w.realms.sol.reports.find(r=>r.battle?.encounter).battle;
 const attacker=e.attacker.owner,defender=e.defender.owner;
 assert.equal(w.warStats.kills[attacker][defender],b.dl);assert.equal(w.warStats.kills[defender][attacker],b.al);
 const saved=structuredClone(w);delete saved.warStats;assert.deepEqual(E.view(saved,'sol',e.at).warStats,E.view(w,'sol',e.at).warStats);
});
