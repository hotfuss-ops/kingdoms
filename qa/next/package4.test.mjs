import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
import '../../simulation.js';
const G=globalThis.KingdomsV36,N=globalThis.KingdomsNext;
test('Recovery is additive, whole soldiers, capped at actual losses',()=>{
 const c={seats:{cleric:'mira'}};
 assert.equal(N.recoveryCount(100,{fieldMedics:2},c),16);
 assert.equal(N.recoveryCount(50,{fieldMedics:1},{}),2);
 assert.equal(N.recoveryCount(100,{fieldMedics:100},c),100);
 assert.equal(N.recoveryCount(100,{},{}),0);
});
test('Third council slot and field medics enabled only in next, 24-hour lock retained',()=>{
 const w=E.createWorld(1234,1234,{},21,1500,'next-1'),a=w.realms.sol;
 a.innovations=1000;
 for(const [role,id] of [['marshal','aldric'],['steward','elara'],['cleric','mira']])E.apply(w,'sol','COUNCIL',{role,id},1234);
 assert.equal(Object.keys(a.council.seats).length,3);assert.equal(a.council.seats.cleric,'mira');
 assert.throws(()=>E.apply(w,'sol','COUNCIL',{role:'cleric',id:''},1234),/locked/);
 E.apply(w,'sol','RESEARCH',{key:'fieldMedics'},1234);assert.equal(a.research.fieldMedics,1);
 const classic=E.createWorld(1234,1234,{},17,1500);classic.realms.sol.innovations=1000;
 assert.throws(()=>E.apply(classic,'sol','COUNCIL',{role:'cleric',id:'aldric'},1234));
 assert.throws(()=>E.apply(classic,'sol','COUNCIL',{role:'marshal',id:'mira'},1234));
 assert.throws(()=>E.apply(classic,'sol','RESEARCH',{key:'fieldMedics'},1234));
});
function battleWorld(){
 const w=E.createWorld(1234,1234,{},21,1500,'next-1');w.raids={};
 const dest=w.site.sol1;dest.owner='mire';dest.troops=38;dest.b.barracks=0;dest.b.fortification=1;
 w.realms.sol.research.warfare=2;w.realms.mire.research.warfare=2;
 return w;
}
test('Both sides recover at capital, without changing battle outcome or gross war statistics',()=>{
 const base=battleWorld(),w=structuredClone(base);
 w.realms.sol.research.fieldMedics=2;w.realms.sol.council.seats.cleric='mira';w.realms.mire.research.fieldMedics=1;
 for(const x of [base,w]){E.apply(x,'sol','ATTACK',{from:'sol0',to:'sol1',n:101},1234);E.advance(x,x.orders[0].end);}
 const b=w.realms.sol.reports.find(r=>r.battle).battle,orig=base.realms.sol.reports.find(r=>r.battle).battle;
 assert.equal(b.al,orig.al);assert.equal(b.dl,orig.dl);
 assert.equal(b.recovery.att.count,Math.round(b.al*.16));assert.equal(b.recovery.def.count,Math.round(b.dl*.03));
 assert.equal(w.site.sol0.troops-base.site.sol0.troops,b.recovery.att.count);
 assert.equal(w.site.mire0.troops-base.site.mire0.troops,b.recovery.def.count);
 assert.deepEqual(E.view(w,'sol',w.nextTick-1).warStats,E.view(base,'sol',base.nextTick-1).warStats);
});
test('Dispossessed defender receives recovered troops in reserve, not its captured capital',()=>{
 const w=battleWorld();w.site.mire0.owner='sol';w.realms.mire.research.fieldMedics=10;
 const base=w.realms.mire.reserve||0;
 E.apply(w,'sol','ATTACK',{from:'sol0',to:'sol1',n:101},1234);E.advance(w,w.orders[0].end);
 const b=w.realms.sol.reports.find(r=>r.battle).battle;
 assert.equal(b.recovery.def.site,null);assert.equal(w.realms.mire.reserve-base,b.recovery.def.count);
});
test('Forecast adds recovered soldiers to later capital defense without mutating state',()=>{
 const v={sol0:{owner:'sol',troops:50},mire1:{owner:'mire',troops:100}},ss={sol0:{id:'sol0',type:'town'},mire1:{id:'mire1',type:'town'}};
 const orders=[{id:'one',owner:'sol',type:'march',to:'mire1',n:50,end:100},{id:'two',owner:'mire',type:'march',to:'sol0',n:55,end:200}];
 const cfg={realm:'sol',orderList:orders,siteFor:id=>ss[id],stateFor:id=>v[id],player:()=>true,strength:()=>1,nextTick:999,rateFor:()=>0,relative:true};
 const before=G.committedForecasts(cfg).get('two'),after=G.committedForecasts({...cfg,recoverFor:(r,n)=>r==='sol'?Math.round(n*.1):0}).get('two');
 assert.equal(before.defenders,50);assert.equal(after.defenders,55);assert.equal(v.sol0.troops,50);
});
test('Read-only simulation returns soldiers to own capital without mutating snapshot',()=>{
 const site={sol0:{owner:'sol',troops:50,b:{}},mire1:{owner:'neutral',def:100,b:{}}},ss={sol0:{id:'sol0',name:'Capital',type:'town'},mire1:{id:'mire1',name:'Front',type:'town'}};
 const w={ruleset:'next-1',start:0,nextTick:99999,site,orders:[{id:'one',owner:'sol',type:'march',to:'mire1',n:50,end:100}],research:{fieldMedics:2},council:{seats:{cleric:'mira'}}};
 const result=globalThis.KingdomsSimulation.project(w,100,{start:0,realm:'sol',sites:ss,players:['sol'],attack:1,defense:1});
 assert.equal(result.state.site.sol0.troops,58);assert.equal(w.site.sol0.troops,50);
});
