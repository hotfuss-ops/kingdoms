import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
const G=globalThis.KingdomsV36,N=globalThis.KingdomsNext;
function world(next=true){
 const w=E.createWorld(1234,1234,{},next?21:17,1500,next?'next-1':'classic');w.raids={};E.advance(w,1234);return w;
}
test('interleaved classic and next reload, research, undo, no duplicate soldiers',()=>{
 for(const next of [true,false,true]){
  const w=JSON.parse(JSON.stringify(world(next)));G.migrateWorldInnovations(w);
  assert.equal(w.realms.sol.research.warfare,next?0:1);
  assert.equal(E.view(w,'sol',1234).ruleset,next?'next-1':undefined);
  E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n:10},1234);
  const p={orderId:w.orders[0].id};
  assert.throws(()=>E.apply(w,'mire','CANCEL_MARCH',p,1234));
  const late=structuredClone(w);E.advance(late,61234);
  assert.throws(()=>E.apply(late,'sol','CANCEL_MARCH',p,61234));
  if(next){
   E.advance(w,61233);E.apply(w,'sol','CANCEL_MARCH',p,61233);
   assert.throws(()=>E.apply(w,'sol','CANCEL_MARCH',p,61233));assert.equal(w.site.sol0.troops,250);
   E.apply(w,'sol','RESEARCH',{key:'warfare'},61233);assert.equal(w.realms.sol.research.warfare,1);
  }else assert.throws(()=>E.apply(w,'sol','CANCEL_MARCH',p,1234));
 }
});
test('four-hour samples survive catch-up and expire at 72 hours',()=>{
 const w=world();E.advance(w,1234+80*E.H);
 assert.equal(w.militaryHistory.length,19);
 assert.equal(w.militaryHistory[0].at,1234+8*E.H);
 assert.equal(w.militaryHistory.at(-1).at,1234+80*E.H);
});
test('sabotage scales only remaining time, never resets undo',()=>{
 const w=world();E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n:20},1234);
 const o=w.orders[0],end=o.end,t=1234+E.H;
 G.sabotageMarch(o,t,'mire',w.realms.mire,30);assert.equal(o.end,t+(end-t)*1.25);
 assert.throws(()=>N.undo(w,o,'sol',t));
});
test('battle captures both modifier sets at resolution',()=>{
 const w=world();w.site.sol1.owner='mire';w.site.sol1.troops=38;w.site.sol1.b.fortification=2;
 w.realms.sol.council.seats.marshal='aldric';
 E.apply(w,'sol','ATTACK',{from:'sol0',to:'sol1',n:101},1234);
 E.advance(w,w.orders[0].end);
 const b=w.realms.sol.reports.find(r=>r.battle).battle;
 assert.equal(b.review.armor,2);assert.equal(b.review.armySizeA,Math.min(5,b.a/b.d-1));assert.equal(b.review.att.warfare,0);
 assert.equal(b.review.att.warmaster,1);
 assert.deepEqual(b.review,w.realms.mire.reports.find(r=>r.battle).battle.review);
});
test('fixed starting economy, one extra central objective and VP ownership across all seats',()=>{
 for(let v=20;v<=23;v++){
  const m=E.campaignMap(v),w=E.createWorld(0,1234,{},v,1500,'next-1'),sites=m.sites.map(s=>({...s,...w.layout[s.id]}));
  const city=sites.find(s=>s.ancient);
  assert.equal(city.hex,m.centerHex);assert.equal(city.type,'barbarian');
  assert.equal(sites.filter(s=>s.type==='barbarian').length,Object.keys(m.regions).length-m.playerKeys.length+1);
  assert.equal(w.site[city.id].troops,100);
  for(const k of m.playerKeys){
   const named=sites.filter(s=>s.r===k&&s.type!=='land');
   assert.equal(named.length,10);
   for(const t of ['mine','forest','harbor','farm'])assert.equal(named.filter(s=>s.type===t).length,1);
   assert(m.hexes.find(h=>h.id===named.find(s=>s.type==='harbor').hex).neighbors.length<6);
  }
  E.advance(w,E.H);for(const k of m.playerKeys)assert.equal(w.vp[k],1);
  w.site[city.id].owner='sol';w.site.alder0.owner='sol';
  E.advance(w,2*E.H);assert.equal(w.vp.sol,5);assert.equal(w.vp.alder,1);
  w.site[city.id].owner='frost';E.advance(w,3*E.H);assert.equal(w.vp.sol,7);assert.equal(w.vp.frost,5);
 }
 const old=world(false);E.advance(old,E.H);assert.equal(old.vp.sol,0);
});
