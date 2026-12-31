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
for(const v of [16,17,18,19,28,29,30,31,32]){
 const m=E.campaignMap(v),P=m.clockwise,by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 const caps=P.map(k=>m.sites.find(s=>s.id===k+'0').hex);
 const travel=h=>N.travel(h);
 const D=caps.map(c=>distances(by,c,travel));
 const rows=[],raw=E.createWorld(0,1234,{},v,1500,v>=20?'next-1':'classic'),sites=m.sites.map(s=>({...s,...raw.layout[s.id]}));
 const adj=k=>new Set(m.hexes.filter(h=>h.region===k).flatMap(h=>h.neighbors.map(x=>by[x].region)).filter(r=>r!==k));
 for(const [i,p] of P.entries()){
  const j=(i+P.length-1)%P.length,q=P[j],shared=[...adj(p)].filter(k=>adj(q).has(k));
  if(v>=24){assert.equal(shared.length,1);assert.equal(adj(p).size,3)}
  const keys=shared.flatMap(k=>sites.filter(s=>s.r===k&&s.type!=='land'));
  const delta=s=>D[i][s.hex]-D[j][s.hex],circle=keys.find(s=>s.type==='barbarian'),towns=keys.filter(s=>s.type==='town'),resources=keys.filter(s=>!['town','barbarian'].includes(s.type));
  if(v>=24){
   assert.equal(delta(circle),0);assert.equal(towns.length,2);assert(towns.every(s=>Math.abs(delta(s))<=4));
   assert((towns[0].x-circle.x)*(towns[1].x-circle.x)+(towns[0].y-circle.y)*(towns[1].y-circle.y)<0);
   assert.equal(resources.filter(s=>delta(s)<0).length,2);assert.equal(resources.filter(s=>delta(s)>0).length,1);
   const inner=[...adj(p)].filter(r=>[...adj(r)].filter(x=>P.includes(x)).length===1);assert.equal(inner.length,1);
  }
  rows.push([p,q,D[i][caps[j]],D[i][m.centerHex],shared.join('+'),circle&&D[i][circle.hex],circle&&D[j][circle.hex],...towns.map(delta)]);
 }
 console.log(v,JSON.stringify(rows),'unreachable',sites.filter(s=>s.type!=='land'&&!D[0][s.hex]&&s.hex!==caps[0]).length);
 if(v<24)continue;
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
 // Supplement the geometric gate with legal eight-hex staged marches.
 // Ownership is intentionally ignored: actual staged routes require capture.
 const stageGraph=Object.fromEntries(loc.map(s=>[s.hex,[]]));
 for(const s of loc){const reach=G.paths(by,s.hex,8).dist;
  for(const t of loc){if(s===t||!reach.has(t.hex))continue;const path=N.fastest(by,s.hex,t.hex,8);assert(path&&path.length<=9);
   stageGraph[s.hex].push([t.hex,path.slice(1).reduce((a,h)=>a+travel(by[h]),0)]);}
 }
 const staged=caps.map(c=>{const d={[c]:0},q=new Set([c]);while(q.size){const u=[...q].reduce((a,b)=>d[b]<d[a]?b:a);q.delete(u);for(const [n,t] of stageGraph[u])if(d[u]+t<(d[n]??Infinity)){d[n]=d[u]+t;q.add(n)}}return d});
 let stageCircle=0,stageTown=0;
 for(let i=0;i<P.length;i++){const j=(i+P.length-1)%P.length,r=[...adj(P[i])].find(k=>adj(P[j]).has(k));
  for(const s of loc.filter(s=>s.r===r&&!s.ancient)){const gap=Math.abs(staged[i][s.hex]-staged[j][s.hex]);if(s.type==='barbarian')stageCircle=Math.max(stageCircle,gap);if(s.type==='town')stageTown=Math.max(stageTown,gap);}
 }
 // All direct Circles are exactly equal above; the small three-player
 // draft has a documented additional detour of at most 4h via staging.
 if(v===32){assert(staged.every(d=>d[m.centerHex]===52.5));assert(D.every((d,i)=>d[caps[(i+P.length-1)%P.length]]===45));}assert(stageCircle<=(v===28?4:0));assert(stageTown<=4);
 console.log('staged circle/town gap',stageCircle,stageTown,'center hours',staged.map(d=>d[m.centerHex]));
 let maxSpread=0,split=0,minPaint=Infinity,maxPaint=0,minGap=Infinity,maxGap=0;
 const anchors=new Set(loc.map(s=>s.id));
 for(let seed=0;seed<34;seed++){
  const w=E.createWorld(0,1234+seed*7919,{},v,1500,'next-1');
  if(seed>=31){
   const {layout}=G.campaignLayout(m.sites,m.hexes,m.regions,w.seedSettings,()=>seed===31?0:seed===32?.5:.9999,{realms:P,preserveGeography:true,symmetric:true,circles:true});
   w.layout=layout;for(const s of m.sites)w.site[s.id].owner=s.r;
   delete w.pressureVersion;E.migrateTerritory(w);
  }
  const current=m.sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.type!=='land');
  assert.deepEqual(new Set(current.map(s=>s.id)),anchors);
  for(const k of P){
   const named=current.filter(s=>s.r===k);
   assert.equal(named.length,10);
   for(const t of ['mine','forest','harbor','farm'])assert.equal(named.filter(s=>s.type===t).length,1);
   const towers=named.filter(s=>s.type==='watchtower');assert.equal(towers.length,3);assert.equal(new Set(towers.map(t=>t.border)).size,3);
  }
  for(const k of Object.keys(m.regions).filter(k=>!P.includes(k))){
   const named=current.filter(s=>s.r===k&&!s.ancient);
   assert.equal(named.length,6);assert.equal(named.filter(s=>s.type==='barbarian').length,1);
   assert.deepEqual(named.filter(s=>s.type==='town').map(s=>w.site[s.id].pop).sort((a,b)=>a-b),[400,900]);
  }
  const counts=P.map(k=>{
   const owned=m.hexes.filter(h=>w.site[h.site].owner===k);
   const a=G.paths(by,owned[0].id,Infinity,id=>w.site[by[id].site].owner===k);
   if(a.dist.size!==owned.length)split++;
   return owned.length;
  });
  for(let i=0;i<P.length;i++){
   const k=P[i],other=P[(i+1)%P.length],q=m.hexes.filter(h=>w.site[h.site].owner===k&&Number.isFinite(travel(h))).map(h=>h.id),dist=new Map(q.map(id=>[id,0]));let gap=Infinity;
   for(const id of q){if(w.site[by[id].site].owner===other){gap=dist.get(id)-1;break;}for(const n of by[id].neighbors)if(!dist.has(n)&&Number.isFinite(travel(by[n]))){dist.set(n,dist.get(id)+1);q.push(n)}}
   assert(Number.isFinite(gap)&&gap>=1);minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);
  }
  maxSpread=Math.max(maxSpread,Math.max(...counts)-Math.min(...counts));minPaint=Math.min(minPaint,...counts);maxPaint=Math.max(maxPaint,...counts);
 }
 assert.equal(split,0);assert(maxSpread<=5);
 console.log('pressure',maxSpread,split,'paint range',minPaint,maxPaint,'rival gaps',minGap,maxGap)
}
