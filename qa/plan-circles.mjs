import fs from 'node:fs';
import * as E from '../multiplayer/engine-v36.mjs';
const G=globalThis.KingdomsV36,all={};const compatible=h=>!['mountain','river','marsh','swamp','darklands'].includes(h.terrain);
for(const v of [16,17,18,19]){
 const m=E.campaignMap(v),by=Object.fromEntries(m.hexes.map(h=>[h.id,h])),idx=new Map(m.hexes.map((h,i)=>[h.id,i])),N=m.hexes.length,P=m.playerKeys.length;
 const localPressure=new Map(m.hexes.map(h=>[h.id,[...G.paths(by,h.id,3).dist].map(([id,d])=>[idx.get(id),4-d])]));
 const named=w=>m.sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.type!=='land');
 const playerProfiles=[];
 for(const seed of Array.from({length:31},(_,i)=>1234+i*7919)){
  const w=E.createWorld(0,seed,{},v),ss=named(w),players=m.playerKeys.map(k=>ss.filter(s=>s.r===k)),fixed=new Map(players.flatMap((ss,k)=>ss.map(s=>[idx.get(s.hex),k])));
  const pp=players.map(ss=>{const a=new Uint8Array(N);for(const s of ss)for(const [i,p] of localPressure.get(s.hex))a[i]=Math.max(a[i],p);return a});
  const wins=[],base=Array(P).fill(0);
  for(let i=0;i<N;i++){if(fixed.has(i)){base[fixed.get(i)]++;continue;}const max=Math.max(...pp.map(p=>p[i]));if(!max)continue;const winners=pp.map((p,j)=>p[i]===max?j:-1).filter(j=>j>=0);if(winners.length!==1)continue;wins.push([i,winners[0],max]);}
  playerProfiles.push({wins,base});
 }
 let regions=[];
 for(const k of Object.keys(m.regions).filter(k=>!m.playerKeys.includes(k))){
  const ss=m.sites.filter(s=>s.r===k),hs=new Set(ss.map(s=>s.hex)),D=new Map(ss.map(s=>[s.id,G.paths(by,s.hex,Infinity,id=>hs.has(id)).dist])),rank=ss.map(s=>({s,sum:[...D.get(s.id).values()].reduce((a,b)=>a+b,0)})).sort((a,b)=>a.sum-b.sum||a.s.id.localeCompare(b.s.id));
  const center=(rank.find(x=>compatible(by[x.s.hex]))??rank[0]).s,dist=D.get(center.id),radii=ss.map(s=>dist.get(s.hex)).sort((a,b)=>a-b),unique=new Map();
  for(const size of [.55,.65,.72,.82,.9])for(let rotation=0;rotation<25;rotation++){
   const radius=Math.max(2,radii[Math.floor(radii.length*size)]),current=[center];let score=0,ok=true;
   for(let i=0;i<5;i++){
    const angle=rotation*Math.PI/62.5+i*2*Math.PI/5,town=i===0||i===2;
    const cs=ss.filter(s=>!current.includes(s)&&(!town||compatible(by[s.hex]))&&dist.get(s.hex)<=8).map(s=>{const a=Math.atan2(s.y-center.y,s.x-center.x),diff=Math.abs(Math.atan2(Math.sin(a-angle),Math.cos(a-angle))),r=dist.get(s.hex),spacing=Math.min(...current.map(c=>D.get(c.id).get(s.hex)));return {s,score:diff*8+Math.abs(r-radius)*1.25+Math.max(0,3-spacing)*8+(spacing<2?100:0)};}).sort((a,b)=>a.score-b.score||a.s.id.localeCompare(b.s.id));
    if(!cs.length){ok=false;break;}current.push(cs[0].s);score+=cs[0].score;
   }
   if(!ok)continue;const ids=current.map(s=>s.id),id=ids.slice(1).sort().join(',');if(unique.has(id)&&unique.get(id).score<=score)continue;
   const a=new Uint8Array(N);for(const s of current)for(const [i,p] of localPressure.get(s.hex))a[i]=Math.max(a[i],p);
   const blocks=[];a.forEach((p,i)=>{if(p)blocks.push([i,p]);});
   unique.set(id,{ids,blocks,score});
  }
  const options=[...unique.values()].sort((a,b)=>a.score-b.score);
  regions.push({k,options});
 }
 // Site-level pressure makes the objective independent of neutral resource types.
 // Each coordinate change is evaluated on ALL 31 player resource draws.
 function calc(plan){
  const a=new Uint8Array(N);let geometry=0;
  plan.forEach((n,j)=>{const o=regions[j].options[n];geometry+=o.score;for(const [i,p] of o.blocks)a[i]=Math.max(a[i],p)});
  let biggest=0,sum=0,smallest=Infinity;
  for(const p of playerProfiles){const counts=p.base.slice();for(const [i,k,need] of p.wins)if(a[i]<need)counts[k]++;const lo=Math.min(...counts),hi=Math.max(...counts);biggest=Math.max(biggest,hi-lo);sum+=hi-lo;smallest=Math.min(smallest,lo);}
  return {value:biggest*8+sum/playerProfiles.length*2+geometry*.025-smallest*.01,biggest,smallest,geometry};
 }
 let plan=regions.map(()=>0),score=calc(plan),best=plan.slice(),bestScore=score;
 console.log(v,'initial',score,regions.map(r=>r.options.length).join(','));
 // Coordinate descent; deterministic randomized order for multiple passes.
 let random=18617+v;const rng=()=>{random=(random*1664525+1013904223)>>>0;return random/4294967296};
 for(let sweep=0;sweep<5;sweep++){
  const order=regions.map((r,j)=>[j,rng()]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
  for(const j of order){const original=plan[j];let current=original,b=score;for(let i=0;i<regions[j].options.length;i++){if(i===original)continue;plan[j]=i;const t=calc(plan);if(t.value<b.value){b=t;current=i;}}plan[j]=current;score=b;}
  if(score.value<bestScore.value){best=plan.slice();bestScore=score;}console.log(v,'sweep',sweep,bestScore);
  if(bestScore.biggest<=10)break;
 }
 console.log(v,'result',bestScore);
 all[m.hexes.length+'|'+m.playerKeys.join(',')]=Object.fromEntries(regions.map((r,i)=>[r.k,r.options[best[i]].ids]));
}
fs.writeFileSync(process.argv[2] ?? 'circle-plans.json',JSON.stringify(all));
