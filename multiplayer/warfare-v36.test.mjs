import assert from 'node:assert/strict';
import {createWorld,apply,advance,view,logistics,expeditionRoute} from './engine-v36.mjs';
import {SITES as BASE_SITES,HEXES as BASE_HEXES,REGIONS,REALMS} from './world-v36.mjs';
const G=globalThis.KingdomsV36;
const w=createWorld(0,1234);w.raids={};const SITES=BASE_SITES.map(s=>({...s,...w.layout[s.id]})),S=Object.fromEntries(SITES.map(s=>[s.id,s])),HEXES=BASE_HEXES.map(h=>({...h,region:S[h.site].r})),X=Object.fromEntries(HEXES.map(h=>[h.id,h]));assert.equal(HEXES.length,912);assert.equal(SITES.length,912);assert.equal(Object.keys(REGIONS).length,12);
for(const k of Object.keys(REGIONS)){const hs=HEXES.filter(h=>h.region===k);assert.equal(G.paths(X,hs[0].id,Infinity,id=>X[id].region===k).dist.size,hs.length);assert.ok(REALMS.includes(k)?hs.length===100:hs.length>=55&&hs.length<=81);if(!REALMS.includes(k))assert.ok(SITES.some(s=>s.r===k&&s.type==='barbarian'));}
for(const k of REALMS){const hs=HEXES.filter(h=>h.region===k),loc=SITES.filter(s=>s.r===k&&s.type!=='land'),towers=loc.filter(s=>s.type==='watchtower'),adj=new Set(hs.flatMap(h=>h.neighbors.map(n=>X[n].region)).filter(o=>o!==k));assert.equal(loc.length,12);assert.equal(towers.length,3);assert.equal(adj.size,3);assert.ok(towers.every(s=>X[s.hex].neighbors.some(n=>X[n].region===s.border)));assert.equal(logistics(w,k),10);const network=new Set([k+'0']);let changed=true;while(changed){changed=false;for(const from of [...network])for(const s of loc)if(!network.has(s.id)&&expeditionRoute(w,k,from,s.id)){network.add(s.id);changed=true;}}assert.equal(network.size,12);}
const origin=SITES.find(s=>s.r==='sol'&&s.type==='watchtower'),dist=G.paths(X,origin.hex).dist,enemy=SITES.find(s=>s.r!=='sol'&&s.type!=='land'&&expeditionRoute(w,'sol',origin.id,s.id)),beyond=SITES.find(s=>s.r!=='sol'&&s.type!=='land'&&dist.get(s.hex)>10);
assert.equal(expeditionRoute(w,'sol',origin.id,enemy.id).legs.length,dist.get(enemy.hex));assert.equal(expeditionRoute(w,'sol',origin.id,beyond.id),null);assert.throws(()=>apply(w,'sol','ATTACK',{from:origin.id,to:SITES.find(s=>s.type==='land').id,n:1},0));const beforeSpeed=expeditionRoute(w,'sol',origin.id,enemy.id);w.realms.sol.innovations=100;apply(w,'sol','RESEARCH',{key:'logistics'},0);assert.equal(logistics(w,'sol'),10);assert.equal(expeditionRoute(w,'sol',origin.id,beyond.id),null);const afterSpeed=expeditionRoute(w,'sol',origin.id,enemy.id);assert.deepEqual(afterSpeed.hexes,beforeSpeed.hexes);assert.ok(Math.abs(afterSpeed.hours-beforeSpeed.hours/1.05)<1e-5);assert.equal(view(w,'alder',0).logistics,10);
w.site[origin.id].troops=1000000;const before=JSON.parse(JSON.stringify(w.site)),planned=G.capturePlan(X,S,w.site,'sol',enemy.id,'sol0');apply(w,'sol','ATTACK',{from:origin.id,to:enemy.id,n:999999},0);const o=w.orders.find(o=>o.type==='march');advance(w,o.end);assert.equal(w.site[enemy.id].owner,'sol');assert.ok(w.site[enemy.id].troops>0);assert.ok(planned.every(id=>w.site[id].owner==='sol'));assert.ok(SITES.filter(s=>s.type!=='land'&&s.id!==enemy.id).every(s=>w.site[s.id].owner===before[s.id].owner));assert.ok(G.pathTo(G.paths(X,enemy.hex,Infinity,id=>w.site[X[id].site].owner==='sol'),S.sol0.hex));const friendly=SITES.find(s=>s.r==='sol'&&s.id!==enemy.id&&expeditionRoute(w,'sol',enemy.id,s.id));apply(w,'sol','TRANSFER',{from:enemy.id,to:friendly.id,n:1},o.end);const t=w.orders.find(x=>x.type==='transfer');advance(w,t.end);assert.ok(!w.orders.some(x=>x.id===t.id));console.log('V36 map and warfare regression tests passed');

const rangeWorld=createWorld(0,1234);
for(const level of [0,1,2,3,4,5,10]){rangeWorld.realms.sol.research.logistics=level;assert.equal(logistics(rangeWorld,'sol'),10);}


 // V45: enclosed, empty hostile land is absorbed; occupied land, named sites and open coast are not.
 {
 const ring=['r0','r1','r2','r3','r4','r5'],ids=['hole',...ring,'capital','target'];
 const hexes=Object.fromEntries(ids.map(id=>[id,{id,site:id,neighbors:id==='hole'?[...ring]:id==='capital'?['target','r0']:id==='target'?['capital']:['hole',...(id==='r0'?['capital']:[])]}]));
 const sites=Object.fromEntries(ids.map(id=>[id,{id,hex:id,type:id==='hole'?'land':'town'}]));
 const state=Object.fromEntries(ids.map(id=>[id,{owner:id==='target'||id==='hole'?'enemy':'sol',troops:0}]));
 const claimed=()=>G.capturePlan(hexes,sites,state,'sol','target','capital');
 assert.ok(claimed().includes('hole'));state.hole.troops=1;assert.ok(!claimed().includes('hole'));state.hole.troops=0;
 sites.hole.type='town';assert.ok(!claimed().includes('hole'));sites.hole.type='land';hexes.hole.neighbors.pop();assert.ok(!claimed().includes('hole'));
 }
 console.log('V45 enclosed territory regression passed');

// V56: verify real modern server battle, not only the pure simulator.
for(const [n,expected,won,marshal] of [[100,0,false,false],[110,6,true,false],[100,9,true,true],[110,19,true,true]]){
 const world=createWorld(0,1234);world.raids={};const target=SITES.find(s=>!REALMS.includes(s.r)&&['mine','forest','harbor'].includes(s.type)&&expeditionRoute(world,'sol',origin.id,s.id));assert.ok(target);world.site[target.id].troops=100;world.site[origin.id].troops=n;if(marshal)world.realms.sol.council.seats.marshal='aldric';apply(world,'sol','ATTACK',{from:origin.id,to:target.id,n},0);const order=world.orders.find(o=>o.type==='march');advance(world,order.end);const report=world.realms.sol.reports.find(x=>x.battle?.site===target.id).battle;assert.equal(report.won,won);assert.equal(report.as,expected);assert.equal(report.ds,won?0:5);assert.equal(report.p,won?1:0);assert.equal(world.site[target.id].owner,won?'sol':target.r);
}
console.log('V56 actual deterministic server battle passed');
