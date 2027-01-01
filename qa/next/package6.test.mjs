import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const N=globalThis.KingdomsNext;
function world(){return E.createWorld(0,1234,{},21,1500,'next-1')}
function sites(w,type,owner){return E.campaignMap(w.mapVersion).sites.filter(s=>(w.layout[s.id]?.type??s.type)===type&&w.site[s.id].owner===owner)}
test('Farming +25 per pasture; Sea Trade level 2 contributes +6 to each of two differently specialized harbors',()=>{
 const w=world(),a=w.realms.sol,first=sites(w,'harbor','sol')[0],second=sites(w,'harbor','mire')[0];
 w.site[second.id].owner='sol';a.innovations=1000;
 for(const key of ['farming','seaTrade','seaTrade'])E.apply(w,'sol','RESEARCH',{key},0);
 E.apply(w,'sol','HARBOR_OUTPUT',{siteId:second.id,mode:'food'},0);
 const e=E.economy(w,'sol'),d=e.incomeBreakdown;
 assert.equal(e.food,84);assert.equal(d.food.Pastures,50);assert.equal(d.food['Farming innovation'],25);
 assert.equal(d.food['Food harbors'],3);assert.equal(d.food['Sea Trade innovation'],6);
 assert.equal(d.gold['Gold harbors'],3);assert.equal(d.gold['Sea Trade innovation'],6);
 assert.equal(N.harborMode(w.site[first.id]),'gold');assert.equal(N.harborMode(w.site[second.id]),'food');
 const loaded=JSON.parse(JSON.stringify(w)),snap=E.view(loaded,'sol',0);
 assert.equal(snap.research.farming,1);assert.equal(snap.site[second.id].harborMode,'food');assert.deepEqual(snap.income,e);
 assert.equal(E.view(loaded,'mire',0).site[second.id].harborMode,undefined);
});
test('Harbor switches are owner-only, type checked, validated and next-only',()=>{
 const w=world(),h=sites(w,'harbor','sol')[0],m=sites(w,'mine','sol')[0];
 assert.throws(()=>E.apply(w,'mire','HARBOR_OUTPUT',{siteId:h.id,mode:'food'},0));
 assert.throws(()=>E.apply(w,'sol','HARBOR_OUTPUT',{siteId:m.id,mode:'food'},0));
 assert.throws(()=>E.apply(w,'sol','HARBOR_OUTPUT',{siteId:h.id,mode:'both'},0));
 E.apply(w,'sol','HARBOR_OUTPUT',{siteId:h.id,mode:'food'},0);
 assert.equal(E.economy(w,'sol').food,53);
 E.apply(w,'sol','HARBOR_OUTPUT',{siteId:h.id,mode:'gold'},0);
 assert.equal(E.economy(w,'sol').food,50);
 const classic=E.createWorld(0,1234,{},17,1500),old=sites(classic,'harbor','sol')[0];
 assert.throws(()=>E.apply(classic,'sol','HARBOR_OUTPUT',{siteId:old.id,mode:'food'},0));
 assert.throws(()=>E.apply(classic,'sol','RESEARCH',{key:'farming'},0));
});
test('All breakdown sources sum to the actual economy, including council and provisioning',()=>{
 const w=world(),a=w.realms.sol,h=sites(w,'harbor','sol')[0];
 Object.assign(a.research,{farming:3,seaTrade:2,mining:1,forestry:2,provisioning:1});
 Object.assign(a.council.seats,{treasurer:'aldric',steward:'elara',loremaster:'mira'});
 E.apply(w,'sol','HARBOR_OUTPUT',{siteId:h.id,mode:'food'},0);
 E.apply(w,'sol','PROVISION_ARMY',{level:3},0);
 const e=E.economy(w,'sol'),d=e.incomeBreakdown,sum=(obj,omit)=>Object.entries(obj).filter(([k])=>!omit.includes(k)).reduce((n,[k,v])=>n+v,0);
 assert.equal(sum(d.gold,['Net gold']),e.gold-e.upkeep);
 assert.equal(sum(d.food,['Produced','Surplus / deficit','Base military demand','Extra provisioning']),e.food);
 assert.equal(sum(d.food,['Produced','Surplus / deficit']),e.food-e.consume);
 assert.equal(sum(d.innovations,['Knowledge']),e.innovations);
 assert.equal(e.consume,60);assert.equal(d.food['Extra provisioning'],-20);
 assert.equal(d.food['Royal Steward'],(50+75+3+6+50)*.2);
 const js=readFileSync(new URL('../../next-ui.js',import.meta.url),'utf8'),fn=js.slice(js.indexOf('function incomeLines('),js.indexOf('function incomeDialog('));
 const result=runInNewContext(fn+'\nincomeLines("food")',{economy:()=>e,esc:String});
 assert.match(result,/Farming innovation <b>75/);assert.match(result,/Sea Trade innovation <b>6/);
});
