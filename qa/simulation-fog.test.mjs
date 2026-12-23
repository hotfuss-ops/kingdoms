import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import {ProjectionCache} from '../multiplayer/sync.mjs';
import '../simulation.js';
const G=globalThis.KingdomsV36,H=E.H,Sim=globalThis.KingdomsSimulation;
const fresh=()=>E.createWorld(0,1234,{},16,1500);
const names=w=>E.campaignMap(w.mapVersion).sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.type!=='land');
test('intelligence frontier is bounded in travel hours, not unbounded propagation',()=>{
 const x={a:{id:'a',site:'a',neighbors:['b']},b:{id:'b',site:'b',neighbors:['a','c']},c:{id:'c',site:'c',neighbors:['b','d']},d:{id:'d',site:'d',neighbors:['c','e']},e:{id:'e',site:'e',neighbors:['d']}};
 const state=Object.fromEntries(Object.keys(x).map(id=>[id,{owner:id==='a'?'sol':'neutral'}]));
 assert.deepEqual([...G.intelligenceReach(x,state,'sol',6,()=>2,{a:{type:'town'}}).keys()],['a','b','c','d']);
});
test('neutral rosters, counts and committed battle forecasts cannot reveal hidden defenders; intelligence expands coverage',()=>{
 const w=fresh(),v=E.view(w,'sol',0),ss=names(w),hidden=ss.filter(s=>v.site[s.id].intelHidden),known=ss.filter(s=>v.site[s.id].publicTroops!==undefined);
 assert.ok(hidden.length&&known.length);assert.ok(hidden.every(s=>v.site[s.id].publicTroops===undefined&&v.site[s.id].monsters===undefined));
 const target=hidden.find(s=>E.expeditionRoute(w,'sol','sol0',s.id));
 if(target){E.apply(w,'sol','ATTACK',{from:'sol0',to:target.id,n:1},0);const order=E.view(w,'sol',0).orders.find(o=>o.type==='march');assert.equal(order.forecast,undefined);}
 w.realms.sol.research.intelligence=10;const expanded=E.view(w,'sol',0);
 assert.ok(ss.filter(s=>expanded.site[s.id].publicTroops!==undefined).length>known.length);
});
test('opaque projected IDs resolve only for the owning projection',()=>{
 const w=fresh();E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n:10},0);let n=0;const cache=new ProjectionCache(()=>`opaque-${++n}`);
 const view=cache.current(w,'sol',0,E.view).state;const shown=view.orders.find(o=>o.type==='transfer'),actual=w.orders.find(o=>o.type==='transfer');
 assert.notEqual(shown.id,actual.id);assert.equal(cache.resolveOrder('sol',shown.id),actual.id);assert.equal(cache.resolveOrder('alder',shown.id),null);
});
const fixture=hidden=>{
 const base={start:0,nextTick:H,site:{a:{owner:'sol',troops:50,def:0,b:{barracks:0},pop:100},b:{owner:'neutral',troops:0,def:hidden?0:20,intelHidden:hidden,b:{},pop:0},c:{owner:'sol',troops:10,def:0,b:{},pop:0}},orders:[{id:'one',owner:'sol',type:'march',from:'a',to:'b',n:80,start:0,end:2*H,hexes:['a','b'],points:[[0,0],[1,0]],legs:[{hex:'b',hours:2,arrivalHours:2}],waypoint:'c'}]};
 const ctx={start:0,realm:'sol',players:['sol','alder'],sites:{a:{id:'a',type:'town',name:'A'},b:{id:'b',type:'mine',name:'B'},c:{id:'c',type:'mine',name:'C'}},circles:false,barracks:5,neutralRecruit:3,attack:1,defense:1,route:(a,b)=>({hours:2,hexes:[a,b],legs:[{hex:b,hours:2,arrivalHours:2}],points:[[1,0],[2,0]]})};return {base,ctx};
};
test('military scrub replay is deterministic, reversible, and never mutates the source; known victory launches the waypoint',()=>{
 const {base,ctx}=fixture(false),copy=JSON.stringify(base);
 const before=Sim.project(base,H,ctx),after=Sim.project(base,2*H,ctx),end=Sim.project(base,4*H,ctx);
 assert.equal(before.state.orders[0].id,'one');assert.equal(after.state.site.b.owner,'sol');assert.equal(after.state.site.b.troops,0);
 const m=G.deterministicBattle(80,20,1,1);assert.equal(after.state.orders[0].n,m.as);assert.equal(end.state.site.c.troops,10+m.as);
 assert.deepEqual(Sim.project(base,H,ctx),before);assert.equal(JSON.stringify(base),copy);
});
test('unknown defenders never produce a fabricated capture or queued leg',()=>{
 const {base,ctx}=fixture(true),out=Sim.project(base,4*H,ctx);
 assert.equal(out.state.site.b.owner,'neutral');assert.equal(out.state.site.b.uncertain,true);assert.ok(out.events.some(e=>e.uncertain));assert.equal(out.state.site.c.troops,10);assert.equal(out.state.orders.length,0);
});

test('Known monster stack grows deterministically in the timeline without changing live roster',()=>{
 const {base,ctx}=fixture(false),M=globalThis.KingdomsCircles;
 base.orders=[];base.site.b.def=50;base.site.b.monsters=M.spawn(50,()=>.9999);ctx.circles=true;ctx.sites.b.type='barbarian';ctx.sites.b.r='neutral';
 const snapshot=JSON.stringify(base),out=Sim.project(base,3*H,ctx);
 assert.equal(out.state.site.b.def,60);
 assert.deepEqual(out.state.site.b.monsters,[...base.site.b.monsters,...M.reinforce(base.site.b.monsters,10)]);
 assert.equal(JSON.stringify(base),snapshot);
});
