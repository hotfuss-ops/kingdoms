import assert from 'node:assert/strict';
import test from 'node:test';
import '../map-v36.js';
import '../map-six.js';
import '../map-expanded.js';
for(const [version,n,hexCount] of [[4,5,1537],[5,8,2460]]){
 const {regions,playerKeys,colors,hexes,sites,geometry}=KingdomsExpanded[version];
 const by=Object.fromEntries(hexes.map(h=>[h.id,h]));
 const siteBy=Object.fromEntries(sites.map(s=>[s.id,s]));
 const isPlayer=k=>playerKeys.includes(k);
 const adjacency={};
 function connected(hs){const remaining=new Set(hs.map(h=>h.id));const start=remaining.values().next().value;const queue=[start];remaining.delete(start);for(let i=0;i<queue.length;i++)for(const n of by[queue[i]].neighbors)if(remaining.delete(n))queue.push(n);return remaining.size===0;}
 test(n+'-player layout: original geography envelope, balanced connected regions and sites',()=>{
  assert.equal(hexes.length,hexCount);assert.equal(sites.length,hexCount);assert.equal(Object.keys(regions).length,4*n);assert.equal(playerKeys.length,n);
  assert.equal(new Set(hexes.map(h=>h.id)).size,hexCount);assert.equal(new Set(sites.map(s=>s.id)).size,hexCount);assert.ok(connected(hexes));
  const avg=(hexCount-100*n)/(3*n);
  for(const h of hexes){
   assert.ok(h.x>=0&&h.x<2400&&h.y>=0&&h.y<1800);
   assert.ok(h.neighbors.every(id=>by[id]?.neighbors.includes(h.id)));
   assert.equal(siteBy[h.site].hex,h.id);assert.equal(siteBy[h.site].r,h.region);
   assert.ok(h.neighbors.every(id=>Math.abs(Math.hypot(by[id].x-h.x,by[id].y-h.y)-geometry.hexRadius*Math.sqrt(3))<.003));
  }
  for(const k of Object.keys(regions)){
   const hs=hexes.filter(h=>h.region===k),ss=sites.filter(s=>s.r===k);
   assert.ok(connected(hs),k);
   adjacency[k]=new Set(hs.flatMap(h=>h.neighbors.map(id=>by[id].region)).filter(r=>r!==k));
   if(isPlayer(k)){
    assert.equal(hs.length,100);assert.ok(colors[k]);assert.equal(adjacency[k].size,3);assert.ok([...adjacency[k]].every(r=>!isPlayer(r)));
    assert.equal(ss.filter(s=>s.type==='town').length,3);assert.equal(ss.filter(s=>s.type==='watchtower').length,3);assert.equal(ss.filter(s=>s.type==='farm').length,2);
    assert.equal(siteBy[k+'0'].pop,2500);assert.equal(ss.reduce((a,s)=>a+s.pop,0),5000);
    const towers=ss.filter(s=>s.type==='watchtower');assert.equal(new Set(towers.map(s=>s.border)).size,3);
    for(const tower of towers)assert.ok(by[tower.hex].neighbors.some(id=>by[id].region===tower.border));
    assert.ok(hs.filter(h=>h.neighbors.length<6).length>=4);
   }else{
    assert.ok(hs.length>=avg*.8&&hs.length<=avg*1.2,k);assert.equal([...adjacency[k]].filter(isPlayer).length,1);
    const camps=ss.filter(s=>s.type==='barbarian');assert.equal(camps.length,1);assert.ok(by[camps[0].hex].neighbors.some(id=>isPlayer(by[id].region)));
   }
  }
  // No direct player contact or one-neutral shortcut; every player has an equal three-region frontier.
  for(const k of playerKeys)for(const r of adjacency[k])assert.ok([...adjacency[r]].filter(isPlayer).every(p=>p===k));
 });
 test(n+'-player seed compatibility: 100 variants and all-harbor stress',()=>{
  const orig=JSON.stringify(sites),base=KingdomsV36.validateCampaignSettings();
  for(let seed=0;seed<=100;seed++){
   let x=seed,random=seed===0?()=>.4:()=>((x=(x*1664525+1013904223)>>>0)/4294967296);
   const count=seed%3+1,cfg={...base,neutralSettlementsMin:count,neutralSettlementsMax:count};
   const {layout,pops}=KingdomsV36.campaignLayout(sites,hexes,regions,cfg,random,{realms:playerKeys,preserveGeography:true});
   const generated=sites.map(site=>({...site,...layout[site.id]}));
   for(let i=0;i<sites.length;i++)assert.equal(generated[i].r,sites[i].r);
   for(const k of Object.keys(regions)){
    const ss=generated.filter(s=>s.r===k),towns=ss.filter(s=>s.type==='town'),res=ss.filter(s=>['forest','mine','harbor'].includes(s.type));
    assert.equal(towns.reduce((a,s)=>a+pops[s.id],0),isPlayer(k)?cfg.startPopulation:cfg.neutralPopulation);
    assert.ok(res.filter(s=>s.type==='harbor').every(s=>by[s.hex].neighbors.length<6));
    if(isPlayer(k)){assert.equal(towns.length,3);assert.equal(res.length,4);assert.equal(ss.filter(s=>s.type==='watchtower').length,3);assert.equal(ss.filter(s=>s.type==='farm').length,2);if(seed===0)assert.ok(res.every(s=>s.type==='harbor'));}
    else{assert.equal(towns.length,count);assert.equal(res.length+towns.length,5);assert.equal(ss.filter(s=>s.type==='barbarian').length,1);}
   }
  }
  assert.equal(JSON.stringify(sites),orig);
 });
}
