import assert from 'node:assert/strict';
import test from 'node:test';
import * as E from '../../multiplayer/engine-v36.mjs';
import * as L from '../../multiplayer/lobby.mjs';
import {readFileSync} from 'node:fs';
const m=E.campaignMap(32);
test('Seven seats, all kingdoms, preview rules only',()=>{
 assert.deepEqual(m.playerKeys,L.CAMPAIGN_MAPS[32]);
 const l=L.createLobby('test','a0','Player0','key0',0,null,32);
 m.playerKeys.forEach((k,i)=>{if(i)L.joinLobby(l,'a'+i,'Player'+i,'key'+i);L.claimKingdom(l,'key'+i,k)});
 assert(L.canStart(l));assert.throws(()=>L.joinLobby(l,'a7','Player7','key7'),/seats/);
 assert.throws(()=>E.createWorld(0,1234,{},32,1500,'classic'));
});
test('Ancient City and capital scoring, commands, reloads and all seven views',()=>{
 const w=E.createWorld(0,1234,{},32,1500,'next-1'),C=globalThis.KingdomsCircles;
 const city=m.sites.find(s=>s.ancient);
 assert.equal(city.hex,m.centerHex);assert.equal(w.site[city.id].troops,100);
 assert.equal(C.vpYield(w,city,new Set(m.playerKeys)),2);
 for(const k of m.playerKeys){
  assert.equal(E.view(w,k,0).mapVersion,32);
  assert.equal(C.vpYield(w,m.sites.find(s=>s.id===k+'0'),new Set(m.playerKeys)),1);
 }
 w.raids={};const route=E.expeditionRoute(w,'sol','sol0','sol1');assert(route&&route.legs.length<=8);
 E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n:10},0);
 const loaded=JSON.parse(JSON.stringify(w));
 assert.equal(loaded.orders[0].end,w.orders[0].end);E.advance(loaded,loaded.orders[0].end);
 assert.equal(loaded.orders.length,0);assert.equal(E.view(loaded,'sol',loaded.start).mapVersion,32);
});
test('Grid registration and native image dimensions',()=>{
 const source=readFileSync(new URL('../../assets/map-next-7.webp',import.meta.url));
 const ext=source.toString('ascii',12,16)==='VP8X';
 assert.equal(ext?source.readUIntLE(24,3)+1:source.readUInt16LE(26),4096);
 assert.equal(ext?source.readUIntLE(27,3)+1:source.readUInt16LE(28),3072);
 assert.equal(m.hexes.length,1924);
 const city=readFileSync(new URL('../../assets/ancient-city-7.webp',import.meta.url));
 assert.equal(city.toString('ascii',12,16),'VP8X');
 assert.equal(city.readUIntLE(24,3)+1,400);assert.equal(city.readUIntLE(27,3)+1,400);
 assert(city[20]&16,'City retains transparent background');
 for(const h of m.hexes){
  assert(Math.abs(h.x*4096/2400-2021.75-52.5*h.q)<1e-6);
  assert(Math.abs(h.y*3072/1800-1505.6891108675445-35*Math.sqrt(3)*(h.r+h.q/2))<1e-6);
 }
});
