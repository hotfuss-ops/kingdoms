import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import * as L from '../multiplayer/lobby.mjs';
const G=globalThis.KingdomsV36,M=globalThis.KingdomsCircles,H=E.H;
const maps=[[16,12,3,9],[17,13,5,15],[18,14,6,16],[19,15,8,20]];
const layout=(w,m)=>m.sites.map(s=>({...s,...w.layout[s.id]}));
const circles=(w,m)=>layout(w,m).filter(s=>s.type==='barbarian');
test('Lore roster and exact strength, whole-creature raiding and surviving wounded creatures',()=>{
 assert.equal(Object.keys(M.MONSTERS).length,10);assert.equal(M.MONSTERS.dragon.strength,25);assert.ok(Object.values(M.MONSTERS).every(m=>m.strength>1));
 for(const b of [10,50,100])for(const r of [0,.15,.4,.6,.99999]){
  let g=M.spawn(b,()=>r);assert.equal(M.total(g),b);assert.ok(g.every(m=>m.power===M.MONSTERS[m.kind].strength));
  for(let n=0;n<=b;n++)assert.equal(M.total(M.survivors(g,n)),n);
  const a=M.split(g,1/3);assert.equal(M.total(a.home)+M.total(a.raid),b);assert.ok(a.raid.every(m=>g.includes(m)));assert.equal(new Set([...a.home,...a.raid]).size,g.length);
 }
 assert.deepEqual(M.spawn(50,()=>.9999),[{kind:'dragon',power:25},{kind:'dragon',power:25}]);
 assert.equal(M.reinforcement(0,H,2),0);assert.equal(M.reinforcement(0,H,3),10);assert.equal(M.reinforcement(0,H,6),20);assert.equal(M.reinforcement(0,H,0),0);
});
test('Primary species stacks to its maximum; fillers only use the leftover strength',()=>{
 const kinds=Object.keys(M.MONSTERS);
 for(const budget of [50,100])for(const [i,kind] of kinds.entries()){
  const group=M.spawn(budget,()=>(i+.5)/kinds.length),unit=M.MONSTERS[kind].strength;
  let max=Math.floor(budget/unit);if(budget-max*unit===1)max--;
  assert.equal(group.filter(m=>m.kind===kind).length,max,kind);
  assert.equal(M.total(group),budget);
  if(budget%unit===0)assert.ok(group.every(m=>m.kind===kind),kind);
  assert.equal(group[0].kind,kind);
 }
 assert.equal(M.dominant([{kind:'dragon',power:25},...Array.from({length:3},()=>({kind:'ogre',power:10}))]),'ogre');
 for(const kind of kinds)assert.equal(M.dominant([{kind,power:M.MONSTERS[kind].strength}]),kind);
});
test('Reinforcements extend existing species, fill exact strength and retain wounded creatures',()=>{
 const group=M.spawn(50,()=>0);assert.equal(group.length,5);assert.ok(group.every(m=>m.kind==='ogre'));
 assert.deepEqual(M.reinforce(group,10),[{kind:'ogre',power:10}]);
 const skeletons=Array.from({length:25},()=>({kind:'skeleton',power:2}));
 assert.deepEqual(M.reinforce(skeletons,10),skeletons.slice(0,5));
 const dragons=M.spawn(50,()=>.9999),prior=JSON.stringify(dragons),first=M.reinforce(dragons,10);
 assert.deepEqual(first,[{kind:'ogre',power:10}]);
 assert.deepEqual(M.reinforce([...dragons,...first],10),first);
 assert.equal(JSON.stringify(dragons),prior);
 for(const kind of Object.keys(M.MONSTERS)){
  const wounded=[{kind,power:1}];
  for(let budget=2;budget<=100;budget++){
   const added=M.reinforce(wounded,budget);
   assert.equal(M.total(added),budget);
   assert.ok(added.every(m=>m.power===M.MONSTERS[m.kind].strength));
   assert.deepEqual(wounded,[{kind,power:1}]);
  }
 }
});
for(const [v,old,n,neutral] of maps)test(v+' Circle map preserved geometry and validates 31 seeded starts',()=>{
 const m=E.campaignMap(v),base=E.campaignMap(old),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 assert.equal(m.hexes.length,base.hexes.length);assert.equal(m.art,base.art);assert.deepEqual(m.hexes,base.hexes);assert.deepEqual(m.playerKeys,L.CAMPAIGN_MAPS[v]);
 let spread=0,minGap=Infinity,seenKinds=new Set(),staticCenters=null;
 for(const seed of Array.from({length:31},(_,i)=>1234+i*7919)){
  const w=E.createWorld(0,seed,{},v,1000),ss=layout(w,m),sBy=Object.fromEntries(ss.map(s=>[s.id,s])),cs=ss.filter(s=>s.type==='barbarian');
  assert.equal(cs.length,neutral);assert.equal(w.victoryTarget,1000);assert.equal(M.total(cs.flatMap(s=>w.site[s.id].monsters)),cs.reduce((n,s)=>n+w.site[s.id].troops,0));
  const centers=cs.map(s=>s.id);if(staticCenters)assert.deepEqual(centers,staticCenters);else staticCenters=centers;
  for(const s of cs){
   const a=w.site[s.id],loc=ss.filter(x=>x.r===s.r&&x.type!=='land'),towns=loc.filter(x=>x.type==='town'),resource=loc.filter(x=>['mine','forest','harbor','farm'].includes(x.type));
   assert.equal(loc.length,6);assert.equal(towns.length,2);assert.equal(resource.length,3);assert.deepEqual(towns.map(x=>w.site[x.id].pop).sort((a,b)=>a-b),[400,900]);
   assert.deepEqual(towns.map(x=>w.site[x.id].troops).sort((a,b)=>a-b),[40,90]);
   assert.ok(resource.every(x=>w.site[x.id].troops===20));assert.ok(resource.filter(x=>x.type==='harbor').every(x=>by[x.hex].neighbors.length<6));
   assert.equal(a.troops,M.adjacent(s.r,m.hexes,m.playerKeys)?50:100);
   for(const g of a.monsters)seenKinds.add(g.kind);
   const d=G.paths(by,s.hex,8).dist;assert.ok(loc.every(x=>d.has(x.hex)),'Circle anchor network '+s.r);
   if(seed===1234){const region=m.hexes.filter(h=>h.region===s.r),set=new Set(region.map(h=>h.id)),sum=h=>[...G.paths(by,h.id,Infinity,id=>set.has(id)).dist.values()].reduce((a,b)=>a+b,0),compatible=region.filter(h=>!['mountain','river','marsh','swamp','darklands'].includes(h.terrain));
    assert.equal(sum(by[s.hex]),Math.min(...(compatible.length?compatible:region).map(sum)),'central graph medoid');
   }
  }
  const counts=m.playerKeys.map(k=>m.hexes.filter(h=>w.site[h.site].owner===k).length);spread=Math.max(spread,Math.max(...counts)-Math.min(...counts));assert.ok(spread<=16,'starting pressure spread '+counts);
  for(const k of m.playerKeys){
   const sites=ss.filter(s=>s.r===k&&s.type!=='land');assert.equal(sites.length,12);const reachable=new Set([k+'0']);for(const id of reachable){const d=G.paths(by,sBy[id].hex,8).dist;for(const x of sites)if(d.has(x.hex))reachable.add(x.id);}assert.equal(reachable.size,12);
   const painted=m.hexes.filter(h=>w.site[h.site].owner===k);assert.equal(G.paths(by,painted[0].id,Infinity,id=>w.site[by[id].site].owner===k).dist.size,painted.length);
  }
  const ring=m.clockwise.map(k=>m.hexes.filter(h=>w.site[h.site].owner===k));for(let i=0;i<ring.length;i++){const end=new Set(ring[(i+1)%ring.length].map(h=>h.id)),q=ring[i].map(h=>[h.id,0]),seen=new Set(q.map(x=>x[0]));for(let j=0;j<q.length;j++){const [id,d]=q[j];if(end.has(id)){minGap=Math.min(minGap,d);break;}for(const x of by[id].neighbors)if(!seen.has(x)){seen.add(x);q.push([x,d+1]);}}}
  if(seed===1234){const visible=E.view(w,'sol',0);assert.equal(visible.victoryTarget,1000);assert.deepEqual(visible.vp,w.vp);for(const c of cs){const v=visible.site[c.id];if(v.intelHidden){assert.equal(v.monsters,undefined);assert.equal(v.publicTroops,undefined);}else assert.deepEqual(v.monsters,w.site[c.id].monsters);}assert.ok(cs.some(c=>visible.site[c.id].intelHidden));}
 }
 assert.equal(seenKinds.size,10);assert.ok(minGap>=2);console.log(v,'pressure spread',spread,'min gap',minGap);
 for(const rng of [()=>0,()=>.5,()=>.999999]){const {layout:patch,pops}=G.campaignLayout(m.sites,m.hexes,m.regions,{},rng,{preserveGeography:true,realms:m.playerKeys,symmetric:true,circles:true});const ss=m.sites.map(s=>({...s,...patch[s.id]}));assert.equal(ss.filter(s=>s.type==='barbarian').length,neutral);for(const k of Object.keys(m.regions).filter(k=>!m.playerKeys.includes(k)))assert.deepEqual(ss.filter(s=>s.r===k&&s.type==='town').map(s=>pops[s.id]).sort((a,b)=>a-b),[400,900]);}
});
test('Capture removes monsters, waves stop, VP accrue on ticks, match ends and persists',()=>{
 const v=17,m=E.campaignMap(v),w=E.createWorld(0,1234,{},v,1000),ss=layout(w,m),cs=circles(w,m);w.raids={};
 const c=cs.find(x=>ss.some(s=>s.r===x.r&&s.type==='town'));const stage=ss.find(s=>s.r===c.r&&s.type==='town');
 const expected=M.reinforce(w.site[c.id].monsters,10),original=w.site[c.id].monsters.slice();const start=w.site[c.id].troops;E.advance(w,2*H);assert.equal(w.site[c.id].troops,start);E.advance(w,3*H);assert.equal(w.site[c.id].troops,start+10);assert.equal(M.total(w.site[c.id].monsters),start+10);assert.deepEqual(w.site[c.id].monsters,[...original,...expected]);
 w.site[stage.id].owner='sol';w.site[stage.id].troops=1000;E.apply(w,'sol','ATTACK',{from:stage.id,to:c.id,n:1000},3*H);
 const arrival=w.orders.find(o=>o.type==='march').end;E.advance(w,arrival);assert.equal(w.site[c.id].owner,'sol');assert.equal(w.site[c.id].monsters,undefined);assert.equal(w.vp.sol,0);
 const next=w.nextTick;E.advance(w,next);assert.equal(w.vp.sol,1);const garrison=w.site[c.id].troops;E.advance(w,next+3*H);assert.equal(w.vp.sol,4);assert.equal(w.site[c.id].troops,garrison);
 w.vp.sol=999;E.advance(w,w.nextTick);assert.deepEqual(w.victory.winners,['sol']);assert.equal(w.vp.sol,1000);const snapshot=JSON.parse(JSON.stringify(w));
 E.advance(w,w.processedThrough+24*H);assert.deepEqual(w.vp,snapshot.vp);assert.deepEqual(w.site,snapshot.site);assert.throws(()=>E.apply(w,'sol','RESEARCH',{key:'logistics'},w.processedThrough),/ended/);assert.equal(E.nextEvent(w),Infinity);assert.deepEqual(E.view(w,'sol',w.processedThrough).victory,snapshot.victory);
});
test('Raid and battle rosters remain consistent with combat strength after real events',()=>{
 const m=E.campaignMap(17),w=E.createWorld(0,90000,{},17,1500);let found=false;
 for(let h=1;h<=72;h++){E.advance(w,h*H);for(const o of w.orders.filter(o=>o.monsters)){found=true;assert.equal(M.total(o.monsters),o.n);}for(const s of circles(w,m)){const a=w.site[s.id];if(a.monsters)assert.equal(M.total(a.monsters),a.troops);}}
 assert.ok(found,'at least one eligible monster raid');
});
test('Length selection persisted; old world remains unchanged; simultaneous exact tie',()=>{
 for(const t of [1000,1500,2000]){const lobby=L.createLobby('x','p','King','t',0,null,17,t);assert.equal(L.lobbyView(lobby,'t').victoryTarget,t);}
 assert.throws(()=>L.createLobby('x','p','King','t',0,null,17,1001));
 const m=E.campaignMap(12),w=E.createWorld(0,1234,{},12);w.raids={};const s=circles(w,m)[0];assert.equal(w.site[s.id].troops,50);assert.equal(w.victoryTarget,undefined);E.advance(w,3*H);assert.equal(w.site[s.id].troops,59);assert.equal(w.site[s.id].monsters,undefined);
 const newMap=E.campaignMap(16),x=E.createWorld(0,1234,{},16,1000),[a,b]=circles(x,newMap);x.raids={};for(const [s,k] of [[a,'sol'],[b,'alder']]){x.site[s.id].owner=k;delete x.site[s.id].monsters;}x.vp.sol=x.vp.alder=999;E.advance(x,H);assert.deepEqual(x.victory.winners,['sol','alder']);
});
