// Run in a checkout of the engine under test. Output normalized gameplay only.
const modes=[['./engine.mjs','./world-v30.mjs'],['./engine-v36.mjs','./world-v36.mjs']];
const result=[];
for(const [enginePath,mapPath] of modes){
 const e=await import(enginePath),m=await import(mapPath);
 for(const seed of [1234,55555,246810]){
  const w=e.createWorld(0,seed);
  e.apply(w,'sol','BUILD',{siteId:'sol0',building:'granary'},0);
  e.apply(w,'sol','RESEARCH',{key:'mining'},0);
  e.apply(w,'alder','COUNCIL',{role:'treasurer',id:'aldric'},0);
  e.apply(w,'frost','RESEARCH',{key:'warfare'},0);
  const effective=m.SITES.map(s=>({...s,...w.layout?.[s.id]}));
  if(e.expeditionRoute){
   for(const k of ['sol','alder','frost']){
    const origins=effective.filter(s=>w.site[s.id].owner===k&&s.type!=='land'&&w.site[s.id].troops>=30);
    let chosen;
    for(const a of origins){for(const s of effective.filter(s=>s.type!=='land'&&w.site[s.id].owner!==k)){const r=e.expeditionRoute(w,k,a.id,s.id);if(r?.hours){chosen={from:a.id,to:s.id,n:30};break;}}if(chosen)break;}
    if(chosen)e.apply(w,k,'ATTACK',chosen,0);
   }
  }
  for(const time of [e.H,24*e.H,72*e.H,168*e.H]){let a=e.advance(w,time);while(!a.caughtUp)a=e.advance(w,time);}
  const income=m.REALMS.map(k=>e.economy(w,k));
  // These retired zeros and only these zeros were removed from the live schema.
  for(const a of Object.values(w.realms))delete a.food;
  for(const a of income){delete a.upkeep;delete a.armyFood;}
  result.push({engine:enginePath,seed,w,income});
 }
}
function sorted(v){if(Array.isArray(v))return v.map(sorted);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])]));return v;}
console.log(JSON.stringify(sorted(result)));
