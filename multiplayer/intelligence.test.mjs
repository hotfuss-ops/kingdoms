import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from './engine-v36.mjs';
import * as L from './engine.mjs';
import {SITES,HEXES,REALMS,RULES} from './world-v30.mjs';
import {ProjectionCache} from './sync.mjs';
const G=globalThis.KingdomsV36;
test('intelligence is based on controlled locations, not pressure-painted land, and respects terrain',()=>{
 const x={a:{id:'a',site:'a',neighbors:['b']},b:{id:'b',site:'b',neighbors:['a','c']},c:{id:'c',site:'c',neighbors:['b','d']},d:{id:'d',site:'d',neighbors:['c','e']},e:{id:'e',site:'e',neighbors:['d']}};
 const sites={a:{type:'town'},b:{type:'land'},c:{type:'land'},d:{type:'watchtower'},e:{type:'mine'}};
 const state={a:{owner:'sol'},b:{owner:'sol'},c:{owner:'sol'},d:{owner:'alder'},e:{owner:'alder'}};
 const travel=h=>h.id==='c'?3:2;
 const reach=()=>G.intelligenceReach(x,state,'sol',6,travel,sites);
 assert.equal(reach().get('b'),2);assert.equal(reach().get('c'),5);assert.equal(reach().has('d'),false);
 state.d.owner='sol';assert.equal(reach().get('d'),0);assert.equal(reach().get('e'),2);
 state.d.owner='alder';assert.equal(reach().has('e'),false);
});
for(const version of [1,2,16,17,18,19])test('player garrison visibility, capture/loss, and private fields: map '+version,()=>{
 const engine=version===1?L:E,w=version===1?L.createWorld(0,1234):E.createWorld(0,1234,{},version);
 const map=version===1?{sites:SITES,hexes:HEXES,playerKeys:REALMS,rules:RULES}:E.campaignMap(version);
 const sites=map.sites.map(s=>({...s,...w.layout?.[s.id]})),by=Object.fromEntries(sites.map(s=>[s.id,s])),hex=Object.fromEntries(map.hexes.map(h=>[h.id,h]));
 const named=sites.filter(s=>s.type!=='land'),target=named.find(s=>s.type==='town'&&w.site[s.id].owner==='alder');
 assert.ok(target);
 // Synthetic ownership changes are only in the isolated in-memory world.
 // Make the target hidden even if all the nearby open land is painted Solgard.
 for(const s of sites)if(w.site[s.id].owner==='sol'&&s.type!=='land')w.site[s.id].owner='alder';
 for(const s of sites)if(s.type==='land')w.site[s.id].owner='sol';
 w.site[target.id].troops=137;w.site[target.id].b.fortification=4;
 const first=engine.view(w,'sol',0);
 assert.equal(first.site[target.id].intelHidden,true);assert.equal(first.site[target.id].publicTroops,undefined);
 const origin=named.find(s=>s.id!==target.id&&G.paths(hex,target.hex,3).dist.has(s.hex));
 assert.ok(origin,'nearby controlled location fixture');
 // Boost intelligence enough for all terrain along a short path, then capture.
 w.realms.sol.research.intelligence=10;w.site[origin.id].owner='sol';w.revision++;
 let q=0;const cache=new ProjectionCache(()=>String(++q));
 let visible=cache.current(w,'sol',0,engine.view).state;const entry=visible.site[target.id];
 assert.equal(entry.publicTroops,137);assert.equal(entry.intelHidden,undefined);assert.equal(entry.b,undefined);assert.equal(entry.troops,undefined);
 assert.ok(!('realms' in visible));
 w.site[target.id].troops=0;w.revision++;visible=cache.current(w,'sol',0,engine.view).state;assert.equal(visible.site[target.id].publicTroops,0);
 w.site[origin.id].owner='alder';w.revision++;visible=cache.current(w,'sol',0,engine.view).state;
 assert.equal(visible.site[target.id].intelHidden,true);assert.equal(visible.site[target.id].publicTroops,undefined);
 assert.equal(w.site[target.id].b.fortification,4);
});
