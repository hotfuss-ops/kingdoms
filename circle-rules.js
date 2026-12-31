/* V58 – Circle of Power rules shared by browser and authoritative engine.
 * 'barbarian' remains the persisted site type, not a displayed name, for old saves. */
(function(root){
 const G=root.KingdomsV36, H=3600000;
 const MONSTERS=Object.freeze({ogre:{name:'Ogre',strength:10},owlbear:{name:'Owlbear',strength:7},wyvern:{name:'Wyvern',strength:15},troll:{name:'Troll',strength:9},minotaur:{name:'Minotaur',strength:8},spider:{name:'Giant Spider',strength:3},griffin:{name:'Griffin',strength:12},basilisk:{name:'Basilisk',strength:11},skeleton:{name:'Skeleton Knight',strength:2},dragon:{name:'Dragon',strength:25}});
 const kinds=Object.keys(MONSTERS), targets=[1000,1500,2000];
 // Frozen data-only anchors, optimized across 31 seeded player resource draws per map.
 const approvedPlans={"912|sol,alder,frost":{"mire":["mire0","h9_17","h7_24","mire1","mire2","h12_16"],"red":["red0","h19_3","h12_5","h14_0","h18_-5","h21_-2"],"thorn":["thorn0","h9_11","h6_16","h2_16","h2_12","h8_9"],"stone":["h38_-3","h42_-2","h38_1","h33_1","h36_-4","h41_-8"],"karag":["karag0","karag1","h22_-3","karag2","h26_-11","h29_-9"],"azure":["h27_6","h30_7","h26_10","h23_7","h26_3","h31_2"],"briar":["briar0","h17_6","h14_11","h10_12","h10_7","h14_5"],"white":["white0","h34_-5","h31_-3","h26_-2","h26_-6","h32_-9"],"gild":["gild0","h38_6","h33_9","h31_7","h34_2","h39_1"]},"1520|sol,alder,frost,gild,mire":{"n12":["n120","h8_-1","h3_2","h2_-1","h4_-5","h9_-6"],"n15":["h24_-14","h28_-16","h25_-11","h21_-10","h21_-14","h25_-18"],"n02":["n020","h3_18","h-2_20","h-2_15","h2_12","h5_14"],"n09":["n090","h-4_-7","h-7_-3","h-12_-3","h-11_-7","h-6_-9"],"n05":["h-15_10","h-12_8","h-14_12","h-19_14","h-15_7","h-13_6"],"n14":["n140","h21_-1","h13_0","h13_-3","h19_-7","h22_-6"],"n10":["n100","h11_-16","h5_-13","h3_-17","h4_-20","h13_-21"],"n13":["n130","h1_3","h-4_6","n132","h-5_1","h0_-1"],"n06":["h-16_18","h-12_16","h-16_22","h-19_21","h-19_17","h-14_14"],"n03":["n030","h9_4","h5_9","h2_8","h4_3","h9_1"],"n07":["n070","h5_-10","h2_-5","h-3_-4","h-2_-9","h3_-12"],"n08":["n080","h-16_1","h-21_3","h-22_-1","h-17_-5","h-14_-3"],"n01":["n010","h1_8","h-2_13","h-6_13","h-5_8","h0_5"],"n04":["n040","h-5_0","h-9_5","h-13_4","h-11_-1","h-6_-3"],"n11":["n110","h18_-7","h13_-4","h11_-6","h14_-11","h19_-12"]},"1688|sol,alder,frost,azure,gild,mire":{"n03":["n030","h-1_15","h-6_17","h-7_13","h-2_9","h1_11"],"n05":["n050","h-25_17","h-29_18","h-31_15","h-27_11","h-23_13"],"n13":["n130","h14_-5","h10_-2","h7_-4","h10_-9","h14_-10"],"n08":["h-14_-3","h-12_-1","h-17_1","h-18_-2","h-14_-7","h-11_-5"],"n02":["n020","h2_20","h-1_23","h-5_23","h-5_19","h-1_16"],"n12":["n120","h22_-17","h18_-14","h17_-17","h20_-22","h24_-21"],"n15":["h4_2","h8_1","h4_6","h0_5","h2_0","h6_-2"],"n09":["n090","h7_-13","h2_-9","h-1_-11","h1_-15","h6_-17"],"n04":["n040","h-10_13","h-13_13","h-16_9","h-9_4","h-8_7"],"n11":["n110","h8_-23","h5_-18","h0_-17","h1_-22","h5_-24"],"n01":["n010","h0_4","h-5_6","n012","h-2_-1","h2_-1"],"n16":["h11_6","h14_6","h5_9","h5_6","h10_4","h15_1"],"n10":["n100","h9_-9","h6_-4","h1_-3","h3_-8","h7_-11"],"n14":["h25_-17","h29_-18","h27_-13","h19_-13","h22_-16","h28_-22"],"n07":["h-3_-6","h-1_-4","h-5_-3","h-6_-6","h-3_-10","h0_-8"],"n06":["n060","h-14_15","h-19_19","h-22_17","h-20_13","h-15_11"]},"2160|sol,alder,frost,azure,gild,mire,raven,iron":{"n12":["h9_-5","h11_-3","h7_-1","h5_-4","h9_-9","h13_-8"],"n20":["h-14_23","h-14_28","h-17_28","h-19_24","h-15_19","h-9_18"],"n09":["h2_-7","h6_-9","h3_-4","h-2_-3","h-1_-8","h3_-10"],"n06":["h-10_5","h-5_3","h-9_8","h-14_9","h-15_4","h-5_-1"],"n14":["n140","h21_-26","h17_-21","h13_-22","h15_-27","h19_-29"],"n18":["h19_5","h21_7","h17_8","h15_5","h18_3","h23_3"],"n16":["h27_-15","h30_-13","h24_-11","h25_-16","h28_-19","h32_-19"],"n19":["h1_17","n191","h0_21","h-3_17","h0_14","h3_14"],"n04":["h-29_16","n040","h-30_20","h-32_18","h-31_14","h-27_13"],"n11":["h0_-16","h3_-17","h0_-12","h-4_-12","h-2_-17","h2_-20"],"n08":["h-19_-6","h-15_-6","h-19_-2","h-23_-2","h-22_-7","h-17_-10"],"n07":["h-7_-6","h-5_-4","n070","h-14_-5","h-6_-10","h-3_-9"],"n01":["h-6_13","h-3_14","h-8_17","h-9_14","h-7_10","h-3_10"],"n02":["h-13_13","h-12_16","h-16_17","h-17_13","h-12_9","h-9_11"],"n03":["h0_1","h4_-1","h1_4","h-4_5","h-3_0","h2_-3"],"n05":["h-21_11","h-17_9","h-20_14","h-25_15","h-24_10","h-19_7"],"n13":["h18_-12","h21_-11","h17_-9","h14_-10","h17_-15","h21_-15"],"n10":["h8_-16","h13_-18","h8_-13","h4_-13","h5_-17","h11_-20"],"n15":["h14_-3","h16_0","h12_3","h10_0","h13_-6","h19_-9"],"n17":["h2_8","h6_8","h1_12","h-2_10","h0_6","n171"]}};
 const planned=new Map(Object.entries(approvedPlans).map(([k,regions])=>[k,new Map(Object.entries(regions))]));
 const enabled=v=>Number(v)>=16&&Number(v)<=32;
 const target=v=>targets.includes(v)?v:1500;
 const total=g=>(g||[]).reduce((n,m)=>n+m.power,0);
 const feasible=n=>n===0||n>=2; // strengths 2 and 3 can represent every integer >=2
 // Stack as many whole creatures of one species as the budget allows.
 // A one-point remainder cannot be represented by the existing lore strengths.
 function rankedKinds(group){
  const power=new Map();
  for(const m of group||[])power.set(m.kind,(power.get(m.kind)||0)+m.power);
  return [...power.keys()].sort((a,b)=>power.get(b)-power.get(a)); // stable tie: first in roster
 }
 const dominant=group=>rankedKinds(group)[0];
 function countThatFits(budget,kind){
  const strength=MONSTERS[kind].strength;
  let count=Math.floor(budget/strength);
  if(count>0&&!feasible(budget-count*strength))count--;
  return count;
 }
 function pack(budget,preferred){
  if(!Number.isInteger(budget)||!feasible(budget)||budget<0)throw Error('Invalid monster strength budget');
  const group=[],byPower=[...kinds].sort((a,b)=>MONSTERS[b].strength-MONSTERS[a].strength);
  while(budget){
   // Exhaust existing/primary stacks before introducing another species.
   // When a new species is necessary, prefer one that fills the entire remainder.
   const kind=preferred.find(k=>countThatFits(budget,k)>0)||
    byPower.find(k=>budget%MONSTERS[k].strength===0)||
    byPower.find(k=>countThatFits(budget,k)>0);
   const count=countThatFits(budget,kind),power=MONSTERS[kind].strength;
   for(let i=0;i<count;i++)group.push({kind,power});
   budget-=count*power;
  }
  return group;
 }
 function spawn(budget,random=Math.random){
  if(!Number.isInteger(budget)||!feasible(budget)||budget<0)throw Error('Invalid monster strength budget');
  if(budget===0)return [];
  const choices=kinds.filter(k=>countThatFits(budget,k)>0);
  const primary=choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];
  return pack(budget,[primary]);
 }
 // New waves add whole creatures without changing the existing roster or its wounds.
 // Prefer the dominant stack, then other existing stacks; deterministic on server and client.
 function reinforce(group,budget){return pack(budget,rankedKinds(group));}
 // Battle uses strength as its integer unit. Retain the surviving actual monsters;
 // one survivor may be wounded, so a partially depleted creature has lower power.
 function survivors(group,power){
  const out=[];for(const m of group||[]){if(power<=0)break;const p=Math.min(power,m.power);out.push({kind:m.kind,power:p});power-=p;}
  if(power>0)throw Error('Monster roster/strength mismatch');return out;
 }
 // Dispatch entire creatures closest to one third of the current group's strength.
 // Dynamic programming finds the nearest nonempty subset without duplicating creatures.
 function split(group,fraction){
  const power=total(group),wanted=Math.floor(power*fraction);if(wanted<1||!group?.length)return {raid:[],home:group||[]};
  const ceiling=Math.min(power,wanted+Math.max(...Object.values(MONSTERS).map(m=>m.strength))),dp=new Map([[0,[]]]);
  for(let i=0;i<group.length;i++){for(const [n,ids] of [...dp].reverse()){const next=n+group[i].power;if(next<=ceiling&&!dp.has(next))dp.set(next,[...ids,i]);}}
  const best=[...dp.keys()].filter(n=>n>0).sort((a,b)=>Math.abs(a-wanted)-Math.abs(b-wanted)||a-b)[0];
  if(!best)return {raid:[],home:group};const set=new Set(dp.get(best));return {raid:group.filter((_,i)=>set.has(i)),home:group.filter((_,i)=>!set.has(i))};
 }
 const firstTick=start=>Math.floor(start/H)*H+H;
 const completed=(start,t)=>Math.max(0,Math.floor((t-firstTick(start))/H)+1);
 const reinforcement=(start,tick,ticks=1)=>10*(Math.floor(completed(start,tick+(ticks-1)*H)/3)-Math.floor(completed(start,tick-H)/3));
 function describe(group){const counts={};for(const m of group||[])counts[m.kind]=(counts[m.kind]||0)+1;return kinds.filter(k=>counts[k]).map(k=>counts[k]+' × '+MONSTERS[k].name).join(', ');}
 function adjacent(region,hexes,players){const player=new Set(players),by=Object.fromEntries(hexes.map(h=>[h.id,h]));return hexes.some(h=>h.region===region&&h.neighbors.some(n=>player.has(by[n]?.region)));}
 function seedGroup(site,hexes,players,random){return spawn(adjacent(site.r,hexes,players)?50:100,random);}
 function vpYield(w,s,players){
  if(w.ruleset==='next-1'){
   if(s.ancient)return 2;
   if(s.type==='town'&&s.id===s.r+'0'&&players.has(s.r))return 1;
  }
  return s.type==='barbarian'?1:0;
 }
 function vpBreakdown(w,sites,players,k){
  const realms=new Set(players),b={capitals:0,circles:0,ancient:0,total:0};
  if(!realms.has(k))return b;
  for(const s of sites){
   if(w.site[s.id]?.owner!==k)continue;
   const n=vpYield(w,s,realms);
   if(!n)continue;
   if(w.ruleset==='next-1'&&s.ancient)b.ancient+=n;
   else if(s.type==='town')b.capitals+=n;
   else b.circles+=n;
   b.total+=n;
  }
  return b;
 }
 function addVictory(w,sites,players,t){if(!w.victoryTarget||w.victory)return;w.vp??=Object.fromEntries([...players].map(k=>[k,0]));const realms=new Set(players);for(const s of sites){const k=w.site[s.id]?.owner;if(realms.has(k)&&Object.hasOwn(w.vp,k))w.vp[k]+=vpYield(w,s,realms);}
  const biggest=Math.max(...Object.values(w.vp));if(biggest>=w.victoryTarget)w.victory={winners:Object.keys(w.vp).filter(k=>w.vp[k]===biggest),at:t,points:biggest};}
 // New-layout builder: keep immutable region geometry, terrain and all player anchors.
 // Center is the graph medoid (minimum average distance to region tiles).
 // Five outer anchors maximize angular separation and reachability around the center.
 function neutralLayout(sites,hexes,regions,players,random,layout,pops){
  const by=Object.fromEntries(hexes.map(h=>[h.id,h])),playerSet=new Set(players),key=hexes.length+'|'+[...players].join(',');if(!planned.has(key))planned.set(key,new Map());const plans=hexes[0].nextGrid?new Map(Object.entries((globalThis.KingdomsRealmAtlas[hexes[0].nextMapVersion]??Object.values(globalThis.KingdomsRealmAtlas).find(m=>m.plans&&m.hexes.length===hexes.length)).plans)):planned.get(key);
  const kindsByTerrain=s=>{const h=by[s.hex],out=['mine','forest','farm'];if(h.neighbors.length<6)out.push('harbor');if(h.nextMapVersion===32&&['swamp','darklands'].includes(h.terrain))return ['mine'];if(h.terrain==='forest')return ['forest','mine'];if(h.terrain==='mountain')return ['mine'];return out;};
  for(const k of Object.keys(regions).filter(k=>!playerSet.has(k))){
   const region=sites.filter(s=>s.r===k);let chosen=plans.has(k)?plans.get(k).map(id=>region.find(s=>s.id===id)):null;if(!chosen){const ids=new Set(region.map(s=>s.hex)),dists=new Map();
   for(const s of region)dists.set(s.id,G.paths(by,s.hex,Infinity,id=>ids.has(id)).dist);
   const cell=s=>by[s.hex],buildable=s=>!['mountain','river','marsh','swamp','darklands'].includes(cell(s).terrain);
   const ranked=region.map(s=>({s,sum:[...dists.get(s.id).values()].reduce((a,b)=>a+b,0)})).sort((a,b)=>a.sum-b.sum||a.s.id.localeCompare(b.s.id));
   const center=(ranked.find(({s})=>buildable(s))??ranked[0]).s,dist=dists.get(center.id);
   const radii=region.map(s=>dist.get(s.hex)).sort((a,b)=>a-b),radius=Math.max(2,radii[Math.floor(radii.length*.72)]);
   // Rotate a five-spoke template against the actual region geometry, optimizing the best fit.
   let best=null;for(let rotation=0;rotation<10;rotation++){
    const current=[center],angles=[];let score=0,ok=true;
    for(let i=0;i<5;i++){
     const angle=rotation*Math.PI/25+i*2*Math.PI/5,town=i===0||i===2;
     const choices=region.filter(s=>!current.includes(s)&&(!town||buildable(s))&&dist.get(s.hex)<=8).map(s=>{
      const a=Math.atan2(s.y-center.y,s.x-center.x),diff=Math.abs(Math.atan2(Math.sin(a-angle),Math.cos(a-angle))),r=dist.get(s.hex),spacing=Math.min(...current.map(c=>dists.get(c.id).get(s.hex)));
      return {s,score:diff*8+Math.abs(r-radius)*1.25+Math.max(0,3-spacing)*8+(spacing<2?100:0)};
     }).sort((a,b)=>a.score-b.score||a.s.id.localeCompare(b.s.id));
     if(!choices.length){ok=false;break;}current.push(choices[0].s);angles.push(angle);score+=choices[0].score;
    }if(ok&&(!best||score<best.score))best={current,score};
   }
   if(!best)throw Error('Unable to allocate central Circle in '+k);
   chosen=best.current;plans.set(k,chosen.map(s=>s.id));}
   if(hexes[0].nextGrid&&(chosen.length!==6||new Set(chosen.map(s=>s?.id)).size!==6||chosen.some(s=>!s||s.ancient||!Number.isFinite(root.KingdomsNext.travel(by[s.hex])))))throw Error('Invalid frozen neutral anchor in '+k);
   const center=chosen[0];
   for(const s of region){if(!s.ancient&&s.type!=='land')layout[s.id]={type:'land',name:'Open land',r:k,neutralResource:false,border:null};}
   layout[center.id]={type:'barbarian',name:regions[k].name+' Circle of Power',r:k,neutralResource:false,border:null};
   const names={mine:'Mine',harbor:'Harbor',forest:'Logging Camp',farm:'Pasture'},counts={};
   for(let i=1;i<chosen.length;i++){const s=chosen[i];if(i===1||i===3){const village=i===1;pops[s.id]=village?900:400;layout[s.id]={type:'town',name:regions[k].name+(village?' Village':' Settlement'),r:k,neutralResource:false,border:null};}
    else {const allowed=kindsByTerrain(s),type=allowed[Math.min(allowed.length-1,Math.floor(random()*allowed.length))];counts[type]=(counts[type]||0)+1;layout[s.id]={type,name:regions[k].name+' '+names[type]+' '+counts[type],r:k,neutralResource:true,border:null};}}
  }
 }
 // The new maps use the same validated geography/art and different persisted named sites.
 if(root.KingdomsRealmAtlas)for(let v=16;v<=19;v++){const base=root.KingdomsRealmAtlas[v-4];root.KingdomsRealmAtlas[v]={...base,circleRules:true,sites:base.sites.map(s=>({...s})),hexes:base.hexes.map(h=>({...h,neighbors:[...h.neighbors]}))};}
 root.KingdomsCircles=Object.freeze({MONSTERS,enabled,target,total,spawn,reinforce,survivors,split,reinforcement,describe,dominant,adjacent,seedGroup,vpYield,vpBreakdown,addVictory,neutralLayout});
})(globalThis);
