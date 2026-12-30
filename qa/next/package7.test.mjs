import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
import {ProjectionCache} from '../../multiplayer/sync.mjs';
const N=globalThis.KingdomsNext,G=globalThis.KingdomsV36,H=E.H;
function world(rule='next-1'){const w=E.createWorld(0,1234,{},rule==='next-1'?21:17,1500,rule);w.raids={};return w;}
function dispatch(w,n=17){E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n},w.processedThrough);return w.orders.at(-1);}
function undo(w,o,k='sol'){return E.apply(w,k,'CANCEL_MARCH',{orderId:o.id},w.processedThrough);}
const count=(w,k)=>E.economy(w,k).armyBaseFood;
test('Cancellation is owned, atomic, replay safe across reload, and preserves army total',()=>{
 const w=world(),start=count(w,'sol'),o=dispatch(w);
 assert.equal(o.undoUntil,60000);assert.equal(w.site.sol0.troops,233);assert.equal(count(w,'sol'),start);
 assert.throws(()=>undo(w,o,'mire'));
 const reloaded=JSON.parse(JSON.stringify(w));E.advance(reloaded,59999);undo(reloaded,o);
 assert.equal(reloaded.site.sol0.troops,250);assert.equal(reloaded.orders.length,0);assert.equal(count(reloaded,'sol'),start);
 const snapshot=structuredClone(reloaded);assert.throws(()=>undo(reloaded,o));assert.deepEqual(reloaded,snapshot);
 assert.equal(reloaded.realms.sol.reports[0].category,'military-order');
 assert.throws(()=>N.undo(reloaded,structuredClone(o),'sol',59999));assert.deepEqual(reloaded,snapshot);
});
test('Exactly 60 seconds is late even after Logistics or sabotage reschedules start',()=>{
 const w=world(),o=dispatch(w);w.realms.sol.innovations=500;
 E.advance(w,10000);E.apply(w,'sol','RESEARCH',{key:'logistics'},10000);
 assert.equal(o.start,10000);assert.equal(o.undoUntil,60000);
 E.advance(w,20000);G.sabotageMarch(o,20000,'mire',w.realms.mire,o.n*1.5);
 assert.equal(o.start,20000);assert.equal(o.undoUntil,60000);
 E.advance(w,60000);assert.throws(()=>undo(w,o));assert.equal(w.site.sol0.troops,233);assert.ok(w.orders.includes(o));
});
test('Sabotage refund and detection cancellation occur once, and the queued waypoint is removed',()=>{
 const w=world(),o=dispatch(w,20);
 E.apply(w,'sol','WAYPOINT',{orderId:o.id,to:'sol0'},0);
 const gold=w.realms.mire.gold;
 G.sabotageMarch(o,0,'mire',w.realms.mire,30);w.intel.mire??={};w.intel.mire[o.id]=0;
 w.intel.frost??={};w.intel.frost[o.id]=0;
 assert.equal(w.realms.mire.gold,gold-30);
 undo(w,o);assert.equal(w.realms.mire.gold,gold);assert.equal(w.site.sol0.troops,250);assert.equal(w.orders.length,0);
 assert.equal(w.intel.mire[o.id],undefined);assert.equal(w.intel.frost[o.id],undefined);assert.match(w.realms.frost.reports[0].msg,/cancelled/);
 assert.throws(()=>undo(w,o));assert.equal(w.realms.mire.gold,gold);
 E.advance(w,24*H);assert.equal(w.orders.length,0);
});
test('Origin lost and regained invalidates grace; after the deadline the waypoint continues with no new undo',()=>{
 const w=world(),o=dispatch(w);
 w.site.sol0.owner='mire';assert.throws(()=>undo(w,o));
 N.closeUndoAt(w,'sol0','sol');w.site.sol0.owner='sol';assert.throws(()=>undo(w,o));
 E.apply(w,'sol','WAYPOINT',{orderId:o.id,to:'sol0'},0);
 E.advance(w,o.end);const second=w.orders.find(x=>x.type==='transfer');
 assert.ok(second);assert.equal(second.to,'sol0');assert.equal(second.undoUntil,undefined);assert.throws(()=>undo(w,second));
});
test('A resolved order, a return march, classic or a completed campaign cannot be undone',()=>{
 const w=world(),o=dispatch(w);const oldEnd=o.end;
 E.advance(w,oldEnd);assert.throws(()=>undo(w,o));assert.equal(w.orders.length,0);
 const classic=world('classic'),legacy=dispatch(classic);assert.throws(()=>undo(classic,legacy));
 const next=world(),pending=dispatch(next);pending.type='return';assert.throws(()=>undo(next,pending));pending.type='transfer';next.victory={winners:['sol']};assert.throws(()=>undo(next,pending));
});
test('Cold projection IDs and duplicate command references cannot restore the same garrison twice',()=>{
 const w=world(),o=dispatch(w),ids=new Map(),storage={load:k=>ids.get(k),save:(k,v)=>ids.set(k,v)};
 let seq=0,make=()=>String(++seq),c=new ProjectionCache(make,storage),view=c.current(w,'sol',0,E.view).state;
 const privateId=view.orders.find(x=>x.type==='transfer').id;
 c=new ProjectionCache(make,storage);assert.equal(c.resolveOrder('sol',privateId),o.id);assert.equal(c.resolveOrder('mire',privateId),null);
 undo(w,{id:c.resolveOrder('sol',privateId)});c.current(w,'sol',0,E.view);
 assert.throws(()=>undo(w,{id:c.resolveOrder('sol',privateId)}));assert.equal(w.site.sol0.troops,250);
});
test('Hidden hostile forecast unavailable during grace; projection cache updates at expiry',()=>{
 const w=world(),initial=E.view(w,'sol',0),target=Object.keys(initial.site).find(id=>initial.site[id].owner==='mire'&&initial.site[id].intelHidden);
 assert.ok(target);
 const o=dispatch(w);o.type='march';o.to=target; // synthetic remote target isolates projection gating
 w.revision++;
 let c=new ProjectionCache(),a=c.current(w,'sol',0,E.view);
 assert.equal(a.state.orders[0].forecast,undefined);
 let b=c.current(w,'sol',60000,E.view);assert.notEqual(a.token,b.token);assert.equal(b.state.orders[0].forecast.kind,'battle');
});
test('An actual capture closes the window on the departing army',()=>{
 const w=world(),o=dispatch(w);
 w.site.sol1.owner='mire';
 const from=o.hexes.at(-1),to=o.hexes[0],start=o.points.at(-1),end=o.points[0];
 w.orders.push({id:'capture',owner:'mire',type:'march',from:'sol1',to:'sol0',n:10000,start:0,end:1000,hexes:[from,to],points:[start,end],legs:[{hex:to,hours:1000/H,arrivalHours:1000/H}]});
 E.advance(w,1000);assert.equal(w.site.sol0.owner,'mire');assert.equal(o.undoUntil,undefined);
 assert.ok(w.orders.includes(o));assert.throws(()=>undo(w,o));
});
test('Mid-path combat closes the victor’s window before original sixty-second deadline',()=>{
 const w=world(),o=dispatch(w,200);
 o.type='march';w.site.sol1.owner='mire';w.site.sol1.troops=100;
 const a=o.hexes[0],b=o.hexes.at(-1),p=o.points[0],q=o.points.at(-1);
 o.hexes=[a,b];o.points=[p,q];o.end=20000;o.legs=[{hex:b,hours:20000/H,arrivalHours:20000/H}];
 w.orders.push({id:'opposing',owner:'mire',type:'march',from:'sol1',to:'sol0',n:50,start:0,end:20000,undoUntil:60000,hexes:[b,a],points:[q,p],legs:[{hex:a,hours:20000/H,arrivalHours:20000/H}]});
 E.advance(w,10000);
 assert.ok(w.orders.includes(o));assert.equal(w.orders.some(x=>x.id==='opposing'),false);assert.equal(o.undoUntil,undefined);assert.throws(()=>undo(w,o));assert.ok(o.n<200);
});
test('A later queued waypoint has its own immutable minute without reopening the original march',()=>{
 const w=world(),o=dispatch(w);
 E.advance(w,120000);E.apply(w,'sol','WAYPOINT',{orderId:o.id,to:'sol0'},120000);
 assert.equal(o.waypointUndoUntil,180000);assert.equal(o.undoUntil,60000);
 E.advance(w,150000);E.apply(w,'sol','WAYPOINT',{orderId:o.id,to:'sol0'},150000);assert.equal(o.waypointUndoUntil,180000);
 assert.throws(()=>undo(w,o));
 assert.throws(()=>E.apply(w,'mire','CANCEL_WAYPOINT',{orderId:o.id},150000));
 E.advance(w,179999);E.apply(w,'sol','CANCEL_WAYPOINT',{orderId:o.id},179999);assert.equal(o.waypoint,undefined);assert.ok(w.orders.includes(o));assert.equal(w.site.sol0.troops,233);
 assert.throws(()=>E.apply(w,'sol','CANCEL_WAYPOINT',{orderId:o.id},179999));
 E.apply(w,'sol','WAYPOINT',{orderId:o.id,to:'sol0'},179999);E.advance(w,239999);assert.throws(()=>E.apply(w,'sol','CANCEL_WAYPOINT',{orderId:o.id},239999));
});
test('Construction remains final; cancelling a military order never refunds a building',()=>{
 const w=world();E.apply(w,'sol','BUILD',{siteId:'sol0',building:'granary'},0);
 const o=w.orders.find(o=>o.type==='build'),gold=w.realms.sol.gold;
 assert.throws(()=>undo(w,o));assert.equal(w.realms.sol.gold,gold);assert.ok(w.orders.includes(o));
});
