import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
import '../../simulation.js';
const G=globalThis.KingdomsV36,N=globalThis.KingdomsNext,M=globalThis.KingdomsCircles,H=E.H;
function world(v=21){const w=E.createWorld(0,1234,{},v,1500,v>=20?'next-1':'classic');w.raids={};return w;}
const sites=w=>E.campaignMap(w.mapVersion).sites.map(s=>({...s,...w.layout[s.id]}));
test('Approved next travel table, cosmetic themes, water and mountain barriers',()=>{
 for(const [terrain,hours] of [['grassland',2.5],['forest',3],['river',3.5],['hill',3],['hills',3],['mountain',Infinity],['sea',Infinity],['lake',Infinity],['water',Infinity]]){
  assert.equal(N.travel({terrain}),hours,terrain);
  assert.equal(N.travel({terrain,biome:'Snowfields',tint:'#eee'}),hours,terrain);
 }
 assert.equal(N.travel({terrain:'grassland',river:true}),3.5);
 assert.equal(N.travel({terrain:'mountain',river:true}),Infinity);
});
test('Actual new server marches use the new costs and Logistics speed; existing saved orders do not shift',()=>{
 for(let v=20;v<=23;v++){
  const w=world(v),m=E.campaignMap(v),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
  const path=E.expeditionRoute(w,'sol','sol0','sol1');
  assert.ok(path.legs.length<=8&&path.legs.length>0);
  assert.deepEqual(path.legs.map(l=>l.hours),path.legs.map(l=>N.travel(by[l.hex])));
  assert.equal(path.hours,path.legs.reduce((s,l)=>s+l.hours,0));
  E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n:10},0);
  assert.equal(w.orders[0].end,path.hours*H);
  // Emulate an in-flight order persisted before the increase. The update
  // must not rebuild its route or ETA from the new terrain table.
  const before=JSON.parse(JSON.stringify(w)),o=before.orders[0];
  let elapsed=0;
  for(const leg of o.legs){const h=by[leg.hex];leg.hours=G.isRiver(h)||['hill','hills'].includes(h.terrain)?3:h.terrain==='forest'?2.5:2;elapsed+=leg.hours;leg.arrivalHours=elapsed;}
  o.end=elapsed*H;
  const loaded=JSON.parse(JSON.stringify(before));E.advance(loaded,1);
  assert.deepEqual(loaded.orders[0].legs,o.legs);
  assert.equal(loaded.orders[0].end,o.end);
  const fresh=world(v);fresh.realms.sol.research.logistics=1;
  const faster=E.expeditionRoute(fresh,'sol','sol0','sol1');
  assert.deepEqual(faster.hexes,path.hexes);
  assert.equal(faster.hours,faster.legs.reduce((s,l)=>s+l.hours,0));
  faster.legs.forEach(l=>assert.equal(l.hours,Math.round(N.travel(by[l.hex])*H/1.05)/H));
 }
 const legacy=world(17),m=E.campaignMap(17),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 const route=E.expeditionRoute(legacy,'sol','sol0','sol1'),cost=h=>G.isRiver(h)?G.riverCrossingHours:Math.max(.25,m.rules.travel+(h.road?m.rules.roadMod:0)+(m.rules[h.terrain+'Mod']||0)+(h.travelModifiers||[]).reduce((n,m)=>n+(Number(m.hours)||0),0));
 assert.ok(route.legs.length);assert.deepEqual(route.legs.map(l=>l.hours),route.legs.map(l=>Math.round(cost(by[l.hex])*H)/H));
});
test('Actual conquest of the Ancient City and a rival capital changes only the next hourly VP income',()=>{
 for(const objective of ['ancient','alder0']){
  const w=world(),all=sites(w),players=E.campaignMap(w.mapVersion).playerKeys;
  const dest=objective==='ancient'?all.find(s=>s.ancient):all.find(s=>s.id===objective);
  const old=w.site[dest.id].owner;
  if(objective==='ancient'){assert.equal(w.site[dest.id].troops,100);assert.equal(M.vpBreakdown(w,all,players,'sol').ancient,0);}
  // Stage a force on a reachable named location; the actual military command,
  // route, battle/capture and tick are run by the real engine.
  let origin;
  for(const s of all.filter(s=>s.type!=='land'&&s.type!=='barbarian'&&s.id!==dest.id&&!s.id.endsWith('0'))){
   const prev=w.site[s.id].owner;w.site[s.id].owner='sol';
   if(E.expeditionRoute(w,'sol',s.id,dest.id)){origin=s;break;}
   w.site[s.id].owner=prev;
  }
  assert.ok(origin,'reachable origin');w.site[origin.id].troops=1000;
  E.apply(w,'sol','ATTACK',{from:origin.id,to:dest.id,n:1000},0);
  const end=w.orders[0].end;E.advance(w,end);
  assert.equal(w.site[dest.id].owner,'sol');
  const rate=M.vpBreakdown(w,all,players,'sol');
  assert.equal(rate.total,objective==='ancient'?3:2);
  assert.equal(rate.ancient,objective==='ancient'?2:0);
  assert.equal(rate.capitals,objective==='ancient'?1:2);
  assert.equal(rate.circles,0);
  const prior=w.vp.sol,op=w.vp[old];E.advance(w,w.nextTick);
  assert.equal(w.vp.sol-prior,rate.total);
  if(old==='alder')assert.equal(w.vp.alder,op);
 }
});
test('Ordinary circles, captured capitals, Ancient City and victory threshold agree with the read-only simulation',()=>{
 const w=world(),all=sites(w),players=E.campaignMap(w.mapVersion).playerKeys;
 const ancient=all.find(s=>s.ancient),circle=all.find(s=>s.type==='barbarian'&&!s.ancient);
 w.site[ancient.id].owner=w.site[circle.id].owner=w.site.alder0.owner='sol';
 const root=M.vpBreakdown(w,all,players,'sol');
 assert.deepEqual(root,{capitals:2,circles:1,ancient:2,total:5});
 w.vp.sol=w.victoryTarget-5;
 const local={...structuredClone(w),research:{},council:{seats:{}},site:Object.fromEntries(all.map(s=>[s.id,{...w.site[s.id],def:w.site[s.id].troops}]))};
 const sim=globalThis.KingdomsSimulation.project(local,2*H,{start:0,realm:'sol',sites:Object.fromEntries(all.map(s=>[s.id,s])),players,attack:0,defense:0,barracks:5,circles:true});
 E.advance(w,2*H);
 assert.deepEqual(w.victory,{winners:['sol'],at:H,points:1500});
 assert.deepEqual(sim.state.victory,w.victory);assert.deepEqual(sim.state.vp,w.vp);
 assert.equal(w.vp.sol,1500);assert.equal(local.vp.sol,1495);
 const classic=world(17);E.advance(classic,H);assert.equal(classic.vp.sol,0);
 assert.equal(M.vpBreakdown(classic,sites(classic),E.campaignMap(17).playerKeys,'sol').total,0);
});
