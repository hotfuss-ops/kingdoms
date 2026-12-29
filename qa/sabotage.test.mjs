import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import * as L from '../multiplayer/engine.mjs';
import {HEXES as legacyHexes,SITES as legacySites} from '../multiplayer/world-v30.mjs';
import {ProjectionCache,mergeProjection} from '../multiplayer/sync.mjs';
const G=globalThis.KingdomsV36,H=E.H;
function fixture(engine,v,type='march',n=101,hours=4){
 const w=engine===E?E.createWorld(0,1234,{},v):L.createWorld(0,1234);w.raids={};
 const map=engine===E?E.campaignMap(v):{hexes:legacyHexes,sites:legacySites};
 const by=Object.fromEntries(map.hexes.map(h=>[h.id,h]));
 const named=map.sites.map(s=>({...s,...w.layout?.[s.id]})).find(s=>s.type!=='land'&&w.site[s.id].owner==='alder'&&by[s.hex].neighbors.length),next=by[named.hex],h=by[next.neighbors[0]];
 const o={id:'sabotage-fixture',type,owner:'sol',from:h.site,to:next.site,n,start:0,end:hours*H,hexes:[h.id,next.id],points:[[h.x,h.y],[next.x,next.y]],legs:[{hex:next.id,hours,arrivalHours:hours}]};
 w.orders.push(o);engine.advance(w,H);return {w,o,h,next};
}
for(const [engine,v] of [[L,1],[E,16],[E,17],[E,18],[E,19]])test('Sabotage: exact timing, charge, both private views, once per trip, map '+v,()=>{
 const {w,o,h,next}=fixture(engine,v),a=w.realms.alder,t=H,priorGold=a.gold;
 assert.ok(engine.view(w,'alder',t).orders.some(x=>x.id===o.id&&x.sabotageAvailable));
 const f=w.realms.frost.gold;
 assert.throws(()=>engine.apply(w,'frost','SABOTAGE',{orderId:o.id,expectedCost:151.5},t),/detectable/);
 assert.equal(w.realms.frost.gold,f);
 assert.throws(()=>engine.apply(w,'sol','SABOTAGE',{orderId:o.id,expectedCost:151.5},t),/detectable/);
 assert.throws(()=>engine.apply(w,'alder','SABOTAGE',{orderId:o.id,expectedCost:1},t),/cost changed/);
 a.gold=0;assert.throws(()=>engine.apply(w,'alder','SABOTAGE',{orderId:o.id,expectedCost:151.5},t),/Not enough gold/);a.gold=priorGold;
 let serial=0;const cache=new ProjectionCache(()=>String(++serial)),pre=cache.response(w,'alder',t,null,engine.view),ownerPre=cache.response(w,'sol',t,null,engine.view);
 const projected=pre.state.orders.find(x=>x.sabotageAvailable);assert.equal(cache.resolveOrder('alder',projected.id),o.id);assert.equal(cache.resolveOrder('sol',projected.id),null);
 engine.apply(w,'alder','SABOTAGE',{orderId:cache.resolveOrder('alder',projected.id),expectedCost:151.5},t);
 assert.equal(a.gold,priorGold-151.5);assert.equal(o.n,101);assert.equal(o.start,t);assert.equal(o.end,t+3.75*H);
 assert.deepEqual(o.points[0],[h.x+(next.x-h.x)*.25,h.y+(next.y-h.y)*.25]);
 assert.equal(o.legs[0].hours,3.75);assert.equal(o.sabotage.newEnd,o.end);
 for(const [realm,old] of [['alder',pre],['sol',ownerPre]]){
  const res=cache.response(w,realm,t,old.token,engine.view),state=res.sync==='delta'?mergeProjection(old.state,res.patch):res.state;
  const march=state.orders.find(x=>x.sabotage);assert.deepEqual(march.sabotage,o.sabotage);assert.equal(march.end,o.end);assert.equal(march.n,101);assert.match(state.reports.find(x=>x.category==='sabotage').msg,/101 × 1.5 = 151.5 gold/);
 }
 assert.throws(()=>engine.apply(w,'alder','SABOTAGE',{orderId:o.id,expectedCost:151.5},t),/already/);
 w.intel.frost??={};w.intel.frost[o.id]=t;w.revision++;
 assert.equal(engine.view(w,'frost',t).orders.find(x=>x.id===o.id).sabotage,undefined);
 assert.throws(()=>engine.apply(w,'frost','SABOTAGE',{orderId:o.id,expectedCost:151.5},t),/already/);
 assert.equal(a.gold,priorGold-151.5);assert.equal(w.realms.frost.gold,f);
 const restored=JSON.parse(JSON.stringify(w));
 assert.throws(()=>engine.apply(restored,'alder','SABOTAGE',{orderId:o.id,expectedCost:151.5},t),/already/);
 restored.realms.sol.innovations=1000;engine.apply(restored,'sol','RESEARCH',{key:'logistics'},t);
 const fast=restored.orders.find(x=>x.id===o.id);assert.equal(fast.end,t+Math.round(3.75*H/1.05));assert.deepEqual(fast.sabotage,o.sabotage);
 // A genuinely new destination-to-destination order has its own one-use allowance.
 const fresh={...structuredClone(o),id:'next-journey',start:t,end:t+H,legs:[{hex:next.id,hours:1,arrivalHours:1}]};delete fresh.sabotage;
 restored.orders=[fresh];restored.intel.alder[fresh.id]=t;assert.equal(engine.view(restored,'alder',t).orders.find(x=>x.id===fresh.id).sabotageAvailable,true);
});
test('Master of Shadows exact fractional cost, 24-hour lock, no retired titles',()=>{
 const {w,o}=fixture(E,16),a=w.realms.alder,prior=a.gold;
 E.apply(w,'alder','COUNCIL',{role:'shadows',id:'aldric'},H);
 assert.equal(G.sabotageCost(101,a.council),75.75);assert.equal(a.council.locks.shadows,25*H);
 assert.throws(()=>E.apply(w,'alder','COUNCIL',{role:'shadows',id:''},H),/locked/);
 assert.throws(()=>E.apply(w,'alder','COUNCIL',{role:'amb1',id:'elara'},H),/Invalid/);
 E.apply(w,'alder','SABOTAGE',{orderId:o.id,expectedCost:75.75},H);
 assert.equal(a.gold,prior-75.75);assert.equal(o.sabotage.discount,.5);assert.match(G.sabotageCalculation(o.sabotage),/101 × 1.5 × 0.5 \(Master of Shadows\) = 75.75 gold/);
 assert.equal(G.councilRoles.length,7);
});
test('Visible monster raid supports sabotage by strength; neutral fog still blocks unseen raids',()=>{
 const {w,o,h,next}=fixture(E,16),a=w.realms.alder,t=H; o.type='raid';o.owner=E.campaignMap(16).sites.find(x=>!w.realms[x.r]).r;o.victim='alder';o.n=30;
 o.monsters=[{kind:'skeleton',power:2}];w.intel.alder[o.id]=t;
 E.apply(w,'alder','SABOTAGE',{orderId:o.id,expectedCost:45},t);assert.equal(o.sabotage.n,30);
 const hidden={...structuredClone(o),id:'hidden',type:'raid',start:t,end:t+4*H};delete hidden.sabotage;
 const map=E.campaignMap(16),by=Object.fromEntries(map.hexes.map(x=>[x.id,x])),reach=G.intelligenceReach(by,w.site,'alder',6,()=>1,Object.fromEntries(map.sites.map(s=>[s.id,{...s,...w.layout?.[s.id]}])));
 const far=map.hexes.find(x=>!reach.has(x.id)&&x.neighbors.some(y=>!reach.has(y))),adj=by[far.neighbors.find(x=>!reach.has(x))];hidden.hexes=[far.id,adj.id];hidden.points=[[far.x,far.y],[adj.x,adj.y]];hidden.legs=[{hex:adj.id,hours:4,arrivalHours:4}];w.orders.push(hidden);w.intel.alder.hidden=t;
 assert.throws(()=>E.apply(w,'alder','SABOTAGE',{orderId:'hidden',expectedCost:45},t),/detectable/);
});
test('Reschedule from middle of second leg without changing distance already covered',()=>{
 const o={type:'enemy',n:20,start:0,end:7*H,hexes:['a','b','c','d'],points:[[0,0],[1,0],[2,0],[3,0]],legs:[{hex:'b',hours:2,arrivalHours:2},{hex:'c',hours:3,arrivalHours:5},{hex:'d',hours:2,arrivalHours:7}]};
 const a={gold:30,council:{seats:{}}};G.sabotageMarch(o,3*H,'sol',a,30);
 assert.equal(a.gold,0);assert.deepEqual(o.routeHexes,['a','b','c','d']);assert.deepEqual(o.hexes,['b','c','d']);assert.equal(o.points[0][0],1+1/3);assert.equal(o.end,8*H);assert.equal(o.legs[0].hours,2.5);
});

for(const [engine,v] of [[L,1],[E,16],[E,17],[E,18],[E,19]])for(const type of ['transfer','return'])test('Sabotage: detected committed '+type+' against current owner, map '+v,()=>{
 const {w,o,h,next}=fixture(engine,v,type,220,5),t=H,a=w.realms.alder;
 a.gold=1000;
 const pre=engine.view(w,'alder',t).orders.find(x=>x.id===o.id);
 assert.ok(pre,'Detected hostile transfer/return must be visible');
 assert.equal(pre.sabotageAvailable,true,'Visible committed army must be eligible regardless of original order type');
 assert.equal(G.sabotageCost(pre.n,a.council),330);
 assert.throws(()=>engine.apply(w,'sol','SABOTAGE',{orderId:o.id,expectedCost:330},t),/detectable/);
 const thirdGold=w.realms.frost.gold;
 assert.throws(()=>engine.apply(w,'frost','SABOTAGE',{orderId:o.id,expectedCost:330},t),/detectable/);
 assert.equal(w.realms.frost.gold,thirdGold);
 const origin=o.from,destination=o.to,identity=o.id;
 engine.apply(w,'alder','SABOTAGE',{orderId:o.id,expectedCost:330},t);
 assert.equal(a.gold,670);assert.equal(o.end,t+5*H);assert.equal(o.n,220);
 assert.equal(o.type,type);assert.equal(o.from,origin);assert.equal(o.to,destination);assert.equal(o.id,identity);
 assert.deepEqual(o.routeHexes,[h.id,next.id]);
 assert.deepEqual(o.points[0],[h.x+(next.x-h.x)*.2,h.y+(next.y-h.y)*.2]);
 assert.equal(engine.view(w,'sol',t).orders.find(x=>x.id===o.id).sabotage.cost,330);
 assert.equal(engine.view(w,'alder',t).orders.find(x=>x.id===o.id).sabotageAvailable,false);
 assert.throws(()=>engine.apply(w,'alder','SABOTAGE',{orderId:o.id,expectedCost:330},t),/already/);
 assert.equal(a.gold,670);
});

// A Durable Object can be evicted between the view and the confirmed click.
// No intervening view request is necessary to authorize a still-visible order.
for(const [engine,v] of [[L,1],[E,16],[E,17],[E,18],[E,19]])test('Sabotage survives a cold projection cache, map '+v,()=>{
 const {w,o}=fixture(engine,v,'transfer',220,5),t=H;
 w.realms.alder.gold=1000;
 const persisted=new Map(),storage={load:k=>JSON.parse(persisted.get(k)||'[]'),save:(k,ids)=>persisted.set(k,JSON.stringify(ids))};
 let serial=0;const makeId=()=> 'opaque-'+ ++serial;
 const first=new ProjectionCache(makeId,storage),pre=first.response(w,'alder',t,null,engine.view);
 const target=pre.state.orders.find(x=>x.sabotageAvailable);
 assert.ok(target);assert.notEqual(target.id,o.id);
 const cold=new ProjectionCache(makeId,storage);
 assert.equal(cold.resolveOrder('frost',target.id),null);
 assert.equal(cold.resolveOrder('alder',o.id),null);
 const resolved=cold.resolveOrder('alder',target.id);
 engine.apply(w,'alder','SABOTAGE',{orderId:resolved,expectedCost:330},t);
 assert.equal(w.realms.alder.gold,670);
 const post=cold.response(w,'alder',t,pre.token,engine.view);
 assert.equal(post.sync,'full');
 const after=post.state.orders.find(x=>x.id===target.id);
 assert.ok(after?.sabotaged);assert.equal(after.sabotageAvailable,false);
 assert.throws(()=>engine.apply(w,'alder','SABOTAGE',{orderId:cold.resolveOrder('alder',target.id),expectedCost:330},t),/already/);
 assert.equal(w.realms.alder.gold,670);
 // An old report link is not permission if current intelligence no longer authorizes it.
 w.orders=w.orders.filter(x=>x.id!==o.id);delete w.intel.alder[o.id];
 assert.throws(()=>engine.apply(w,'alder','SABOTAGE',{orderId:resolved,expectedCost:330},t),/detectable/);
});
