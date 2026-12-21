import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import {MAPS,POLICY_NAMES,POLICIES,makeGraph,observe,councilOrders,makeSchedule,runCampaign} from './balance/simulator.mjs';
import {summarize,csv} from './balance/run.mjs';

test('balance schedule rotates all six policies through every seat on every map',()=>{
 const jobs=makeSchedule({blocks:1,controls:1});
 assert.equal(jobs.length,28);
 const diagnostics=makeSchedule({maps:[3],blocks:0,controls:2,mirrorPolicy:"all",randomizeTradeTies:true});
 assert.equal(diagnostics.length,12);assert.ok(diagnostics.every(j=>j.randomizeTradeTies&&new Set(Object.values(j.assignments)).size===1));
 for(const [players,v] of Object.entries(MAPS)){
  const rows=jobs.filter(j=>j.players===Number(players)),keys=E.campaignMap(v).playerKeys;
  const mixed=rows.filter(j=>j.mode==='mixed');assert.equal(mixed.length,6);
  assert.equal(new Set(mixed.map(j=>j.seed)).size,1);
  for(const k of keys)assert.deepEqual(mixed.map(j=>j.assignments[k]).sort(),[...POLICY_NAMES].sort());
  assert.ok(Object.values(rows.find(j=>j.mode==='mirror').assignments).every(p=>p==='balanced'));
 }
});
test('bot observation agrees with the public projection and hides private rival data',()=>{
 const w=E.createWorld(0,1234,{},16,1500),m=E.campaignMap(16),g=makeGraph(w,m),k='sol',view=E.view(w,k,0);
 const obs=observe(w,k,g);
 for(const s of g.named){
  const a=obs.site[s.id],b=view.site[s.id];
  assert.equal(a.owner,b.owner);assert.equal(a.pop,b.pop);
  if(a.owner===k){assert.equal(a.troops,b.troops);assert.deepEqual(a.b,b.b);}
  else{assert.equal(a.publicTroops,b.publicTroops);assert.equal(a.troops,undefined);assert.equal(a.b,undefined);}
 }
 const rival=g.named.find(s=>w.site[s.id].owner==='alder');
 w.site[rival.id].troops+=99999;w.realms.alder.gold+=777777;w.realms.alder.research.warfare=99;
 assert.deepEqual(observe(w,k,g),obs);
 // An undetected enemy order must remain invisible; the same detected order is visible.
 w.orders.push({id:'hidden',type:'march',owner:'alder',to:'sol0',from:rival.id,n:100,end:3600000,legs:[]});
 assert.ok(!observe(w,k,g).orders.some(a=>a.id==='hidden'));
 w.intel[k]??={};w.intel[k].hidden=0;
 const known=observe(w,k,g).orders.find(a=>a.id==='hidden');assert.equal(known.n,100);assert.equal(known.from,undefined);
});
test('authoritative simulation reproducible, legal actions, and checkpoints immutable',()=>{
 const opts={players:3,seed:1234,victoryTarget:1000,interval:6,maxHours:24,trace:true};
 const a=runCampaign(opts),b=runCampaign(opts);
 assert.deepEqual(a,b);assert.deepEqual(runCampaign({...opts,randomizeTradeTies:true}),runCampaign({...opts,randomizeTradeTies:true}));assert.equal(a.completed,false);assert.deepEqual(a.winners,[]);
 assert.equal(a.hours,24);assert.equal(a.mapVersion,16);assert.equal(a.victoryTarget,1000);
 assert.ok(Object.values(a.realms).every(v=>v.actions.total>0&&v.actions.BUILD>0&&v.actions.ATTACK>0&&v.troops>=0&&v.treasury>=0));
 assert.ok(Object.values(a.timeline[0].realms).every(v=>v.actions.total===0&&v.vp===0));
 assert.equal(a.checkpoints[0].milestone,24);assert.deepEqual(a.checkpoints[0].realms,a.realms);
 const summary=summarize([a]);assert.equal(summary.games,1);assert.equal(summary.completed,0);assert.equal(summary.timedOut,1);
 assert.ok(summary.strategy.every(v=>v.wins===0));assert.equal(csv([a]).trim().split('\n').length,4);
});
test('8-player smoke with all six personalities',()=>{
 const r=runCampaign({players:8,seed:330,interval:6,maxHours:24});
 assert.equal(Object.keys(r.realms).length,8);
 assert.deepEqual(new Set(Object.values(r.realms).map(v=>v.policy)),new Set(POLICY_NAMES));
 assert.ok(Object.values(r.realms).every(v=>v.actions.total>0));
});

test('economist replaces a lost partner without duplicating an occupied ambassador partner',()=>{
 const w=E.createWorld(0,1234,{},18,1500),m=E.campaignMap(18),g=makeGraph(w,m),k=m.playerKeys[0],lost=m.playerKeys[1],reserved=m.playerKeys[2];
 for(const s of g.named)if(w.site[s.id].owner===lost&&s.type==='town')w.site[s.id].owner=k;
 const o=observe(w,k,g);
 o.time=48*E.H;o.council={seats:{amb1:'aldric',amb2:'elara'},partners:{amb1:lost,amb2:reserved},locks:{}};
 const plan=councilOrders(o,g,POLICIES.economist),replacement=plan.find(([kind,p])=>kind==='PARTNER'&&p.role==='amb1');
 assert.ok(replacement);assert.notEqual(replacement[1].partner,reserved);assert.notEqual(replacement[1].partner,lost);
});
