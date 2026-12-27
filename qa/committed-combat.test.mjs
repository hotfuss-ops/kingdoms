import {balanceFood} from './fixture57.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import * as L from '../multiplayer/engine.mjs';
const G=globalThis.KingdomsV36,H=3600000;
const point=(o,t)=>{const elapsed=(t-o.start)/H;let i=o.legs.findIndex(l=>elapsed<l.arrivalHours);if(i<0)i=o.legs.length-1;const l=o.legs[i],f=Math.max(0,Math.min(1,(elapsed-l.arrivalHours+l.hours)/l.hours));return o.points[i].map((x,j)=>x+(o.points[i+1][j]-x)*f);};
function fixture(version){
 const w=E.createWorld(0,1234,{},version);w.raids={};const m=E.campaignMap(version),sites=m.sites.map(s=>({...s,...w.layout[s.id]})),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 const from=sites.find(s=>s.r==='sol'&&s.type==='watchtower');
 const options=sites.filter(s=>s.r!=='sol'&&s.type==='town').map(s=>({s,r:E.expeditionRoute(w,'sol',from.id,s.id)})).filter(x=>x.r&&x.r.hours>m.rules.buildMinutes/60+.5).sort((a,b)=>a.r.hours-b.r.hours);
 assert.ok(options.length,'reachable target '+version);const to=options[0].s;return {w,m,sites,by,from,to};
}
for(const v of [2,9,10,11]){
 test(v+' committed combat responds to construction, Warfare and Warmaster before arrival; no private fields',()=>{
  const {w,from,to}=fixture(v),at=H/2;
  w.site[from.id].troops=110;w.site[to.id].owner='alder';w.site[to.id].troops=100;w.site[to.id].b={barracks:0,academy:2,granary:2,tradepost:2,fortification:0};
  balanceFood(E,w,'sol');balanceFood(E,w,'alder');w.realms.alder.gold=10000;w.realms.alder.innovations=1000;w.realms.sol.innovations=1000;
  E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:110},0);const o=w.orders.find(o=>o.type==='march'),first=E.view(w,'sol',0).orders.find(x=>x.id===o.id).forecast;
  assert.equal(first.kind,'battle');assert.equal(first.defender,'alder');assert.ok(!('defenders' in first));assert.ok(!('fort' in first));assert.ok(!('b' in E.view(w,'sol',0).site[to.id]));assert.ok(!('troops' in E.view(w,'sol',0).site[to.id]));
  E.advance(w,at);E.apply(w,'alder','BUILD',{siteId:to.id,building:'fortification'},at);const build=w.orders.find(o=>o.type==='build');assert.ok(build.end<o.end);
  E.advance(w,build.end);assert.equal(w.site[to.id].b.fortification,1);const afterFort=E.view(w,'sol',build.end).orders.find(x=>x.id===o.id).forecast;
  assert.notDeepEqual([afterFort.as,afterFort.ds],[first.as,first.ds]);
  E.apply(w,'alder','RESEARCH',{key:'warfare'},build.end);const afterDefResearch=E.view(w,'sol',build.end).orders.find(x=>x.id===o.id).forecast;assert.throws(()=>E.apply(w,'alder','RESEARCH',{key:'defensiveTactics'},build.end),/Invalid innovation/);
  assert.notDeepEqual([afterDefResearch.as,afterDefResearch.ds],[afterFort.as,afterFort.ds]);
  E.apply(w,'sol','COUNCIL',{role:'marshal',id:'aldric'},build.end);
  E.apply(w,'sol','RESEARCH',{key:'warfare'},build.end);
  const updated=E.view(w,'sol',build.end).orders.find(x=>x.id===o.id).forecast;
  assert.deepEqual([updated.won,updated.as,updated.ds],(()=>{const m=G.deterministicBattle(110,100,3,2,1);return [m.won,m.as,m.ds]})());
  E.advance(w,o.end);const actual=w.realms.sol.reports.find(x=>x.battle?.site===to.id).battle;
  assert.deepEqual([actual.won,actual.as,actual.ds],[updated.won,updated.as,updated.ds]);
  assert.equal(w.site[to.id].owner,'sol');assert.equal(w.site[to.id].b.academy,0);assert.equal(w.site[to.id].b.granary,0);assert.equal(w.site[to.id].b.tradepost,0);assert.equal(w.site[to.id].b.fortification,1);
 });
 test(v+' Logistics shortens remaining time without changing position, destination or ID',()=>{
  const {w,from,to}=fixture(v);w.site[from.id].troops=1000;w.realms.sol.innovations=10000;
  E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:200},0);const o=w.orders.find(o=>o.type==='march'),id=o.id,path=o.hexes.slice(),oldEnd=o.end,at=H/2,before=point(o,at);
  E.advance(w,at);E.apply(w,'sol','RESEARCH',{key:'logistics'},at);
  assert.equal(o.id,id);assert.equal(o.to,to.id);assert.deepEqual(o.routeHexes,path);assert.ok(Math.abs(o.end-(at+(oldEnd-at)/1.05))<12);assert.ok(before.every((x,j)=>Math.abs(x-point(o,at)[j])<1e-8));assert.equal(E.logistics(w,'sol'),8);
  const later=at+H/4,priorEnd=o.end,priorPos=point(o,later);E.advance(w,later);E.apply(w,'sol','RESEARCH',{key:'logistics'},later);
  assert.ok(Math.abs(o.end-(later+(priorEnd-later)*1.05/1.10))<12);assert.ok(priorPos.every((x,j)=>Math.abs(x-point(o,later)[j])<1e-8));assert.equal(E.view(w,'sol',later).orders.find(x=>x.id===id).end,o.end);
  const restored=JSON.parse(JSON.stringify(w));E.advance(w,o.end);E.advance(restored,o.end);assert.deepEqual(w,restored);
 });
 test(v+' attack is not redirected when another player captures its destination',()=>{
  const {w,from,to,sites,by}=fixture(v);w.site[from.id].troops=220;w.site[to.id].troops=100;w.site[to.id].owner='alder';w.site[to.id].b.barracks=0;
  E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:200},0);const first=w.orders.find(o=>o.type==='march'),firstEnd=first.end,prior=E.view(w,'sol',0).orders.find(x=>x.id===first.id).forecast;
  const targetHex=by[to.hex],adj=by[targetHex.neighbors[0]],src=adj.site;
  // Simulate a pre-existing, earlier rival march on the identical destination.
  w.orders.push({id:'rival',owner:'frost',type:'march',from:src,to:to.id,n:180,start:0,end:H,hexes:[adj.id,targetHex.id],legs:[{hex:targetHex.id,hours:1,arrivalHours:1}],points:[[adj.x,adj.y],[targetHex.x,targetHex.y]]});
  E.advance(w,H);assert.equal(w.site[to.id].owner,'frost');assert.ok(w.orders.some(o=>o.id===first.id));assert.equal(first.end,firstEnd);
  const f=E.view(w,'sol',H).orders.find(x=>x.id===first.id).forecast;assert.equal(f.defender,'frost');assert.notDeepEqual(f,prior);
  E.advance(w,firstEnd);const battle=w.realms.sol.reports.find(x=>x.battle?.site===to.id).battle;assert.equal(battle.oldOwner,'frost');assert.deepEqual([battle.won,battle.as,battle.ds],[f.won,f.as,f.ds]);
 });
}
test('tower blocks exactly 1 incoming damage',()=>{
 assert.equal(G.deterministicBattle(110,100).as,42);assert.ok(G.deterministicBattle(110,100,1,1,0,true).as<42);
 const {w,sites,from}=fixture(2),to=sites.find(s=>s.type==='watchtower'&&s.id!==from.id&&E.expeditionRoute(w,'sol',from.id,s.id));assert.ok(to);w.site[to.id].owner='alder';w.site[to.id].troops=100;w.site[from.id].troops=110;
 E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:110},0);const o=w.orders.find(o=>o.type==='march'),f=E.view(w,'sol',0).orders.find(x=>x.id===o.id).forecast;assert.equal(f.tower,true);
 E.advance(w,o.end);const result=w.realms.sol.reports.find(x=>x.battle?.site===to.id).battle;assert.equal(result.as,G.deterministicBattle(110,100,1,1,0,true).as);
});
test('legacy march acceleration shares the position-preserving helper',()=>{
 const w=L.createWorld(0,7);w.raids={};w.realms.sol.innovations=10000;
 w.orders.push({id:'old-long',owner:'sol',type:'march',from:'sol0',to:'alder0',n:10,start:0,end:20*H,hexes:['a','b','c'],legs:[{hex:'b',hours:10,arrivalHours:10},{hex:'c',hours:10,arrivalHours:20}],points:[[0,0],[10,0],[20,0]]});
 // Apply the shared rescheduler to the legacy saved route without resetting its original distance.
 const o=w.orders[0],at=5*H,before=point(o,at);assert.ok(G.accelerateMarch(o,at,1,1.05));assert.deepEqual(point(o,at),before);assert.ok(Math.abs(o.end-(at+15*H/1.05))<2);assert.deepEqual(o.routeHexes,['a','b','c']);
});

for(const v of [16,17,18,19]) for(const mode of ['third-party','friendly','transfer','return','raid']) test(v+' committed '+mode+' survives capture with unchanged path and ETA',()=>{
 const {w,m,sites,by,from,to}=fixture(v), rival=m.playerKeys.find(k=>k!=='sol'&&k!=='alder');
 const other=m.playerKeys.find(k=>k!=='sol'&&k!==rival), old=mode==='transfer'||mode==='return'?'sol':other;
 w.site[from.id].troops=1000;w.site[to.id].owner=old;w.site[to.id].troops=1;w.site[to.id].b.barracks=0;
 E.apply(w,'sol',old==='sol'?'TRANSFER':'ATTACK',{from:from.id,to:to.id,n:500},0);
 const o=w.orders.at(-1);if(mode==='return')o.type='return';if(mode==='raid'){o.type='raid';o.victim=old;}
 const prior=structuredClone(o),captor=mode==='friendly'?'sol':rival;
 const targetHex=by[to.hex],adj=by[targetHex.neighbors[0]];
 w.orders.push({id:'earlier',owner:captor,type:'march',from:adj.site,to:to.id,n:100,start:0,end:H,hexes:[adj.id,targetHex.id],legs:[{hex:targetHex.id,hours:1,arrivalHours:1}],points:[[adj.x,adj.y],[targetHex.x,targetHex.y]]});
 E.advance(w,H);assert.equal(w.site[to.id].owner,captor);assert.deepEqual(w.orders.find(x=>x.id===o.id),prior);
 const f=E.view(w,'sol',H).orders.find(x=>x.id===o.id).forecast;
 if(captor==='sol')assert.equal(f.kind,'reinforce');else{assert.equal(f.kind,'battle');assert.equal(f.defender,captor);}
 E.advance(w,o.end);assert.ok(!w.orders.find(x=>x.id===o.id));
 if(captor==='sol')assert.ok(w.site[to.id].troops>=500);else{const b=w.realms.sol.reports.find(x=>x.battle?.site===to.id).battle;assert.equal(b.oldOwner,captor);}
});
