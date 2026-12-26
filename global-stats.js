/* Shared read-only kingdom aggregates. No orders, treasury balances, individual
   research levels, garrison locations or other private fields leave this helper. */
(function(root){
 const finite=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
 const militaryOrders=new Set(['march','transfer','return','raid','enemy','raidReturn']);
 function aggregate({realms,sites,hexes,siteState,orders=[],researchKeys,researchFor,goldFor,reserveFor=()=>0,troopsAt=site=>site.troops,orderRealm=order=>order.owner}){
  const rows=new Map([...realms].map(realm=>[realm,{realm,controlledHexes:0,innovationLevels:0,goldPerTurn:0,population:0,troops:0}]));
  for(const hex of hexes){const row=rows.get(siteState[hex.site]?.owner);if(row)row.controlledHexes++;}
  for(const site of sites){const state=siteState[site.id],row=rows.get(state?.owner);if(!row)continue;
   if(site.type==='town')row.population+=finite(state.pop);
   row.troops+=finite(troopsAt(state));
  }
  for(const order of orders){if(!militaryOrders.has(order.type))continue;const row=rows.get(orderRealm(order));if(row)row.troops+=finite(order.n);}
  for(const row of rows.values()){
   const levels=researchFor(row.realm)||{};
   row.innovationLevels=researchKeys.reduce((n,key)=>n+Math.floor(finite(levels[key])),0);
   const gold=Number(goldFor(row.realm));row.goldPerTurn=Number.isFinite(gold)?gold:0;
   row.troops+=finite(reserveFor(row.realm));
  }
  return [...rows.values()];
 }
 // Rows identify the kingdom inflicting casualties; columns identify the kingdom losing troops.
 const count=n=>Number.isSafeInteger(n)&&n>=0;
 function emptyWarStats(realms,partial=false){
  return {version:1,partial,kills:Object.fromEntries([...realms].map(a=>[a,Object.fromEntries([...realms].map(d=>[d,0]))]))};
 }
 function validWarStats(stats,realms){
  return stats?.version===1&&typeof stats.partial==='boolean'&&[...realms].every(a=>[...realms].every(d=>count(stats.kills?.[a]?.[d])&&(a!==d||stats.kills[a][d]===0)));
 }
 function addWarBattle(stats,a,d,al,dl){
  if(a===d||!Object.hasOwn(stats.kills,a)||!Object.hasOwn(stats.kills,d)||!count(al)||!count(dl))return;
  stats.kills[a][d]+=dl;stats.kills[d][a]+=al;
 }
 function battleSides(b,realms,regions){
  if(!b||b.aborted)return null;
  const resolve=name=>[...realms].find(k=>regions[k]?.name===name);
  const a=resolve(b.attacker),d=resolve(b.defender);
  if(!a||!d||a===d||!count(b.al)||!count(b.dl))return null;
  return {a,d,al:b.al,dl:b.dl};
 }
 function backfillWarStats(realms,regions,reportLists){
  const stats=emptyWarStats(realms,reportLists.some(list=>list.length>=200)),groups=new Map();
  // Each server battle has two reports with identical battlefield data but
  // viewer-relative victory flags. Count the largest multiplicity in either
  // kingdom's list, preserving repeat battles even with equal casualty counts.
  for(const list of reportLists){
   const seen=new Map();
   for(const r of list){
    const b=r.battle,sides=battleSides(b,realms,regions);if(!sides)continue;
    const key=JSON.stringify([r.t,b.site,sides.a,sides.d,b.a,b.d,sides.al,sides.dl,b.as,b.ds,!!b.encounter,!!b.raid]);
    const n=(seen.get(key)||0)+1;seen.set(key,n);
    const prev=groups.get(key);if(!prev||n>prev.n)groups.set(key,{n,...sides});
   }
  }
  for(const {n,a,d,al,dl} of groups.values())for(let i=0;i<n;i++)addWarBattle(stats,a,d,al,dl);
  return stats;
 }
 function warStatsFor(w,realms,regions,reportLists){
  return validWarStats(w.warStats,realms)?w.warStats:backfillWarStats(realms,regions,reportLists);
 }
 function ensureWarStats(w,realms,regions,reportLists){
  return w.warStats=warStatsFor(w,realms,regions,reportLists);
 }
 root.KingdomsGlobalStats=Object.freeze({aggregate,emptyWarStats,validWarStats,addWarBattle,battleSides,backfillWarStats,warStatsFor,ensureWarStats});
})(globalThis);
