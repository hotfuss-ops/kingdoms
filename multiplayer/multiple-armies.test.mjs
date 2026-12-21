import {balanceFood} from '../qa/fixture57.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as legacy from './engine.mjs';
import * as modern from './engine-v36.mjs';

for (const [name,engine,route] of [['legacy',legacy,legacy.route],['modern',modern,modern.expeditionRoute]]) {
 test(name+' allows several independent attacks at the same destination',()=>{
  const w=engine.createWorld(0,1234);w.raids={};
  // Isolated fixture: Sunfield has been lost, with two friendly towns in range.
  const to='sol1';w.site[to].owner='mire';w.site[to].troops=20;w.site[to].b.barracks=0;
  const second=name==='legacy'?'sol2':modern.campaignMap(w.mapVersion).sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.id!=='sol0'&&s.id!==to&&w.site[s.id].owner==='sol'&&s.type!=='land').map(s=>({id:s.id,r:route(w,'sol',s.id,to)})).find(x=>x.r)?.id;assert.ok(second);w.site.sol0.troops=110;w.site[second].troops=15;balanceFood(engine,w,'sol');
  assert.ok(route(w,'sol','sol0',to));assert.ok(route(w,'sol',second,to));
  engine.apply(w,'sol','ATTACK',{from:'sol0',to,n:80},0);
  engine.apply(w,'sol','ATTACK',{from:'sol0',to,n:30},0);
  assert.equal(w.site.sol0.troops,0);
  // A different order cannot spend troops that have already departed.
  assert.throws(()=>engine.apply(w,'sol','ATTACK',{from:'sol0',to,n:1},0),/Invalid troop order/);
  const firstEnd=w.orders[0].end,secondRoute=route(w,'sol',second,to),delay=Math.max(0,firstEnd-Math.round(secondRoute.hours*3600000)+1000);if(delay)engine.advance(w,delay);w.site[second].troops=15;engine.apply(w,'sol','ATTACK',{from:second,to,n:15},delay);
  const orders=w.orders.filter(o=>o.type==='march'&&o.to===to);
  assert.equal(w.site[second].troops,0);
  assert.deepEqual(orders.map(o=>o.n),[80,30,15]);
  assert.equal(new Set(orders.map(o=>o.id)).size,3);
  assert.equal(orders[0].end,orders[1].end);
  assert.ok(orders[2].end>orders[0].end);
  assert.deepEqual(engine.view(w,'sol',delay).orders.filter(o=>o.type==='march').map(o=>o.id),orders.map(o=>o.id));
  const saved=JSON.parse(JSON.stringify(w));
  const battle=globalThis.KingdomsV36.deterministicBattle(80,20,1,0);
  assert.ok(battle.won);
  engine.advance(w,orders[0].end);
  assert.equal(w.site[to].owner,'sol');
  assert.equal(w.site[to].troops,battle.as+30);
  assert.equal(w.orders.filter(o=>o.type==='march'&&o.to===to).length,1);
  engine.advance(w,orders[2].end);engine.advance(saved,orders[2].end);
  assert.equal(w.site[to].troops,battle.as+30+15);
  assert.equal(w.orders.filter(o=>o.type==='march'&&o.to===to).length,0);
  assert.equal(w.realms.sol.reports.filter(r=>r.battle?.site===to).length,1);
  assert.deepEqual(w,saved);
 });
 test(name+' follows up a failed attack with a second separately resolved battle',()=>{
  const w=engine.createWorld(0,1234);w.raids={};
  const to='sol1';w.site[to].owner='mire';w.site[to].troops=20;w.site[to].b.barracks=0;w.site.sol0.troops=100;balanceFood(engine,w,'sol');
  const first=globalThis.KingdomsV36.deterministicBattle(10,20,1,0);
  const second=globalThis.KingdomsV36.deterministicBattle(90,first.ds,1,0);
  assert.equal(first.won,false);assert.equal(second.won,true);
  engine.apply(w,'sol','ATTACK',{from:'sol0',to,n:10},0);
  engine.apply(w,'sol','ATTACK',{from:'sol0',to,n:90},0);
  engine.advance(w,w.orders[0].end);
  assert.equal(w.site[to].owner,'sol');
  assert.equal(w.site[to].troops,second.as);
  assert.equal(w.realms.sol.reports.filter(r=>r.battle?.site===to).length,2);
 });
}
