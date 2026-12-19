import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync} from 'node:fs';
import '../map-v36.js';
import '../map-six.js';
import '../map-expanded.js';
import '../map-atlas.js';
const G=KingdomsV36;
for (const [v,n,k,count] of [[6,5,15,1537],[7,6,16,1826],[8,8,20,2460]]) {
 const m=KingdomsAtlas[v], {hexes,sites,regions,playerKeys}=m;
 const by=Object.fromEntries(hexes.map(h=>[h.id,h]));
 const siteBy=Object.fromEntries(sites.map(s=>[s.id,s]));
 const isPlayer=r=>playerKeys.includes(r);
 function con(hs){const set=new Set(hs.map(h=>h.id));return G.paths(by,hs[0].id,Infinity,id=>set.has(id)).dist.size===hs.length;}
 test(n+'-player new geography and region balance',()=>{
  assert.equal(hexes.length,count);assert.equal(sites.length,count);assert.equal(Object.keys(regions).length,n+k);assert.equal(playerKeys.length,n);
  assert.equal(new Set(hexes.map(h=>h.id)).size,count);assert.equal(new Set(sites.map(s=>s.id)).size,count);assert.ok(con(hexes));
  assert.equal(m.art,'assets/map-atlas-'+n+'.webp');assert.ok(existsSync(m.art));
  assert.notDeepEqual(hexes.map(h=>[h.x,h.y]),(v===7?KingdomsSix:KingdomsExpanded[v===6?4:5]).hexes.map(h=>[h.x,h.y]));
  const avg=(count-100*n)/k;
  for(const h of hexes){assert.ok(h.x>=0&&h.x<=2400&&h.y>=0&&h.y<=1800);assert.equal(siteBy[h.site].hex,h.id);assert.equal(siteBy[h.site].r,h.region);assert.ok(h.neighbors.every(id=>by[id]?.neighbors.includes(h.id)));assert.ok(h.neighbors.every(id=>Math.abs(Math.hypot(by[id].x-h.x,by[id].y-h.y)-m.geometry.hexRadius*Math.sqrt(3))<.003));}
  for(const r of Object.keys(regions)){
   const hs=hexes.filter(h=>h.region===r),ss=sites.filter(s=>s.r===r),adj=new Set(hs.flatMap(h=>h.neighbors.map(id=>by[id].region)).filter(x=>x!==r));
   assert.ok(con(hs),r);
   if(isPlayer(r)){
    assert.equal(hs.length,100);assert.ok(adj.size>=3);assert.ok([...adj].every(x=>!isPlayer(x)));
    assert.equal(ss.filter(s=>s.type==='town').length,3);assert.equal(ss.filter(s=>s.type==='farm').length,2);
    const towers=ss.filter(s=>s.type==='watchtower');assert.equal(towers.length,3);assert.equal(new Set(towers.map(s=>s.border)).size,3);
    for(const tower of towers)assert.ok(by[tower.hex].neighbors.some(id=>by[id].region===tower.border));
    assert.equal(ss.filter(s=>s.type==='harbor'&&by[s.hex].neighbors.length<6).length,4);
    assert.equal(ss.reduce((a,s)=>a+s.pop,0),5000);assert.equal(siteBy[r+'0'].pop,2500);
   }else{
    assert.ok(hs.length>=avg*.8&&hs.length<=avg*1.2,r);
    const camps=ss.filter(s=>s.type==='barbarian');assert.equal(camps.length,1);assert.ok(by[camps[0].hex].neighbors.some(id=>isPlayer(by[id].region)),r);
   }
  }
 });
 test(n+'-player seed and 10-hex range stress',()=>{
  for(let seed=0;seed<=100;seed++){
   let x=seed,random=seed===0?()=>.4:()=>((x=(x*1664525+1013904223)>>>0)/4294967296);
   const count=seed%3+1,cfg={...G.validateCampaignSettings(),neutralSettlementsMin:count,neutralSettlementsMax:count};
   const {layout,pops}=G.campaignLayout(sites,hexes,regions,cfg,random,{realms:playerKeys,preserveGeography:true});
   const generated=sites.map(site=>({...site,...layout[site.id]}));
   for(const r of Object.keys(regions)){
    const ss=generated.filter(s=>s.r===r),towns=ss.filter(s=>s.type==='town'),res=ss.filter(s=>['forest','mine','harbor'].includes(s.type));
    assert.equal(towns.reduce((a,s)=>a+pops[s.id],0),isPlayer(r)?cfg.startPopulation:cfg.neutralPopulation);
    assert.ok(res.filter(s=>s.type==='harbor').every(s=>by[s.hex].neighbors.length<6));
    if(isPlayer(r)){
     assert.equal(towns.length,3);assert.equal(res.length,4);assert.equal(ss.filter(s=>s.type==='watchtower').length,3);assert.equal(ss.filter(s=>s.type==='farm').length,2);if(seed===0)assert.ok(res.every(s=>s.type==='harbor'));
     const loc=ss.filter(s=>s.type!=='land'),reach=new Set([r+'0']);let changed=true;
     while(changed){changed=false;for(const id of [...reach]){let d=G.paths(by,siteBy[id].hex,10).dist;for(const s of loc)if(!reach.has(s.id)&&d.has(s.hex)){reach.add(s.id);changed=true;}}}
     assert.equal(reach.size,loc.length,r);
    }else{assert.equal(towns.length,count);assert.equal(res.length+towns.length,5);assert.equal(ss.filter(s=>s.type==='barbarian').length,1);}
   }
  }
  assert.equal(m.rules.logisticsBase,10);
  let routes=G.paths(by,siteBy.sol0.hex,10);assert.ok([...routes.dist.values()].every(x=>x<=10));
 });
}
