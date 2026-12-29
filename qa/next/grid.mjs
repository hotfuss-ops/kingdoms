import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
import '../../map-editor-core.js';
const G=globalThis.KingdomsV36,N=globalThis.KingdomsNext;
function distances(by,start,travel){
 const d={[start]:0},pending=new Set([start]);
 while(pending.size){
  const u=[...pending].reduce((a,b)=>d[b]<d[a]?b:a);pending.delete(u);
  for(const n of by[u].neighbors){
   const t=d[u]+travel(by[n]);
   if(t<(d[n]??Infinity)){d[n]=t;pending.add(n)}
  }
 }
 return d;
}
for(let v=16;v<=23;v++){
 const m=E.campaignMap(v),P=m.clockwise,by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 const caps=P.map(k=>m.sites.find(s=>s.id===k+'0').hex);
 const travel=h=>N.travel(h);
 const D=caps.map(c=>distances(by,c,travel));
 const rows=[],raw=E.createWorld(0,1234,{},v,1500,v>=20?'next-1':'classic'),sites=m.sites.map(s=>({...s,...raw.layout[s.id]}));
 const adj=k=>new Set(m.hexes.filter(h=>h.region===k).flatMap(h=>h.neighbors.map(x=>by[x].region)).filter(r=>r!==k));
 for(const [i,p] of P.entries()){
  const j=(i+P.length-1)%P.length,q=P[j],shared=[...adj(p)].filter(k=>adj(q).has(k));
  if(v>=20){assert.equal(shared.length,1);assert.equal(adj(p).size,3)}
  const keys=shared.flatMap(k=>sites.filter(s=>s.r===k&&s.type!=='land'));
  const delta=s=>D[i][s.hex]-D[j][s.hex],circle=keys.find(s=>s.type==='barbarian'),towns=keys.filter(s=>s.type==='town'),resources=keys.filter(s=>!['town','barbarian'].includes(s.type));
  if(v>=20){
   assert.equal(delta(circle),0);assert.equal(towns.length,2);assert(towns.every(s=>Math.abs(delta(s))<=4));
   assert.equal(resources.filter(s=>delta(s)<0).length,2);assert.equal(resources.filter(s=>delta(s)>0).length,1);
   const inner=[...adj(p)].filter(r=>[...adj(r)].filter(x=>P.includes(x)).length===1);assert.equal(inner.length,1);
  }
  rows.push([p,q,D[i][caps[j]],D[i][m.centerHex],shared.join('+'),circle&&D[i][circle.hex],circle&&D[j][circle.hex],...towns.map(delta)]);
 }
 console.log(v,JSON.stringify(rows),'unreachable',sites.filter(s=>s.type!=='land'&&!D[0][s.hex]&&s.hex!==caps[0]).length);
 if(v<20)continue;
 const C=globalThis.KingdomsMapEditorCore,draft=C.fromAtlas(m,v);
 assert.deepEqual(C.validate(draft).issues,[]);
 assert.equal(new Set(D.map(d=>d[m.centerHex])).size,1);
 for(const h of m.hexes){
  if(h.terrain!=='mountain')assert(Number.isFinite(D[0][h.id]));
  else assert(!Number.isFinite(D[0][h.id]));
 }
 for(const s of sites.filter(s=>s.type!=='land'))assert(Number.isFinite(D[0][s.hex]));

 assert.equal(new Set(P.map(k=>m.colors[k])).size,P.length);
 for(const k in m.regions){
  const cells=m.hexes.filter(h=>h.region===k),ids=new Set(cells.map(h=>h.id)),seen=new Set([cells[0].id]);
  for(const id of seen)for(const n of by[id].neighbors)if(ids.has(n))seen.add(n);
  assert.equal(ids.size,seen.size);assert(P.includes(k)?ids.size===100:ids.size>=55&&ids.size<=81);
 }
 const loc=sites.filter(s=>s.type!=='land'),walk=new Set([caps[0]]);
 for(const id of walk){const tree=G.paths(by,id,8);for(const s of loc)if(tree.dist.has(s.hex))walk.add(s.hex)}
 assert.equal(walk.size,loc.length);
 let maxSpread=0,split=0;
 for(let seed=0;seed<33;seed++){
  const w=E.createWorld(0,1234+seed*7919,{},v,1500,'next-1');
  if(seed>=31){
   const {layout}=G.campaignLayout(m.sites,m.hexes,m.regions,w.seedSettings,()=>seed===31?0:.9999,{realms:P,preserveGeography:true,symmetric:true,circles:true});
   w.layout=layout;for(const s of m.sites)w.site[s.id].owner=s.r;
   delete w.pressureVersion;E.migrateTerritory(w);
  }
  const counts=P.map(k=>{
   const owned=m.hexes.filter(h=>w.site[h.site].owner===k);
   const a=G.paths(by,owned[0].id,Infinity,id=>w.site[by[id].site].owner===k);
   if(a.dist.size!==owned.length)split++;
   return owned.length;
  });
  maxSpread=Math.max(maxSpread,Math.max(...counts)-Math.min(...counts));
 }
 assert.equal(split,0);assert(maxSpread<=5);
 console.log('pressure',maxSpread,split)
}
