import assert from 'node:assert/strict';
import test from 'node:test';
import * as E from '../multiplayer/engine-v36.mjs';
import * as L from '../multiplayer/lobby.mjs';
const G=globalThis.KingdomsV36;
const cases=[[12,2,3,9,912,14,23,23],[13,9,5,15,1520,19,22,22],[14,10,6,16,1688,20,20,20],[15,11,8,20,2160,23,17,18]];
for(const [v,old,n,neutral,total,radial,minGap,maxGap] of cases)test(`${n} symmetric map: stable geometry, balanced capitals, anchors, routes, seeding and lobby`,()=>{
 const m=E.campaignMap(v),base=E.campaignMap(old),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 assert.equal(m.hexes.length,total);assert.equal(m.sites.length,total);assert.equal(new Set(m.sites.map(s=>s.id)).size,total);assert.equal(m.art,base.art??'assets/map.jpg');
 const terrain=h=>[h.id,h.q,h.r,h.x,h.y,h.terrain,h.neighbors,h.road,h.travelModifiers];assert.deepEqual(m.hexes.map(terrain),base.hexes.map(terrain));
 assert.equal(m.playerKeys.length,n);assert.equal(Object.keys(m.regions).length,n+neutral);assert.deepEqual(m.playerKeys,L.CAMPAIGN_MAPS[v]);
 for(const [k,r] of Object.entries(m.regions)){
  const hex=m.hexes.filter(h=>h.region===k);assert.ok(hex.length);assert.equal(G.paths(by,hex[0].id,Infinity,id=>by[id].region===k).dist.size,hex.length,k+' region split');
  if(m.playerKeys.includes(k))assert.equal(hex.length,100);else assert.ok(hex.length>=55&&hex.length<=81);
  assert.ok(Number.isFinite(r.hub[0])&&Number.isFinite(r.hub[1]));
 }
 const capitals=m.clockwise.map(k=>m.sites.find(s=>s.id===k+'0')),fromCenter=G.paths(by,m.centerHex).dist;
 assert.deepEqual(capitals.map(c=>fromCenter.get(c.hex)),Array(n).fill(radial));
 const gap=capitals.map((c,i)=>G.paths(by,c.hex).dist.get(capitals[(i+1)%n].hex));assert.equal(Math.min(...gap),minGap);assert.equal(Math.max(...gap),maxGap);
 // Recheck the ordered midpoint algorithm on a copy; published towers must be the exact same locations.
 const copies=m.sites.map(s=>({...s})),check=G.placeBorderWatchtowers(copies,m.hexes,m.regions,m.playerKeys);
 assert.equal(check.length,3*n);for(const t of check){assert.ok(t.offset<=1);const original=m.sites.find(s=>s.id===t.site);assert.equal(original.type,'watchtower');assert.equal(original.border,t.partner);}
 const baseLayout=JSON.stringify(base.sites),baseHex=JSON.stringify(base.hexes);
 // Fixed seed geography + random resource kinds, including the all-harbor draw.
 for(const random of [()=>0,()=>.5,()=>.999999]){
  const {layout,pops}=G.campaignLayout(m.sites,m.hexes,m.regions,{},random,{preserveGeography:true,realms:m.playerKeys,symmetric:true});
  const sites=m.sites.map(s=>({...s,...layout[s.id]}));
  for(const k of m.playerKeys){const a=sites.filter(s=>s.r===k&&s.type!=='land');assert.equal(a.length,12);assert.equal(a.filter(s=>s.type==='watchtower').length,3);assert.equal(a.filter(s=>s.type==='town').reduce((n,s)=>n+pops[s.id],0),5000);assert.equal(a.filter(s=>s.type==='farm').length,2);const resources=a.filter(s=>['mine','forest','harbor'].includes(s.type));assert.equal(resources.length,4);for(const s of resources.filter(s=>s.type==='harbor'))assert.ok(by[s.hex].neighbors.length<6);}
  for(const k of Object.keys(m.regions).filter(k=>!m.playerKeys.includes(k))){const a=sites.filter(s=>s.r===k&&s.type!=='land');assert.equal(a.length,6);assert.equal(a.filter(s=>s.type==='barbarian').length,1);const t=a.filter(s=>s.type==='town');assert.ok(t.length>=1&&t.length<=3);assert.equal(t.reduce((sum,s)=>sum+pops[s.id],0),1300);assert.deepEqual(a.map(s=>s.hex).sort(),m.sites.filter(s=>s.r===k&&s.type!=='land').map(s=>s.hex).sort());}
 }
 let min=Infinity,max=0,worstSpread=0,worstGaps=[];
 for(const seed of Array.from({length:31},(_,i)=>1234+i*7919)){
  const w=E.createWorld(0,seed,{},v),sites=m.sites.map(s=>({...s,...w.layout[s.id]})),sBy=Object.fromEntries(sites.map(s=>[s.id,s])),counts=[];
  assert.equal(w.mapVersion,v);assert.deepEqual(G.pressureOwners(by,sBy,w.site),Object.fromEntries(Object.entries(w.site).map(([id,a])=>[id,a.owner])));
  for(const k of m.playerKeys){
   const loc=sites.filter(s=>s.r===k&&s.type!=='land'),owned=m.hexes.filter(h=>w.site[h.site].owner===k);counts.push(owned.length);assert.equal(loc.length,12);assert.equal(G.paths(by,owned[0].id,Infinity,id=>w.site[by[id].site].owner===k).dist.size,owned.length,'painted kingdom split');
   const reachable=new Set([k+'0']);for(const id of reachable){const d=G.paths(by,sBy[id].hex,8).dist;for(const s of loc)if(d.has(s.hex))reachable.add(s.id);}assert.equal(reachable.size,12,'unreachable player location');
   assert.equal(E.economy(w,k).gold,24);assert.equal(E.economy(w,k).food,600);assert.equal(Object.values(w.site).filter(s=>s.owner===k).reduce((a,s)=>a+s.troops,0),400);assert.equal(E.logistics(w,k),8);
   const projection=E.view(w,k,0);assert.equal(projection.mapVersion,v);assert.equal(Object.keys(projection.site).length,total);assert.equal(projection.globalStats.length,n);
  }
  min=Math.min(min,...counts);max=Math.max(max,...counts);worstSpread=Math.max(worstSpread,Math.max(...counts)-Math.min(...counts));
  assert.ok(Math.max(...counts)-Math.min(...counts)<=14,'starting territorial imbalance '+counts.join(','));
  const ring=m.clockwise.map(k=>m.hexes.filter(h=>w.site[h.site].owner===k));const spaces=ring.map((h,i)=>{const end=new Set(ring[(i+1)%n].map(h=>h.id)),queue=h.map(h=>[h.id,0]),seen=new Set(h.map(h=>h.id));for(let j=0;j<queue.length;j++){const [id,d]=queue[j];if(end.has(id))return d;for(const v of by[id].neighbors)if(!seen.has(v)){seen.add(v);queue.push([v,d+1]);}}});assert.ok(Math.min(...spaces)>=2,'direct contact between starting kingdoms');worstGaps.push(...spaces);
 }
 console.log(`${n} players: ${min}–${max} painted hexes, max per-campaign spread ${worstSpread}, frontier gaps ${Math.min(...worstGaps)}–${Math.max(...worstGaps)}`);
 // Running/loaded legacy maps remain byte-identical; their IDs are never rewritten to a new version.
 assert.equal(JSON.stringify(base.sites),baseLayout);assert.equal(JSON.stringify(base.hexes),baseHex);const saved=E.createWorld(0,1984,{},old),clone=JSON.parse(JSON.stringify(saved));assert.equal(E.view(clone,'sol',0).mapVersion,old);assert.equal(E.campaignMap(old).sites.find(s=>s.id==='sol0').hex,base.sites.find(s=>s.id==='sol0').hex);
 const lobby=L.createLobby('campaign','p0','Seat 0','t0',0,null,v);for(const [i,k] of m.playerKeys.entries()){if(i)L.joinLobby(lobby,'p'+i,'Seat '+i,'t'+i);L.claimKingdom(lobby,'t'+i,k);}assert.equal(L.lobbyView(lobby,'t0').maxPlayers,n);assert.ok(L.validateStart(lobby,'t0'));
});
