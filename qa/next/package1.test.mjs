import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';

test('Package 1: new Warfare starts at zero on all next maps, classic remains unchanged',()=>{
 for (const [v,rule] of [[16,'classic'],[17,'classic'],[18,'classic'],[19,'classic'],[20,'next-1'],[21,'next-1'],[22,'next-1'],[23,'next-1']]){
  const w=E.createWorld(0,1234,{},v,1500,rule);
  for(const a of Object.values(w.realms))assert.equal(a.research.warfare,rule==='classic'?1:0);
  globalThis.KingdomsV36.migrateWorldInnovations(w);
  for(const a of Object.values(w.realms))assert.equal(a.research.warfare,rule==='classic'?1:0);
 }
});
test('Package 1: all eight next-map kingdoms use distinct, consistent colors',()=>{
 const palette=globalThis.KingdomsNext.palette, keys=Object.keys(palette);
 assert.equal(keys.length,8);assert.equal(new Set(Object.values(palette)).size,8);
 const rgb=hex=>hex.match(/\w\w/g).map(x=>parseInt(x,16));
 for(const a of keys)for(const b of keys)if(a!==b)
  assert.ok(Math.hypot(...rgb(palette[a]).map((v,i)=>v-rgb(palette[b])[i]))>65,a+' and '+b);
 for(const v of [20,21,22,23]) {
  const m=E.campaignMap(v);
  for(const k of m.playerKeys)assert.equal(m.colors[k],palette[k]);
 }
});
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const ui=readFileSync(new URL('../../game.js',import.meta.url),'utf8');
const body=(name,next)=>ui.slice(ui.indexOf('function '+name+'('),ui.indexOf('function '+next+'('));
test('Package 1: resource panel includes actual pasture count and chronological display is newest first',()=>{
 const ctx={own:()=>[{type:'farm'},{type:'farm'},{type:'mine'}],fmt:String,siteMiniArt:()=>'',esc:String,multiplayerRunning:true,state:{warChronicles:[{date:'2026-12-25',title:'old',paragraphs:[]},{date:'2026-12-29',title:'new',paragraphs:[]},{date:'2026-12-27',title:'middle',paragraphs:[]}]}};
 const counts=runInNewContext(body('realmResourceCounts','renderGameOverview')+'\nrealmResourceCounts()',ctx);
 assert.match(counts,/aria-label="Pastures: 2"><b>2<\/b>/);
 const html=runInNewContext(body('renderWarChronicles','renderGlobalStats')+'\nrenderWarChronicles()',ctx);
 assert.ok(html.indexOf('2026-12-29')<html.indexOf('2026-12-27')&&html.indexOf('2026-12-27')<html.indexOf('2026-12-25'));
 assert.equal(ctx.state.warChronicles[0].date,'2026-12-25');
});
test('Package 1: next Army layout and label preserve neutral combat value',()=>{
 const ctx={armyStat:(label,key,value)=>label+': '+value,fmt:String,sign:String,garrison:()=>400,KingdomsV36:globalThis.KingdomsV36,nextGame:()=>true,panel:(title,html)=>title+html,modernMap:()=>true,locations:()=>[],marches:()=>[],btn:()=>''};
 const e={food:100,consume:100,footmen:0,armyFood:40};
 const html=runInNewContext(body('armyPage','normalizeTransfer')+'\narmyPage(e,0)',{...ctx,e});
 assert.match(html,/Provisioning: Adequately provisioned/);
 assert.ok(html.indexOf('Armies in the field')<html.indexOf('Location garrisons'));
 assert.doesNotMatch(html,/transferForm|Transfer garrison/);
 assert.equal(ctx.KingdomsV36.provisioning(100,100).attack,0);
});
