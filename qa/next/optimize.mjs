import * as E from '../../multiplayer/engine-v36.mjs';
import fs from 'node:fs';
const grids=JSON.parse(fs.readFileSync('/tmp/plans'));
for(let v=20;v<=23;v++){
 const m=E.campaignMap(v),w=E.createWorld(0,1234,{},v,1500,'next-1'),g=grids[v];
 const S=m.sites.map(s=>({...s,...w.layout[s.id]})),X=m.hexes,I=Object.fromEntries(X.map((h,i)=>[h.id,i])),by=Object.fromEntries(X.map(h=>[h.id,h]));
 const graph=X.map(h=>h.neighbors.map(x=>I[x])),range=X.map(h=>[...KingdomsV36.paths(by,h.id,3).dist].map(([x,d])=>[I[x],d]));
 let seed=1234;const rand=n=>((seed=seed*16807%2147483647)%n);
 for(const [i,k] of m.clockwise.entries()){
  const enemy=X.map(()=>4),fixed=g.home[i].slice(0,5);
  S.forEach((s,j)=>{if(s.type==='land')return;if(s.r===k){if(s.type==='watchtower')fixed.push(j)}else for(const [x,d] of range[j])enemy[x]=Math.min(enemy[x],d)});
  const pool=X.map((h,x)=>x).filter(x=>X[x].region===k&&!fixed.includes(x)&&graph[x].length===6&&graph[x].every(j=>X[j].region===k));
  let best=Infinity,choice;
  for(let trial=0;trial<5000;trial++){
   const a=trial?Array.from({length:4},()=>pool[rand(pool.length)]):g.home[i].slice(5,9);
   if(new Set(a).size<4)continue;
   const owned=new Set();let penalty=0;
   const all=[...fixed,...a];
   for(const j of all)for(const [x,d] of range[j]){if(d<enemy[x])owned.add(x);if(d&&d<3&&all.includes(x))penalty+=(3-d)**2;}
   const q=[fixed[0]],size=owned.size;owned.delete(q[0]);for(const x of q)for(const y of graph[x])if(owned.delete(y))q.push(y);
   const score=owned.size*1000+Math.abs(size-96)*10+penalty;
   if(score<best){best=score;choice=a}
  }
  g.home[i].splice(5,4,...choice);console.log(v,k,best)
 }
}
const p='next-maps.js';fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace(/^\{"20".*$/m,JSON.stringify(grids)+' ;'));
