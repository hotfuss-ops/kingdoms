import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as E from '../../multiplayer/engine-v36.mjs';
import {CAMPAIGN_MAPS,validMapVersion} from '../../multiplayer/lobby.mjs';
import '../../map-editor-core.js';
const G=globalThis.KingdomsV36,N=globalThis.KingdomsNext,C=globalThis.KingdomsMapEditorCore;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
test('Previously published preview maps and seeded layouts remain byte-identical to V91',()=>{
 const expected=['4f505259878c53e1c9603d6ad1813d78f1ea5f63a7f110889f7b87482bbb0c3c','f609ac9eecfb5985c31a7e75d11970cfb722fc5805b99e58d06368df12074528','d2aafc0dd63a17f3bae2fb252892cca132545f31d4554e3ab9a42c01be8dc70d','b6bae8c9806bf32fc2a297fb96f5aeaf1624d9ff9e0e6c98eae6d1ce503ce685'];
 for(let v=20;v<=23;v++){
  const m=E.campaignMap(v),w=E.createWorld(0,1234,{},v,1500,'next-1');
  assert.equal(hash([m.hexes,m.sites,m.plans,w.layout]),expected[v-20]);
 }
});
test('New versioned layouts preserve underlying geography and support real commands and reloads',()=>{
 for(let v=24;v<=27;v++){
  assert.ok(validMapVersion(v));const m=E.campaignMap(v),old=E.campaignMap(v-4),w=E.createWorld(0,1234,{},v,1500,'next-1');
  assert.deepEqual(m.playerKeys,[...CAMPAIGN_MAPS[v]].sort((a,b)=>m.playerKeys.indexOf(a)-m.playerKeys.indexOf(b)));
  assert.deepEqual(m.hexes.map(h=>[h.id,h.terrain,h.region,h.biome,h.tint,h.neighbors]),old.hexes.map(h=>[h.id,h.terrain,h.region,h.biome,h.tint,h.neighbors]));
  assert.equal(m.hexes.filter(h=>h.terrain==='mountain').length>0,true);
  const city=m.sites.find(s=>s.ancient);assert.equal(city.hex,m.centerHex);assert.equal(w.site[city.id].troops,100);
  assert.throws(()=>E.createWorld(0,1234,{},v,1500,'classic'));
  w.raids={};const route=E.expeditionRoute(w,'sol','sol0','sol1');assert.ok(route&&route.legs.length<=8);
  E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n:10},0);const loaded=JSON.parse(JSON.stringify(w));
  assert.equal(loaded.orders[0].end,w.orders[0].end);assert.equal(E.view(loaded,'sol',0).mapVersion,v);
  E.advance(loaded,loaded.orders[0].end);assert.equal(loaded.orders.length,0);
 }
});
test('Movement cannot originate in, traverse or end on mountain or water; hills are three hours',()=>{
 const by={a:{terrain:'grassland',neighbors:['b','d'],nextGrid:true},b:{terrain:'mountain',neighbors:['a','c'],nextGrid:true},c:{terrain:'grassland',neighbors:['b','d'],nextGrid:true},d:{terrain:'hill',neighbors:['a','c'],nextGrid:true}};
 assert.equal(N.fastest(by,'a','b',8),null);assert.equal(N.fastest(by,'b','a',8),null);
 assert.deepEqual(N.fastest(by,'a','c',8),['a','d','c']);assert.equal(G.paths(by,'b').dist.size,0);
 by.d.terrain='water';assert.equal(N.fastest(by,'a','c',8),null);assert.equal(G.paths(by,'a').dist.has('c'),false);
 assert.equal(N.travel({terrain:'hill'}),3);assert.equal(C.hours({terrain:'hills'}),3);
});
test('Current editor copies use the same validated terrain profile and never reroll a valid balanced plan',()=>{
 const m=C.fromAtlas(E.campaignMap(25),25),sig=JSON.stringify(m.tiles),d=C.validate(m);
 assert.equal(m.sourceVersion,25);assert.deepEqual(d.issues,[]);
 assert.equal(new Set(d.radial.map(r=>r.hours)).size,1);const result=C.balance(m);
 assert.deepEqual(result,{moved:[],warnings:[]});assert.equal(JSON.stringify(m.tiles),sig);
 assert.equal(C.hours({terrain:'forest'}),3);assert.equal(C.hours({terrain:'river'}),3.5);assert.equal(C.hours({terrain:'plains'}),2.5);
 assert.equal(C.hours({terrain:'mountain'},'legacy'),3);
});
