import assert from 'node:assert/strict';
import test from 'node:test';
import {balanceFood} from './fixture57.mjs';
import {existsSync} from 'node:fs';
import * as E from '../multiplayer/engine-v36.mjs';
import * as Legacy from '../multiplayer/engine.mjs';
import * as L from '../multiplayer/lobby.mjs';
const G=globalThis.KingdomsV36, H=3600000;
const config=[[2,3,9,912],[9,5,15,1520],[10,6,16,1688],[11,8,20,2160]];
for(const [v,n,neutral,count] of config){
 const m=E.campaignMap(v),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 const realmKeys=m.playerKeys;
 test(v+' map: geography, midpoint towers, seed economy and 8-hex range',()=>{
  assert.equal(m.hexes.length,count);assert.equal(m.sites.length,count);assert.equal(realmKeys.length,n);assert.equal(Object.keys(m.regions).length,n+neutral);
  assert.equal(G.paths(by,m.hexes[0].id,Infinity).dist.size,count);
  if(v!==2){
   const [snow,desert,swamp]=v===9?[64,78,62]:v===10?[62,86,50]:[82,90,50];
   for(const [t,num] of [['snow',snow],['desert',desert],['swamp',swamp]]){
    const tiles=m.hexes.filter(h=>h.terrain===t);assert.equal(tiles.length,num);
    assert.equal(G.paths(by,tiles[0].id,Infinity,id=>by[id].terrain===t).dist.size,num);
   }
   assert.ok(existsSync(m.art));
  }
  for(const seed of Array.from({length:31},(_,i)=>i)){
   let x=seed,random=seed===0?()=>.5:()=>((x=(x*1664525+1013904223)>>>0)/4294967296);
   const {layout,pops}=G.campaignLayout(m.sites,m.hexes,m.regions,{},random,v===2?{}:{preserveGeography:true,realms:realmKeys});
   const sites=m.sites.map(s=>({...s,...layout[s.id]})),byId=Object.fromEntries(sites.map(s=>[s.id,s])),byHex=Object.fromEntries(sites.map(s=>[s.hex,s]));
   for(const k of realmKeys){
    const loc=sites.filter(s=>s.r===k&&s.type!=='land'),towers=loc.filter(s=>s.type==='watchtower');
    assert.equal(towers.length,3);assert.equal(new Set(towers.map(s=>s.border)).size,3);
    assert.equal(loc.filter(s=>s.type==='town').reduce((s,a)=>s+pops[a.id],0),5000);
    assert.equal(loc.filter(s=>s.type==='farm').length,2);assert.equal(loc.filter(s=>['forest','mine','harbor'].includes(s.type)).length,4);
    for(const tower of towers){assert.ok(by[tower.hex].neighbors.some(id=>byHex[id].r===tower.border));
     const chain=G.borderChain(k,tower.border,sites,m.hexes),center=(chain.length-1)/2,index=chain.indexOf(tower.id);
     assert.ok(index>=0);assert.ok(Math.abs(center-index)<=1,k+' midpoint '+chain.length+' / '+index);
     assert.ok(chain.every((id,i)=>Math.abs(i-center)>=Math.abs(index-center)||byId[id].type!=='land'),'closer unoccupied cell exists');
    }
    const reach=new Set([k+'0']);let changed=true;
    while(changed){changed=false;for(const id of [...reach]){let d=G.paths(by,byId[id].hex,8).dist;for(const s of loc)if(!reach.has(s.id)&&d.has(s.hex)){reach.add(s.id);changed=true;}}}
    assert.equal(reach.size,loc.length,k+' disconnected site network');
   }
  }
  const w=E.createWorld(0,1234,{},v);w.raids={};
  for(const k of realmKeys){
   const sites=m.sites.map(s=>({...s,...w.layout[s.id]})),origin=sites.filter(s=>s.r===k&&s.type!=='land').find(s=>{const d=G.paths(by,s.hex).dist;return sites.some(t=>t.type!=='land'&&d.get(t.hex)===8)&&sites.some(t=>t.type!=='land'&&d.get(t.hex)>8)}),dist=G.paths(by,origin.hex).dist;
   const near=sites.find(s=>s.type!=='land'&&dist.get(s.hex)===8),far=sites.find(s=>s.type!=='land'&&dist.get(s.hex)>8);
   assert.ok(near&&far);assert.equal(E.expeditionRoute(w,k,origin.id,near.id).legs.length,8);
   assert.equal(E.expeditionRoute(w,k,origin.id,far.id),null);
   w.realms[k].research.logistics=10;assert.equal(E.logistics(w,k),8);assert.equal(E.expeditionRoute(w,k,origin.id,far.id),null);
   assert.equal(Object.values(w.site).filter(s=>s.owner===k).reduce((a,s)=>a+s.troops,0),400);
   const proj=E.view(w,k,0);assert.equal(proj.mapVersion,v);assert.equal(Object.keys(proj.site).length,count);assert.equal(proj.globalStats.length,n);
   assert.equal(E.economy(w,k).gold,24);assert.equal(E.economy(w,k).food,600);
  }
  const old=E.createWorld(0,19);delete old.mapVersion;assert.equal(E.view(old,'sol',0).site.sol0.owner,'sol');
  assert.equal(Object.keys(E.view(w,realmKeys.at(-1),0).site).length,count);assert.equal(E.view(old,'sol',0).mapVersion,2);
  assert.ok(E.advance(w,H).caughtUp);
 });
 test(v+' lobby supports every distinct kingdom and respects its capacity',()=>{
  const l=L.createLobby('game','id0','player0','token0',0,null,v);
  for(let i=0;i<n;i++){if(i)L.joinLobby(l,'id'+i,'player'+i,'token'+i);L.claimKingdom(l,'token'+i,realmKeys[i]);}
  assert.equal(L.lobbyView(l,'token0').maxPlayers,n);assert.deepEqual(L.lobbyView(l,'token0').kingdoms,realmKeys);
  assert.equal(L.validateStart(l,'token0'),true);assert.throws(()=>L.joinLobby(l,'overflow','extra','overflow'));
 });
}
test('legacy saved lobby and mapless world retain original compatibility',()=>{
 const l=L.createLobby('game','p','player','token',0);delete l.mapVersion;
 assert.equal(L.lobbyView(l,'token').mapVersion,2);assert.equal(L.lobbyView(l,'token').maxPlayers,3);
 assert.throws(()=>L.createLobby('game','p','player','token',0,null,8));
 assert.equal(G.warmasterCombatMultiplier({seats:{marshal:'aldric'}}),1.15);
 assert.equal(G.warmasterCombatMultiplier({seats:{marshal:'elara'}}),1.15);
 assert.equal(G.warmasterCombatMultiplier({seats:{treasurer:'aldric'}}),1);
});
test('real server combat: active Warmaster applies +15% on both sides, evaluated on arrival',()=>{
 for(const version of [2,9,10,11]){
  function run(attack,defend,appoint=false){
   const w=E.createWorld(0,1234,{},version);w.raids={};const m=E.campaignMap(version),sites=m.sites.map(s=>({...s,...w.layout[s.id]}));
   // Choose a named destination on an actual <=8 hex route and assign it to another player to isolate defense effects.
   const from=sites.find(s=>s.r==='sol'&&s.type==='watchtower');
   const to=sites.find(s=>s.r!=='sol'&&s.type!=='land'&&E.expeditionRoute(w,'sol',from.id,s.id));assert.ok(to);
   w.site[from.id].troops=100;w.site[to.id].owner='alder';w.site[to.id].troops=100;w.site[to.id].b={barracks:0,academy:0,granary:0,tradepost:0,fortification:0};
   balanceFood(E,w,'sol');balanceFood(E,w,'alder');
   if(attack&&!appoint)E.apply(w,'sol','COUNCIL',{role:'marshal',id:'aldric'},0);
   if(defend&&!appoint)E.apply(w,'alder','COUNCIL',{role:'marshal',id:'elara'},0);
   E.apply(w,'sol','ATTACK',{from:from.id,to:to.id,n:100},0);
   const order=w.orders.find(o=>o.type==='march'),at=appoint?Math.min(H/2,order.end/2):0;
   const before=E.view(w,'sol',0).orders.find(x=>x.id===order.id).forecast;
   if(appoint)E.advance(w,at);
   if(attack&&appoint)E.apply(w,'sol','COUNCIL',{role:'marshal',id:'aldric'},at);
   if(defend&&appoint)E.apply(w,'alder','COUNCIL',{role:'marshal',id:'elara'},at);
   const f=E.view(w,'sol',at).orders.find(x=>x.id===order.id).forecast;
   if(appoint&&defend&&!attack)assert.notDeepEqual([f.won,f.as,f.ds],[before.won,before.as,before.ds]);
   E.advance(w,order.end);
   const battle=w.realms.sol.reports.find(r=>r.battle?.site===to.id).battle;
   assert.deepEqual([f.won,f.as,f.ds],[battle.won,battle.as,battle.ds]);
   return [battle.won,battle.as,battle.ds];
  }
  assert.deepEqual(run(false,false),[false,0,5]);
  assert.deepEqual(run(false,true),[false,0,18]);
  assert.deepEqual(run(false,true,true),[false,0,18]);
  assert.deepEqual(run(true,false),[true,9,0]);assert.deepEqual(run(true,true,true),[false,0,5]);
 }
});
