import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
const G=globalThis.KingdomsV36,N=globalThis.KingdomsNext;
test('Relative damage, defender-first fractional resolution, fortification and cap',()=>{
 const damage=(a,d,ab=1,db=1,fort=0)=>G.battleDamage(a,d,ab,db,fort,false,true);
 assert.equal(damage(180,100).armySizeA,.8);assert.equal(damage(100,180).armySizeD,.8);
 assert.equal(damage(100,100).armySizeA,0);assert.equal(damage(900,100).armySizeA,2);assert.equal(damage(100,900).armySizeD,2);assert.equal(damage(300,100).armySizeA,2);assert.equal(G.battleDamage(900,100).armySizeA,5);
 assert.ok(Math.abs(damage(180,100,2,1,1).attDamage-1.8)<1e-12);
 assert.deepEqual(G.deterministicBattle(180,100,1,1,0,false,true),{won:true,al:56,dl:100,as:124,ds:0,rounds:112});
 assert.equal(G.deterministicBattle(100,100,1,1,0,false,true).won,false);
 assert.equal(G.deterministicBattle(100,0,0,0,0,false,true).as,100);
 assert.equal(G.battleDamage(180,100).armySizeA,2);
});
test('Fractional strikes match a direct alternating reference over a grid',()=>{
 for(let a=1;a<=80;a+=3)for(let d=1;d<=80;d+=4)for(const fort of [0,2]){
  const {attDamage,defDamage}=G.battleDamage(a,d,2,1,fort,false,true);
  let aa=a,dd=d,rounds=0;
  while(aa>1e-8&&dd>1e-8){aa-=defDamage;rounds++;if(aa<=1e-8)break;dd-=attDamage;rounds++;}
  const won=dd<=1e-8,al=won?Math.min(a-1,Math.round(a-aa+1e-8)):a,dl=won?d:Math.min(d-1,Math.round(d-dd+1e-8));
  assert.deepEqual(G.deterministicBattle(a,d,2,1,fort,false,true),{won,al,dl,as:a-al,ds:d-dl,rounds});
 }
});
test('next server review, forecast and result use same fractional model',()=>{
 const w=E.createWorld(1234,1234,{},21,1500,'next-1');w.raids={};
 const dest=w.site.sol1;dest.owner='mire';dest.troops=38;dest.b.barracks=0;dest.b.fortification=1;
 w.realms.sol.research.warfare=2;w.realms.mire.research.warfare=2;
 E.apply(w,'sol','ATTACK',{from:'sol0',to:'sol1',n:101},1234);
 const o=w.orders[0],forecast=E.view(w,'sol',1234).orders.find(x=>x.id===o.id).forecast;
 E.advance(w,o.end);const b=w.realms.sol.reports.find(r=>r.battle).battle;
 const model=G.deterministicBattle(b.a,b.d,b.review.att.total,b.review.def.total,b.review.fort,b.review.tower,true);
 assert.equal(b.as,model.as);assert.equal(b.ds,model.ds);assert.equal(b.as,forecast.as);assert.equal(b.ds,forecast.ds);
 assert.equal(b.review.armySizeA,101/38-1);
});
