import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import * as L from '../multiplayer/engine.mjs';
import {RULES as legacyRules,HEXES as legacyHexes,SITES as legacySites} from '../multiplayer/world-v30.mjs';
import '../map-six.js';
import '../map-expanded.js';
import '../map-atlas.js';
const G=globalThis.KingdomsV36,H=E.H,expected=h=>G.isRiver(h)?3:h.terrain==='forest'?2.5:h.terrain==='mountain'?3:2;
function checks(r,by,speed=1){
 assert.ok(r);assert.equal(r.legs.length,r.hexes.length-1);
 let elapsed=0;
 for(let i=0;i<r.legs.length;i++){
  const l=r.legs[i],h=by[l.hex],hours=Math.round(expected(h)*H/speed)/H;
  assert.equal(l.hex,r.hexes[i+1]);assert.equal(l.hours,hours);elapsed+=hours;
  assert.ok(Math.abs(l.arrivalHours-elapsed)<1e-10);
 }
 assert.ok(Math.abs(r.hours-elapsed)<1e-10);
}
test('terrain defaults migrate old saved rules once and reach all historic and current maps',()=>{
 const r=G.populationRules({travel:2,forestMod:0,mountainMod:0,marshMod:0,gameplayRulesVersion:57});
 assert.deepEqual([r.travel,r.forestMod,r.mountainMod,r.marshMod,r.terrainTravelVersion],[2,.5,1,0,1]);
 assert.equal(G.populationRules({...r,forestMod:.75}).forestMod,.75);
 for(const m of [{rules:legacyRules},G,globalThis.KingdomsSix,...Object.values(globalThis.KingdomsExpanded),...Object.values(globalThis.KingdomsAtlas),...Object.values(globalThis.KingdomsRealmAtlas)]){
  assert.deepEqual([m.rules.travel,m.rules.forestMod,m.rules.mountainMod,m.rules.terrainTravelVersion],[2,.5,1,1]);
 }
});
function pairFor(sites,by,terrain,max,realms=['sol']){
 for(const from of sites.filter(s=>realms.includes(s.r)&&s.type!=='land'))for(const to of sites.filter(s=>s.id!==from.id&&s.type!=='land')){
  const path=G.symmetricPath(by,from.hex,to.hex,max);if(path&&path.slice(1).some(id=>G.movementTerrain(by[id])===terrain))return {from,to,path};
 }
 throw Error('No reachable '+terrain+' route');
}
for(const v of [2,9,10,11,12,13,14,15,16,17,18,19])test('Map '+v+' terrain crossing costs, speed, projected and dispatched routes',()=>{
 const w=E.createWorld(0,1234,{},v);w.raids={};const m=E.campaignMap(v),sites=m.sites.map(s=>({...s,...w.layout[s.id]})),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 for(const terrain of ['forest','mountain','river']){
  const {from,to}=pairFor(sites,by,terrain,8,Object.keys(w.realms)),k=from.r;
  const base=E.expeditionRoute(w,k,from.id,to.id);checks(base,by);assert.ok(base.legs.some(l=>l.hours===(terrain==='river'?3:terrain==='forest'?2.5:3)));assert.ok(base.legs.length<=8);
  w.realms[k].research.logistics=2;const fast=E.expeditionRoute(w,k,from.id,to.id);checks(fast,by,1.1);assert.deepEqual(fast.hexes,base.hexes);w.realms[k].research.logistics=0;
  // Ensure the command is hostile and has enough troops; this is a disposable in-memory fixture.
  const priorOwner=w.site[to.id].owner;w.site[to.id].owner=Object.keys(w.realms).find(realm=>realm!==k);w.site[from.id].troops=100;E.apply(w,k,'ATTACK',{from:from.id,to:to.id,n:5},0);
  const o=w.orders.at(-1);assert.deepEqual(o.legs,base.legs);assert.equal(o.end,Math.round(base.hours*H));assert.equal(E.view(w,k,0).orders.find(x=>x.id===o.id).end,o.end);
  w.orders=[];w.site[to.id].owner=priorOwner;
 }
});
test('legacy multiplayer also uses forest, mountain and river times',()=>{
 const w=L.createWorld(0,1234),by=Object.fromEntries(legacyHexes.map(h=>[h.id,h]));
 for(const terrain of ['forest','mountain','river']){const {from,to}=pairFor(legacySites,by,terrain,Infinity),r=L.route(w,'sol',from.id,to.id);checks(r,by);assert.ok(r.legs.some(l=>l.hours===(terrain==='river'?3:terrain==='forest'?2.5:3)));}
});
test('already dispatched pre-V64 river legs stay unchanged when restored; Logistics still updates only remaining time',()=>{
 const w=E.createWorld(0,1234,{},13);w.raids={};const m=E.campaignMap(13),sites=m.sites.map(s=>({...s,...w.layout[s.id]})),by=Object.fromEntries(m.hexes.map(h=>[h.id,h])),{from,to}=pairFor(sites,by,'river',8);
 w.site[to.id].owner='alder';w.site[from.id].troops=100;E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:5},0);
 const o=w.orders.at(-1);assert.ok(o.legs.some(l=>G.isRiver(by[l.hex])&&l.hours===3));o.legs.forEach((l,i)=>{l.hours=2;l.arrivalHours=2*(i+1)});o.end=o.legs.length*2*H;
 const restored=JSON.parse(JSON.stringify(w)),oldEnd=o.end,at=H/2;
 E.advance(restored,at);const clone=restored.orders.find(x=>x.id===o.id);assert.equal(clone.end,oldEnd);assert.deepEqual(clone.legs,o.legs);
 restored.realms.sol.innovations=1000;E.apply(restored,'sol','RESEARCH',{key:'logistics'},at);assert.ok(Math.abs(clone.end-(at+(oldEnd-at)/1.05))<12);
});

test('Painted river registration and larger-map river counts are consistent',()=>{
 for(const [v,count] of [[2,58],[9,48],[10,58],[11,79],[12,58],[13,48],[14,58],[15,79],[16,58],[17,48],[18,58],[19,79]]){
  const map=E.campaignMap(v),rivers=map.hexes.filter(G.isRiver);assert.equal(rivers.length,count);assert.ok(rivers.every(h=>G.movementTerrain(h)==='river'));
  if([2,12,16].includes(v)){assert.equal(rivers.filter(h=>['forest','mountain'].includes(h.terrain)).length,5);assert.deepEqual(rivers.map(h=>h.id).sort(),legacyHexes.filter(G.isRiver).map(h=>h.id).sort());}
 }
 assert.equal(legacyHexes.filter(G.isRiver).length,58);
});
