import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const N=globalThis.KingdomsNext,G=globalThis.KingdomsV36,H=E.H;
const ui=readFileSync(new URL('../../next-ui.js',import.meta.url),'utf8');
const game=readFileSync(new URL('../../game.js',import.meta.url),'utf8');
const slice=(s,name,next)=>s.slice(s.indexOf('function '+name+'('),s.indexOf('function '+next+'('));
test('Royal Chronicle: latest 24h only; orders excluded, alerts retained, battles separate',()=>{
 const now=30*H,report=(msg,t=now,rest={})=>({msg,t,...rest});
 const reports=[report('100 footmen dispatched to a town.'),report('20 troops reinforced home.'),report('2,000 footmen arrived at already controlled port.'),report('expired',now-24*H),report('future',now+1),report('Enemy army detected',now-2),report('Sabotage March',now-1),report('Victory',{},{battle:{}}),report('Battle',now-5,{battle:{}}),report('World event',now-3),report('custom order',now,{category:'military-order'})];
 const fn=runInNewContext(slice(ui,'nextRoyalEvents','nextChronicle')+'\nnextRoyalEvents',{H});
 assert.deepEqual(Array.from(fn(reports,now,false),r=>r.msg),['Sabotage March','Enemy army detected','World event']);
 assert.deepEqual(Array.from(fn(reports,now,true),r=>r.msg),['Battle']);
});
test('Sabotage: estimate agrees with actual remaining march; no change before confirmation',()=>{
 const o={type:'enemy',n:20,start:0,end:7*H,hexes:['a','b','c','d'],points:[[0,0],[1,0],[2,0],[3,0]],legs:[{hex:'b',hours:2,arrivalHours:2},{hex:'c',hours:3,arrivalHours:5},{hex:'d',hours:2,arrivalHours:7}]};
 const a={gold:50,council:{seats:{}}},old=structuredClone(o),p=N.sabotagePreview(o.end,3*H);
 assert.deepEqual(o,old);assert.equal(a.gold,50);assert.equal(p.newEnd,8*H);assert.equal(p.delay,H);
 G.sabotageMarch(o,3*H,'sol',a,30);assert.equal(o.end,p.newEnd);assert.equal(a.gold,20);assert.equal(o.points[0][0],1+1/3);
 assert.throws(()=>G.sabotageMarch(o,3*H,'sol',a,30),/already/);assert.equal(a.gold,20);
 assert.equal(N.sabotagePreview(3*H,3*H),null);
});
test('Upcoming battle: follow queued leg, no hidden local forecast, no battle gives dash',()=>{
 const o={id:'a',waypointPreview:{to:'destination',forecast:{kind:'battle'}}};
 const forecasts=new Map([['a',{kind:'reinforce'}]]);
 const ctx={multiplayerRunning:true,armyArrivalForecast:()=>({forecasts}),world:()=>0,state:{},esc:String,troopHidden:()=>true,byId:id=>({id})};
 const body=slice(ui,'nextWaypointForecast','incomeLines');
 const fn=runInNewContext(body+'\nmarchColumn',ctx);
 assert.match(fn(o),/View report/);assert.equal(fn({id:'a'}),'<span>-</span>');
 ctx.multiplayerRunning=false;forecasts.waypoints=new Map([['a',{id:'second',to:'x'}]]);forecasts.set('second',{kind:'battle'});
 assert.equal(fn(o),'<span>-</span>');ctx.troopHidden=()=>false;assert.match(fn(o),/View report/);
});
test('Report navigation: explicit battle hex, alert location, realm-wide capital fallback',()=>{
 const body=slice(game,'battleFactionSigil','battlePreviewCard')+ui.slice(ui.indexOf('function nextReport('),ui.indexOf('const undoPending'));
 const sites={a:{name:'Camp',type:'farm'},b:{name:'Open land',type:'land'},sol0:{name:'Capital',type:'town'}};
 let go=null,click=null;
 const nodes={reportTitle:{},reportBody:{querySelector:()=>({set onclick(fn){click=fn}})},battleModal:{classList:{toggle(){}},showModal(){}}};
 const ctx={nextGame:()=>true,kingdomSigilPath:()=>'',metricIcon:()=>'',fmt:String,regions:{sol:{name:'Solgard'},neutral:{name:'Neutral'}},reportVictor:()=>null,chronicleReference:r=>r.link||{},state:{orders:[],site:sites},byId:id=>sites[id],myRealm:'sol',esc:String,$:id=>nodes[id],closeReport(){},visitSite:id=>go=id,table:()=>'',sign:String};
 const fn=runInNewContext(body+'\nnextReport',ctx);
 fn({t:0,msg:'Alert',link:{site:'a'}});click();assert.equal(go,'a');
 fn({t:0,msg:'Realm alert'});assert.match(nodes.reportBody.innerHTML,/Go to capital on map/);click();assert.equal(go,'sol0');
 fn({t:0,msg:'Battle',battle:{site:'a',encounter:true,attacker:'Solgard',defender:'Neutral',a:100,d:20,as:90,ds:0,al:10,dl:20},link:{battleSite:'b'}});click();assert.equal(go,'b');
 assert.equal(N.encounterSite([{x:0,y:0,site:'a'},{x:10,y:0,site:'b'}],[8,0]),'b');
});
