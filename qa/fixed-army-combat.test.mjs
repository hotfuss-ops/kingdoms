import test from 'node:test';
import assert from 'node:assert/strict';
import '../map-v36.js';
const G=globalThis.KingdomsV36;
const reference=(a,d,ab,db,fort,tower)=>{
 let as=a,ds=d,rounds=0;
 const size=n=>Math.min(5,Math.ceil(n/100));
 const ap=Math.max(1,size(a)+ab-fort-Number(tower));
 const dp=Math.max(1,size(d)+db);
 while(as>0&&ds>0){as=Math.max(0,as-dp);rounds++;if(as){ds=Math.max(0,ds-ap);rounds++;}}
 return {won:as>0,al:a-as,dl:d-ds,as,ds,rounds};
};
test('Army Size rounds up at each hundred and caps at five',()=>{
 for(const [n,b] of [[0,0],[1,1],[100,1],[101,2],[400,4],[401,5],[500,5],[501,5],[10000,5]])assert.equal(G.armySize(n),b);
});
test('fixed-damage closed form matches a separate alternating-strike implementation',()=>{
 for(const a of [0,1,50,100,101,200,300,500,700])
 for(const d of [0,1,50,100,200,300,500])
 for(const ab of [-1,0,1,3,7])
 for(const db of [0,1,3])
 for(const fort of [0,1,2,8])
 for(const tower of [false,true]) assert.deepEqual(G.deterministicBattle(a,d,ab,db,fort,tower),reference(a,d,ab,db,fort,tower),JSON.stringify({a,d,ab,db,fort,tower}));
});
test('agreed equal-Warfare examples, fixed Army Size and fortification reduction',()=>{
 assert.equal(G.deterministicBattle(100,100,1,1).ds,2);
 for(const [fort,survivors] of [[0,300],[1,260],[2,200],[3,100]])assert.equal(G.deterministicBattle(500,300,1,1,fort).as,survivors);
 assert.deepEqual(G.deterministicBattle(500,300,1,1,0,true),G.deterministicBattle(500,300,1,1,1,false));
 assert.deepEqual(G.battleDamage(300,200,6,1,2),{armySizeA:3,armySizeD:2,armor:2,attDamage:7,defDamage:3});
 assert.equal(G.battleDamage(1,100,1,1,10).attDamage,1);
});
