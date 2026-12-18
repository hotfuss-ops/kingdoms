import assert from 'node:assert/strict';
import test from 'node:test';
import '../map-v36.js';
import '../map-six.js';
const {regions,playerKeys,colors,hexes,sites,geometry}=KingdomsSix;
const by=Object.fromEntries(hexes.map(h=>[h.id,h]));
const siteBy=Object.fromEntries(sites.map(s=>[s.id,s]));
function connected(hs){const remaining=new Set(hs.map(h=>h.id));const start=remaining.values().next().value;const queue=[start];remaining.delete(start);for(let i=0;i<queue.length;i++)for(const n of by[queue[i]].neighbors)if(remaining.delete(n))queue.push(n);return remaining.size===0;}
test('approved six-player geography and exact site relationships',()=>{
 assert.equal(hexes.length,1826);assert.equal(sites.length,1826);assert.equal(Object.keys(regions).length,24);assert.equal(geometry.hexRadius,24.75);
 assert.equal(new Set(hexes.map(h=>h.id)).size,1826);assert.equal(new Set(sites.map(s=>s.id)).size,1826);
 assert.ok(connected(hexes));
 for(const h of hexes){assert.ok(h.neighbors.every(n=>by[n]?.neighbors.includes(h.id)));assert.equal(siteBy[h.site].hex,h.id);assert.equal(siteBy[h.site].r,h.region);}
 for(const k of Object.keys(regions)){const hs=hexes.filter(h=>h.region===k);assert.ok(connected(hs),k);assert.equal(hs.length,playerKeys.includes(k)?100:hs.length);if(!playerKeys.includes(k))assert.ok(hs.length>=54&&hs.length<=82);}
 for(const k of playerKeys){
  const ss=sites.filter(s=>s.r===k);assert.ok(colors[k]);assert.equal(ss.filter(s=>s.type==='town').length,3);assert.equal(ss.filter(s=>s.type==='watchtower').length,3);assert.equal(ss.filter(s=>s.type==='farm').length,2);
  assert.equal(siteBy[k+'0'].pop,2500);assert.equal(ss.reduce((n,s)=>n+s.pop,0),5000);
 }
 assert.equal(sites.filter(s=>s.type==='barbarian').length,18);
 for(const s of sites.filter(s=>s.type==='barbarian'))assert.ok(by[s.hex].neighbors.some(n=>playerKeys.includes(by[n].region)),s.id);
});
test('six-map seeds preserve geography and economy with default and variant settings',()=>{
 const orig=JSON.stringify(sites);const base=KingdomsV36.validateCampaignSettings();
 for(let seed=1;seed<=100;seed++){
  let s=seed,random=()=>((s=(s*1664525+1013904223)>>>0)/4294967296);
  const c={...base,neutralSettlementsMin:seed%3+1,neutralSettlementsMax:seed%3+1};
  const {layout,pops}=KingdomsV36.campaignLayout(sites,hexes,regions,c,random,{realms:playerKeys,preserveGeography:true});
  const generated=sites.map(site=>({...site,...layout[site.id]}));
  for(let i=0;i<sites.length;i++)assert.equal(generated[i].r,sites[i].r);
  for(const k of Object.keys(regions)){
   const ss=generated.filter(x=>x.r===k),towns=ss.filter(x=>x.type==='town'),res=ss.filter(x=>['forest','mine','harbor'].includes(x.type));
   assert.equal(towns.reduce((n,x)=>n+pops[x.id],0),playerKeys.includes(k)?c.startPopulation:c.neutralPopulation);
   if(playerKeys.includes(k)){assert.equal(towns.length,3);assert.equal(res.length,4);assert.equal(ss.filter(x=>x.type==='watchtower').length,3);assert.equal(ss.filter(x=>x.type==='farm').length,2);assert.ok(res.filter(x=>x.type==='harbor').every(x=>by[x.hex].neighbors.length<6));}
   else{assert.equal(towns.length,c.neutralSettlementsMin);assert.equal(res.length+towns.length,5);assert.equal(ss.filter(x=>x.type==='barbarian').length,1);}
  }
 }
 assert.equal(JSON.stringify(sites),orig);
});
test('3-player canonical map and seed generator remain unchanged',()=>{
 assert.equal(KingdomsV36.hexes.length,912);
 const {layout,pops}=KingdomsV36.campaignLayout(KingdomsV36.sites,KingdomsV36.hexes,KingdomsV36.regions,KingdomsV36.validateCampaignSettings(),()=>.3);
 const ss=KingdomsV36.sites.map(s=>({...s,...layout[s.id]}));
 assert.equal(Object.keys(KingdomsV36.regions).length,12);
 for(const k of ['sol','alder','frost']){const own=ss.filter(s=>s.r===k);assert.equal(own.length,100);assert.equal(own.reduce((n,s)=>n+(pops[s.id]||0),0),5000);assert.equal(own.filter(s=>s.type==='watchtower').length,3);}
});
