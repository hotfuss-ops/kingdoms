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
 root.KingdomsGlobalStats=Object.freeze({aggregate});
})(globalThis);
