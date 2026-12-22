import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
export const G=globalThis.KingdomsV36;
export function villageFixture(version=17,start=0){
 const w=E.createWorld(start,1234,{},version,1000),m=E.campaignMap(version);
 w.raids={};const ss=m.sites.map(s=>({...s,...w.layout[s.id]}));
 const sources=ss.filter(s=>w.site[s.id].owner==='sol'&&s.type!=='land');
 const destinations=ss.filter(s=>s.type==='town'&&!m.playerKeys.includes(w.site[s.id].owner)).sort((a,b)=>w.site[b.id].troops-w.site[a.id].troops);
 let from,to,r;
 for(const d of destinations){
  for(const s of sources){const route=E.expeditionRoute(w,'sol',s.id,d.id);if(route&&route.hours<23){from=s;to=d;r=route;break;}}
  if(r)break;
 }
 assert.ok(r,'reachable neutral town on map '+version);
 w.site[from.id].troops=115;w.site[to.id].troops=90;w.site[to.id].b.fortification=0;w.site[to.id].b.barracks=0;
 w.site.sol0.b.granary=10;w.realms.sol.research.intelligence=50;
 const e=E.economy(w,'sol');assert.equal(G.provisioning(e.food,e.consume).attack,2);
 assert.equal(w.realms.sol.research.warfare,1);
 assert.equal(E.view(w,'sol',start).site[to.id].publicTroops,90);
 return {w,from,to,r,start};
}
