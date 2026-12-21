import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,apply,economy,advance} from '../multiplayer/engine-v36.mjs';
const G=globalThis.KingdomsV36;
const H=3600000;
for(const mapVersion of [16,17,18,19])test('Grand Architect on map '+mapVersion,()=>{
 const fresh=()=>{const w=createWorld(0,1234,{},mapVersion);w.raids={};return w;};
 const w=fresh(),a=w.realms.sol,previousGold=a.gold;
 a.council={seats:{amb3:'aldric',spymaster:'elara'},partners:{amb3:'alder'},locks:{amb3:24*H,spymaster:24*H}};
 assert.equal(G.migrateCouncilWorld(w),true);
 assert.equal(G.migrateCouncilWorld(w),false);
 assert.deepEqual(a.council,{seats:{spymaster:'elara'},partners:{},locks:{spymaster:24*H}});
 assert.equal(a.gold,previousGold);
 assert.equal(economy(w,'sol').trade,0);
 apply(w,'sol','COUNCIL',{role:'architect',id:'aldric'},0);
 assert.equal(a.council.locks.architect,24*H);
 apply(w,'sol','BUILD',{siteId:'sol0',building:'fortification'},0);
 const project=w.orders.find(o=>o.type==='build');
 assert.equal(project.end,285*60000);
 assert.equal(a.gold,previousGold-G.cityDevelopmentCost(300,{barracks:1,academy:1,granary:1,tradepost:1}));
 assert.throws(()=>apply(w,'sol','COUNCIL',{role:'marshal',id:'aldric'},0),/locked/);
 const saved=JSON.parse(JSON.stringify(w));
 advance(saved,24*H);
 apply(saved,'sol','COUNCIL',{role:'architect',id:''},24*H);
 assert.equal(G.constructionMinutes(351,saved.realms.sol.council),351);
});
test('combat guide worked example matches the unchanged resolver',()=>{
 assert.deepEqual(G.deterministicBattle(300,200,1,1,0,true),{won:true,al:201,dl:200,as:99,ds:0,rounds:134});
});
