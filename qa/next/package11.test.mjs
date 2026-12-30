import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as E from '../../multiplayer/engine-v36.mjs';
import {validMapVersion,CAMPAIGN_MAPS} from '../../multiplayer/lobby.mjs';
import '../../map-editor-core.js';
const G=globalThis.KingdomsV36,N=globalThis.KingdomsNext,C=globalThis.KingdomsMapEditorCore;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const hashes=['6d6aaffc85455589b5201c2b120c123bad91cb195b83d81520d2e6f57b1af88c','3745846913949fc483dac27263a10e41bfea7555af294e246672f4ba82c38b8e','1b05901a8cdabe66d66c29dac967e833c2d3281b6ac6c861d24bb3f276157e61','189356fdcda7b458525ca7bb38579168266e7965b10f7e3301454e831cc63ba2'];
const terrain=h=>{const {nextMapVersion,biome,tint,...rest}=h;return rest};
test('V92 frozen layouts remain byte-for-byte identical; new V93 map registry changes only cosmetic metadata',()=>{
 for(let v=28;v<=31;v++){
  const m=E.campaignMap(v),old=E.campaignMap(v-4),wo=E.createWorld(0,1234,{},v-4,1500,'next-1'),w=E.createWorld(0,1234,{},v,1500,'next-1');
  assert.equal(hash([old.hexes,old.sites,old.plans,wo.layout]),hashes[v-28]);
  assert(validMapVersion(v));assert.deepEqual(CAMPAIGN_MAPS[v],CAMPAIGN_MAPS[v-4]);
  assert.deepEqual(m.hexes.map(terrain),old.hexes.map(terrain));
  assert.deepEqual(m.sites,old.sites);assert.deepEqual(m.plans,old.plans);
  assert.deepEqual(w.layout,wo.layout);assert.deepEqual(w.site,wo.site);
  assert.deepEqual(m.rules,old.rules);assert.deepEqual(m.colors,old.colors);
  for(let i=0;i<old.hexes.length;i++)assert.equal(N.travel(m.hexes[i]),N.travel(old.hexes[i]));
  assert.equal(E.view(w,'sol',0).mapVersion,v);assert.deepEqual(C.validate(C.fromAtlas(m,v)).issues,[]);
  assert.equal(m.art,`assets/map-next-v93-${m.playerKeys.length}.webp`);assert.equal(m.ancientCityArt,'assets/ancient-city-v93.webp');
 }
});
test('Enlarged contiguous home artwork and neutral patches cover the whole atlas; do not overwrite a home region',()=>{
 for(let v=28;v<=31;v++){
  const m=E.campaignMap(v),p=m.playerKeys,by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
  const counts=Object.fromEntries([...new Set(m.hexes.map(h=>h.biome))].map(k=>[k,m.hexes.filter(h=>h.biome===k).length]));
  for(const k of p)assert(m.hexes.filter(h=>h.region===k).every(h=>h.biome===m.regions[k].theme));
  for(const k of ['Snowfields','Golden fields','Dunes and oases','Jungle','Open meadows','Cornfields'])assert(counts[k]>0);
  assert(counts.Snowfields>=(v===28?175:200));assert(counts['Golden fields']>=(v===28?160:200));
  assert(counts['Dunes and oases']>=(v===28?150:200));
  if(v!==28){assert(counts['Enchanted woodland']>=200);assert(counts.Jungle>=160);assert(counts['Open meadows']>=130)}
  // Each home and its expansion is connected to its original home.
  for(const k of p){
   const biome=m.regions[k].theme,h=m.hexes.find(h=>h.region===k),seen=new Set([h.id]);
   for(const id of seen)for(const n of by[id].neighbors)if(by[n].biome===biome)seen.add(n);
   assert(m.hexes.filter(h=>h.region===k).every(h=>seen.has(h.id)));
  }
 }
});
function dimensions(path){
 const b=readFileSync(new URL('../../'+path,import.meta.url));
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
 // VP8X extended WebP (transparent city) or lossy VP8 (opaque atlases).
 const magic=b.toString('ascii',12,16);
 if(magic==='VP8X')return [1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)];
 assert.equal(magic,'VP8 ');assert.deepEqual([...b.subarray(23,26)],[0x9d,1,0x2a]);
 return [b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff];
}
test('Real illustrated backgrounds and Ancient City are versioned, native-resolution WebP assets',()=>{
 for(let v=28;v<=31;v++){
  const m=E.campaignMap(v),[w,h]=dimensions(m.art);
  assert.equal(w/h,4/3);assert(2*m.geometry.hexRadius*w/2400>=70);
 }
 assert.deepEqual(dimensions('assets/ancient-city-v93.webp'),[400,400]);
});
