import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../multiplayer/engine-v36.mjs';
import {balanceFood} from './fixture57.mjs';
import '../simulation.js';
const G=globalThis.KingdomsV36,Sim=globalThis.KingdomsSimulation,H=E.H;
const mk=(id,owner,type,from,to,n,start,end,extra={})=>({id,owner,type,from,to,n,start,end,...extra});
const simple=()=>{
 const sites=Object.fromEntries(['a','b','c','d','e'].map(id=>[id,{id,type:'mine',name:id}]));
 const site=Object.fromEntries(Object.keys(sites).map(id=>[id,{owner:id==='a'?'sol':'alder',troops:0,def:0,b:{},pop:0}]));
 const orders=[mk('blue','sol','march','a','d',11,0,6*H),mk('red-direct','alder','transfer','e','d',100,0,H),mk('red-queued','alder','transfer','e','b',100,0,2*H,{waypoint:'d'})];
 const route=(from,to)=>({hours:2,hexes:[from,to],legs:[{hex:to,hours:2,arrivalHours:2}],points:[[0,0],[1,0]]});
 const forecast=orderList=>G.committedForecasts({realm:'alder',orderList,siteFor:id=>sites[id],stateFor:id=>site[id],player:()=>true,strength:k=>k==='sol'?19:1,nextTick:H,rateFor:()=>0,routeFor:o=>route(o.to,o.waypoint)});
 return {sites,site,orders,route,forecast};
};
test('11 attackers beat 100 but not 200: queued 100 arrive in time, no double count at first location',()=>{
 const {site,orders,forecast}=simple(),without=structuredClone(orders);delete without[2].waypoint;
 const before=forecast(without),after=forecast(orders);
 assert.equal(before.get('blue').defenders,100);assert.equal(before.get('blue').won,true);
 assert.equal(after.get('blue').defenders,200);assert.equal(after.get('blue').won,false);
 assert.equal(after.waypoints.get('red-queued').end,4*H);assert.equal(after.get('waypoint:red-queued').troops,200);
 assert.equal(site.b.troops,0);
});
test('late queued arrivals do not reinforce earlier battles; defeated first legs launch nothing',()=>{
 const {site,orders,forecast}=simple();orders[2].end=5*H;
 assert.equal(forecast(orders).get('blue').defenders,100);
 orders[2].end=2*H;site.b.owner='sol';site.b.troops=1000;
 const result=forecast(orders);assert.equal(result.get('red-queued').won,false);assert.equal(result.waypoints.has('red-queued'),false);assert.equal(result.get('blue').defenders,100);
});
test('survivors, not original army size, continue after first-leg combat',()=>{
 const {site,orders,forecast}=simple();site.b.owner='sol';site.b.troops=1;
 const result=forecast(orders),first=result.get('red-queued');
 assert.equal(first.won,true);assert.ok(first.as<100);assert.equal(result.waypoints.get('red-queued').n,first.as);assert.equal(result.get('blue').defenders,100+first.as);
});
test('simulation uses the same committed battle forecast and replays own queued reinforcements without double counting',()=>{
 const {sites,site,orders,route,forecast}=simple(),f=forecast(orders);
 const base={start:0,nextTick:H,site:structuredClone(site),orders:structuredClone(orders)};
 for(const a of Object.values(base.site))if(a.owner!=='alder'){a.def=a.troops;a.troops=0;}
 for(const o of base.orders){o.forecast=f.get(o.id);if(o.waypoint){const q=f.waypoints.get(o.id);o.waypointPreview={...q,forecast:f.get(q.id)};}}
 const ctx={start:0,realm:'alder',authoritative:true,players:['sol','alder'],sites,circles:false,barracks:0,neutralRecruit:0,attack:1,defense:1,route};
 const after=Sim.project(base,4*H,ctx),end=Sim.project(base,6*H,ctx);
 assert.equal(after.state.site.b.troops,0);assert.equal(after.state.site.d.troops,200);assert.equal(end.state.site.d.owner,'alder');assert.equal(end.state.site.d.troops,f.get('blue').ds);
});
test('attacker simulation uses aggregate forecast without exposing enemy private waypoint',()=>{
 const {sites,site,orders,route,forecast}=simple(),f=forecast(orders);
 const base={start:0,nextTick:H,site:structuredClone(site),orders:[{...orders[0],forecast:{...f.get('blue')}}]};
 delete base.orders[0].forecast.defenders;delete base.orders[0].forecast.fort;
 for(const a of Object.values(base.site))if(a.owner!=='sol'){a.intelHidden=true;a.def=0;a.troops=0;}
 const ctx={start:0,realm:'sol',authoritative:true,players:['sol','alder'],sites,circles:false,barracks:0,neutralRecruit:0,attack:19,defense:19,route};
 const out=Sim.project(base,6*H,ctx);assert.equal(out.state.site.d.owner,'alder');assert.equal(out.state.site.d.intelHidden,true);assert.match(out.events.at(-1).text,/Defender wins/);assert.equal(out.state.orders.length,0);
});
for(const version of [16,17,18,19])test('map '+version+': waypoint 8 hexes accepted, 9+ rejected; server projection and execution use same second leg',()=>{
 const w=E.createWorld(0,1234,{},version,1500);w.raids={};const m=E.campaignMap(version),sites=m.sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.type!=='land'),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 const from=sites.find(s=>s.id==='sol0'),options=sites.filter(s=>w.site[s.id].owner==='sol'&&s.id!==from.id&&E.expeditionRoute(w,'sol',from.id,s.id));
 const mid=options.find(s=>sites.some(t=>G.paths(by,s.hex,8).dist.get(t.hex)===8));assert.ok(mid);
 const dist=G.paths(by,mid.hex).dist,near=sites.find(s=>dist.get(s.hex)===8),far=sites.find(s=>dist.get(s.hex)===9)||sites.find(s=>dist.get(s.hex)>8);
 assert.ok(near&&far);w.site[from.id].troops=1000;E.apply(w,'sol','TRANSFER',{from:from.id,to:mid.id,n:100},0);const first=w.orders.at(-1);
 assert.throws(()=>E.apply(w,'sol','WAYPOINT',{orderId:first.id,to:far.id},0),/outside movement/);
 E.apply(w,'sol','WAYPOINT',{orderId:first.id,to:near.id},0);
 const preview=E.view(w,'sol',0).orders.find(o=>o.id===first.id).waypointPreview;assert.ok(preview);assert.equal(preview.n,100);
 E.advance(w,first.end);const second=w.orders.find(o=>o.from===mid.id&&o.to===near.id);assert.ok(second);assert.equal(second.hexes.length-1,8);assert.equal(second.end,preview.end);
});
test('server forecasts include both red arrivals, but do not disclose the private waypoint or hidden orders to blue',()=>{
 const w=E.createWorld(0,1234,{},16,1500);w.raids={};const m=E.campaignMap(16),sites=m.sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.type!=='land'),by=Object.fromEntries(m.hexes.map(h=>[h.id,h]));
 const target=sites.find(s=>w.site[s.id].owner==='sol'&&s.type!=='town'&&s.type!=='watchtower'),mid=sites.find(s=>s.id!==target.id&&s.type!=='barbarian'&&G.symmetricPath(by,s.hex,target.hex,8));
 assert.ok(mid);w.site[target.id].owner=w.site[mid.id].owner='alder';w.site[target.id].troops=w.site[mid.id].troops=0;w.site[target.id].b.barracks=w.site[mid.id].b.barracks=0;
 balanceFood(E,w,'sol');balanceFood(E,w,'alder');w.realms.sol.research.warfare=18;
 const path=E.expeditionRoute(w,'alder',mid.id,target.id);assert.ok(path);
 w.orders.push(mk('red-direct','alder','transfer',mid.id,target.id,100,0,H),mk('red-queued','alder','transfer',target.id,mid.id,100,0,2*H),mk('blue','sol','march','sol0',target.id,11,0,3*H+Math.round(path.hours*H)));
 const before=E.view(w,'sol',0).orders.find(o=>o.id==='blue').forecast;
 E.apply(w,'alder','WAYPOINT',{orderId:'red-queued',to:target.id},0);
 const blue=E.view(w,'sol',0),f=blue.orders.find(o=>o.id==='blue').forecast;
 assert.ok(!blue.orders.some(o=>o.id==='red-queued'));assert.ok(!('defenders' in f));assert.ok(!('waypointPreview' in f));assert.notDeepEqual(f,before);
 w.intel.alder={blue:0}; // supply a detected real path for the projected attacker
 const blueOrder=w.orders.find(o=>o.id==='blue');blueOrder.hexes=[by[sites.find(s=>s.id==='sol0').hex].id,target.hex];blueOrder.legs=[{hex:target.hex,hours:blueOrder.end/H,arrivalHours:blueOrder.end/H}];blueOrder.points=[[0,0],[1,0]];
 const red=E.view(w,'alder',0),defense=red.orders.find(o=>o.id==='blue').forecast;assert.equal(defense.defenders,200);
 E.advance(w,blueOrder.end);const actual=w.realms.sol.reports.find(r=>r.battle?.site===target.id).battle;assert.deepEqual([actual.won,actual.as,actual.ds],[f.won,f.as,f.ds]);
});
