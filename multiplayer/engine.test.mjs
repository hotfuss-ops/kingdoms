import assert from 'node:assert/strict';
import {createWorld,advance,apply,view,economy,H,route,detectionHours} from './engine.mjs';
import {SITES,REALMS} from './world-v30.mjs';
const world=createWorld(0,1234);
assert.equal(Object.keys(world.site).length,912);
for(const realm of REALMS){
 const towns=SITES.filter(s=>s.type==='town'&&world.site[s.id].owner===realm);
 assert.equal(towns.length,3);
 assert.equal(towns.reduce((n,s)=>n+world.site[s.id].pop,0),5000);
 assert.equal(world.realms[realm].gold,1000);
 assert.ok(economy(world,realm).food>=0);
}
apply(world,'sol','BUILD',{siteId:'sol0',building:'granary'},0);
assert.equal(world.realms.sol.gold,579);
assert.equal(world.realms.alder.gold,1000);
assert.throws(()=>apply(world,'alder','BUILD',{siteId:'sol0',building:'granary'},0));
assert.throws(()=>apply(world,'sol','FAST_FORWARD',{hours:24},0));
assert.throws(()=>apply(world,'sol','BUILD',{siteId:'sol0',building:'academy'},0));
advance(world,5*H);
assert.equal(world.site.sol0.b.granary,1);
advance(world,6*H);
assert.equal(world.site.sol0.b.granary,2);
assert.equal(world.site.alder0.b.granary,1);
const rival=view(world,'alder',6*H);
assert.ok(!('troops' in rival.site.sol0));
assert.ok(!('b' in rival.site.sol0));
assert.equal(rival.realm,'alder');
assert.ok(!('realms' in rival));
assert.ok(!rival.orders.some(o=>o.type==='build'&&o.owner==='sol'));
const saved=JSON.parse(JSON.stringify(world));
advance(world,72*H);advance(saved,72*H);
assert.deepEqual(world,saved);
const w=createWorld(0,5),from='sol0',dest=SITES.find(s=>s.r==='sol'&&s.type==='town'&&s.id!==from&&route(w,'sol',from,s.id));
assert.ok(dest);
const starting=w.site[from].troops;
apply(w,'sol','TRANSFER',{from,to:dest.id,n:10},0);
assert.equal(w.site[from].troops,starting-10);
const o=w.orders.find(o=>o.type==='transfer');
assert.equal(o.owner,'sol');assert.ok(o.end>0);
advance(w,o.end);
assert.ok(!w.orders.some(x=>x.id===o.id));
assert.ok(w.site[dest.id].troops>=10);
console.log('Multiplayer engine regression tests passed');

import {createWorld as createModern,advance as advanceModern,apply as applyModern,economy as economyModern,H as modernHour,detectionHours as detectionModern} from './engine-v36.mjs';
import {SITES as MODERN_SITES,REALMS as MODERN_REALMS} from './world-v36.mjs';
const growthModel=globalThis.KingdomsV36;
for(const [food,expected] of [[0,0],[5,0],[10,4],[11,5],[15,9],[20,14]])assert.equal(growthModel.populationGain(100,growthModel.foodGrowthRate(food,10,.04)),expected);
for(const seed of [1,12345,987654]){
 const w=createModern(0,seed);
 for(const k of MODERN_REALMS){
  const towns=MODERN_SITES.filter(s=>(w.layout?.[s.id]?.type??s.type)==='town'&&w.site[s.id].owner===k),before=towns.reduce((n,s)=>n+w.site[s.id].pop,0),income=economyModern(w,k);
  assert.equal(before,5000);assert.equal(income.food,600);assert.equal(income.consume,540);assert.equal(income.armyFood,40);
  assert.equal(income.pop,Object.values(income.growth).reduce((a,b)=>a+b,0));
  const entries=towns.map(s=>[s.id,w.site[s.id].pop,w.site[s.id].b.granary]);
  const oldGrowth=growthModel.growthByTown(entries,income.food,income.consume,.04);
  const plan=growthModel.cityGrowthPlan(entries,income.food,income.consume,.04);
  assert.equal(income.pop,Object.values(oldGrowth).reduce((a,b)=>a+b,0));
  assert.deepEqual(income.growth,plan.growth);assert.deepEqual(income.growthRates,plan.rates);
  w.realms[k].food=100000;
 }
 advanceModern(w,modernHour);
 for(const k of MODERN_REALMS){assert.equal(w.realms[k].food,0);const income=economyModern(w,k);assert.equal(income.food,600);assert.equal(income.pop,Object.values(income.growth).reduce((a,b)=>a+b,0));const towns=MODERN_SITES.filter(s=>(w.layout?.[s.id]?.type??s.type)==='town'&&w.site[s.id].owner===k);assert.equal(towns.reduce((n,s)=>n+w.site[s.id].pop,0),5000);}
 advanceModern(w,23*modernHour);
 for(const k of MODERN_REALMS){const towns=MODERN_SITES.filter(s=>(w.layout?.[s.id]?.type??s.type)==='town'&&w.site[s.id].owner===k);assert.equal(towns.reduce((n,s)=>n+w.site[s.id].pop,0),5000);}
 advanceModern(w,24*modernHour-1);const expected=Object.fromEntries(MODERN_REALMS.map(k=>[k,economyModern(w,k).pop]));advanceModern(w,24*modernHour);
 for(const k of MODERN_REALMS){const towns=MODERN_SITES.filter(s=>(w.layout?.[s.id]?.type??s.type)==='town'&&w.site[s.id].owner===k);const p=towns.reduce((n,s)=>n+w.site[s.id].pop,0);assert.equal(p,5000+expected[k]);}
}
console.log('V45 food and growth regression tests passed');

for(const [create,act] of [[createWorld,apply],[createModern,applyModern]]){
 for(const [population,cap] of [[100,1],[500,2],[1000,3],[1800,4],[3000,5],[5000,6],[8000,7]]){
  const w=create(0,123);w.realms.sol.gold=10000;const city=w.site.sol0;city.pop=population;city.b.barracks=cap-1;
  act(w,'sol','BUILD',{siteId:'sol0',building:'barracks'},0);
  const x=create(0,123);x.site.sol0.pop=population;x.site.sol0.b.barracks=cap;
  assert.throws(()=>act(x,'sol','BUILD',{siteId:'sol0',building:'barracks'},0),/maximum level/);
 }
}
console.log('Daily settlement growth and city building caps regression tests passed');

for(const [create,advanceGame,gameSites,realms,hour] of [[createWorld,advance,SITES,REALMS,H],[createModern,advanceModern,MODERN_SITES,MODERN_REALMS,modernHour]]){
 const w=create(0,1234),regions=[...new Set(gameSites.map(s=>s.r))],towns=k=>gameSites.filter(s=>(w.layout?.[s.id]?.r??s.r)===k&&(w.layout?.[s.id]?.type??s.type)==='town'),populations=k=>towns(k).map(s=>w.site[s.id].pop).sort((a,b)=>a-b);
 const initial=Object.fromEntries(regions.map(k=>[k,populations(k)]));
 for(const k of regions){if(realms.includes(k))assert.deepEqual(initial[k],[1000,1500,2500]);else if(w.seedSettings){assert.ok(initial[k].length>=1&&initial[k].length<=3);assert.equal(initial[k].reduce((a,b)=>a+b,0),1300);}else assert.deepEqual(initial[k],[150,400,750]);}
 advanceGame(w,23*hour);
 for(const k of regions.filter(k=>!realms.includes(k)))assert.deepEqual(populations(k),initial[k]);
 advanceGame(w,24*hour);
 for(const k of regions.filter(k=>!realms.includes(k)))assert.deepEqual(populations(k),initial[k].map(p=>p+growthModel.neutralGain(p,.04,.1)));
 const x=create(0,1234),captured=gameSites.find(s=>(x.layout?.[s.id]?.type??s.type)==='town'&&!realms.includes(x.layout?.[s.id]?.r??s.r));
 x.site[captured.id].owner='sol';const p=x.site[captured.id].pop;advanceGame(x,24*hour-1);const inc=(create===createWorld?economy:economyModern)(x,'sol').growth[captured.id];advanceGame(x,24*hour);assert.equal(x.site[captured.id].pop,p+inc);
}
for(const [p0,expected] of [[100,85],[200,73],[1000,43],[1500,36],[2500,26]]){let p=p0,d=0;while(p<10000){p+=growthModel.populationGain(p,.055);d++;}assert.equal(d,expected);}
console.log('V44 campaign settlement seeds, neutral daily growth, conquest and progression tests passed');

// Both authoritative multiplayer engines charge the same progressive research costs.
for(const [create,command] of [[createWorld,apply],[createModern,applyModern]]){
 const w=create(0,1234),realm=w.realms.sol;
 for(const cost of [100,234,410,640,936,1315,1795,2400,3160,4108]){
  realm.innovations=cost-1;
  assert.throws(()=>command(w,'sol','RESEARCH',{key:'mining'},0));
  realm.innovations=cost;
  command(w,'sol','RESEARCH',{key:'mining'},0);
  assert.equal(realm.innovations,0);
 }
 assert.equal(realm.research.mining,10);
}

// V50 linear specialized research: both engines, including council and building sources.
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
for(const [create,read,detect] of [[createWorld,economy,detectionHours],[createModern,economyModern,detectionModern]]){
 const w=create(0,1234),q=w.realms.sol.research;
 const base=read(w,'sol'),warning=detect(w,'sol');
 q.mining=2;q.seaTrade=3;q.forestry=4;q.provisioning=2;q.intelligence=2;
 const effective=(create===createWorld?SITES:MODERN_SITES).map(s=>({...s,...w.layout?.[s.id]}));const count=t=>effective.filter(s=>s.type===t&&w.site[s.id].owner==='sol').length;let e=read(w,'sol');near(e.gold,base.gold+6*count('mine')+9*count('harbor')+12*count('forest'));near(e.food,base.food+100);near(detect(w,'sol'),warning*1.2);assert.equal(e.goldResearch,6*count('mine')+9*count('harbor')+12*count('forest'));assert.equal(e.foodResearch,100);for(const type of ['mine','forest','harbor']){const captured=effective.find(s=>s.type===type&&w.site[s.id].owner!=='sol');if(!captured)continue;const prior=read(w,'sol').goldResearch,owner=w.site[captured.id].owner;w.site[captured.id].owner='sol';assert.equal(read(w,'sol').goldResearch-prior,{mine:6,harbor:9,forest:12}[type]);w.site[captured.id].owner=owner;assert.equal(read(w,'sol').goldResearch,prior);}
 assert.equal(e.upkeep,base.upkeep);assert.equal(e.consume,base.consume);assert.equal(e.innovations,base.innovations);assert.equal(e.footmen,base.footmen);
 q.mining=0;q.seaTrade=0;q.forestry=0;q.provisioning=0;q.intelligence=0;q.prosperity=10;
 e=read(w,'sol');assert.equal(e.pop,base.pop);
 w.realms.sol.council.seats.steward='aldric';assert.ok(read(w,'sol').pop>base.pop);
}

// V45: linear output, no upkeep, progressive gold and construction time, retired guild.
for(const [create,command,read,detect,step,hour] of [[createWorld,apply,economy,detectionHours,advance,H],[createModern,applyModern,economyModern,detectionModern,advanceModern,modernHour]]){
 const w=create(0,1234);w.raids={};const city=w.site.sol0;city.pop=10000;
 Object.assign(city.b,{barracks:0,academy:0,granary:0,tradepost:0,spies:5});const base=read(w,'sol');
 assert.equal(base.upkeep,0);assert.equal(detect(w,'sol'),6);
 assert.throws(()=>command(w,'sol','BUILD',{siteId:'sol0',building:'spies'},0));
 for(let level=1;level<=6;level++){
  Object.assign(city.b,{barracks:level,academy:level,granary:level,tradepost:level});const e=read(w,'sol');
  assert.equal(e.footmen-base.footmen,5*level);assert.equal(e.innovations-base.innovations,10*level);assert.equal(e.food-base.food,50*level);assert.equal(e.gold-base.gold,7*level);assert.equal(e.upkeep,0);
  const x=create(0,1234);x.raids={};x.site.sol0.pop=10000;x.site.sol0.b.barracks=level-1;x.realms.sol.gold=10000;
  command(x,'sol','BUILD',{siteId:'sol0',building:'barracks'},0);
  assert.equal(x.realms.sol.gold,10000-Math.round((300+51*(level-1)**2)*(100+5*(level+2))/100));const order=x.orders.find(o=>o.type==='build');assert.equal(order.end,(300+51*(level-1)**2)*hour/60);
  step(x,order.end-1);assert.equal(x.site.sol0.b.barracks,level-1);step(x,order.end);assert.equal(x.site.sol0.b.barracks,level);
 }
}
console.log('V45 linear buildings and construction costs passed');

 // Council bonuses, retired ambassadors, Architect construction time, and persisted locks.
 for(const [create,command,read,detect,step,hour,sites] of [[createWorld,apply,economy,detectionHours,advance,H,SITES],[createModern,applyModern,economyModern,detectionModern,advanceModern,modernHour,MODERN_SITES]]){
  const fresh=()=>{const w=create(0,1234);w.raids={};return w;},a=fresh(),r=a.realms.sol,base=read(a,'sol');
  assert.equal(r.innovations,100);command(a,'sol','RESEARCH',{key:'mining'},0);assert.equal(r.innovations,0);
  command(a,'sol','COUNCIL',{role:'treasurer',id:'aldric'},0);near(read(a,'sol').gold,(base.gold+3*base.mines)*1.1);
  command(a,'sol','COUNCIL',{role:'steward',id:'elara'},0);near(read(a,'sol').food,base.food*1.2);
  assert.throws(()=>command(a,'sol','COUNCIL',{role:'provisioner',id:'aldric'},0));
  for(const payload of [{role:'treasurer',id:''},{role:'treasurer',id:'elara'},{role:'marshal',id:'aldric'}])assert.throws(()=>command(a,'sol','COUNCIL',payload,0),/locked/);
  const saved=JSON.parse(JSON.stringify(a));step(saved,24*hour-1);assert.throws(()=>command(saved,'sol','COUNCIL',{role:'marshal',id:'aldric'},24*hour-1),/locked/);
  step(saved,24*hour);command(saved,'sol','COUNCIL',{role:'marshal',id:'aldric'},24*hour);assert.equal(saved.realms.sol.council.seats.marshal,'aldric');assert.equal(saved.realms.sol.council.locks.marshal,48*hour);
  const b=fresh();command(b,'sol','COUNCIL',{role:'loremaster',id:'aldric'},0);near(read(b,'sol').innovations,base.innovations*1.25);
  command(b,'sol','COUNCIL',{role:'spymaster',id:'elara'},0);near(detect(b,'sol'),8.4);b.realms.sol.research.intelligence=1;near(detect(b,'sol'),9.24);
  const x=fresh(),y=fresh();
  assert.throws(()=>command(x,'sol','PARTNER',{role:'amb1',partner:'alder'},0),/Unsupported/);
  assert.throws(()=>command(x,'sol','COUNCIL',{role:'amb1',id:'aldric'},0),/Invalid council/);
  x.realms.sol.council={seats:{amb1:'aldric',treasurer:'elara'},partners:{amb1:'alder'},locks:{amb1:24*hour,treasurer:24*hour}};
  assert.equal(growthModel.migrateCouncilWorld(x),true);
  assert.equal(growthModel.migrateCouncilWorld(x),false);
  assert.deepEqual(x.realms.sol.council,{seats:{treasurer:'elara'},partners:{},locks:{treasurer:24*hour}});
  assert.equal(read(x,'sol').trade,0);
  command(x,'sol','COUNCIL',{role:'architect',id:'aldric'},0);
  assert.throws(()=>command(x,'sol','COUNCIL',{role:'architect',id:''},0),/locked/);
  command(y,'sol','COUNCIL',{role:'treasurer',id:'elara'},0);
  command(x,'sol','BUILD',{siteId:'sol0',building:'barracks'},0);
  command(y,'sol','BUILD',{siteId:'sol0',building:'barracks'},0);
  const xBuild=x.orders.find(o=>o.type==='build'),yBuild=y.orders.find(o=>o.type==='build');
  assert.equal(xBuild.end,Math.round(yBuild.end/60000*.95)*60000);
  assert.equal(x.realms.sol.gold,y.realms.sol.gold);
  assert.equal(growthModel.constructionMinutes(300,x.realms.sol.council),285);
  assert.equal(growthModel.constructionMinutes(300,{}),300);
  const z=fresh();command(z,'sol','BUILD',{siteId:'sol0',building:'barracks'},0);
  const previousEnd=z.orders.find(o=>o.type==='build').end;
  command(z,'sol','COUNCIL',{role:'architect',id:'aldric'},0);
  assert.equal(z.orders.find(o=>o.type==='build').end,previousEnd);
  const old=fresh();old.realms.sol.council={seats:{provisioner:'aldric',marshal:'elara'},partners:{}};growthModel.foodWorld(old);assert.equal(old.realms.sol.council.seats.provisioner,undefined);assert.equal(old.realms.sol.council.seats.marshal,'elara');assert.equal(old.realms.sol.innovations,100);
  command(old,'sol','COUNCIL',{role:'loremaster',id:'aldric'},0);assert.equal(old.realms.sol.council.seats.loremaster,'aldric');
 }
 console.log('Council, research, architect and persisted appointment lock regressions passed');


 // V48: exact neutral site counts, fixed resource defenders, independent camps.
 for(let count=1;count<=3;count++)for(let seed=1;seed<=10;seed++){
  const world=createModern(0,seed,{neutralSettlementsMin:count,neutralSettlementsMax:count,seedSiteDefense:35});
  const regions=[...new Set(MODERN_SITES.map(s=>s.r))].filter(k=>!MODERN_REALMS.includes(k));
  const effective=MODERN_SITES.map(s=>({...s,...world.layout[s.id]}));
  const resources=effective.filter(s=>regions.includes(s.r)&&['mine','harbor','forest'].includes(s.type));
  for(const k of regions){
   const sites=effective.filter(s=>s.r===k),towns=sites.filter(s=>s.type==='town'),camps=sites.filter(s=>s.type==='barbarian');
   assert.equal(towns.length,count);
   assert.equal(towns.reduce((n,s)=>n+world.site[s.id].pop,0),1300);
   assert.equal(resources.filter(s=>s.r===k).length,5-count);
   assert.equal(sites.filter(s=>s.type!=='land').length,6);
   assert.equal(camps.length,1);
   assert.equal(world.site[camps[0].id].troops,50);
   assert.equal(world.site[camps[0].id].pop,0);
  }
  for(const site of resources)assert.equal(world.site[site.id].troops,20);
  advanceModern(world,modernHour*4);
  for(const site of resources)assert.equal(world.site[site.id].troops,20);
 }
 console.log('V48 neutral territories, camps and static resource garrisons passed');

// V50 retirement/refund is durable and idempotent; all other research survives.
for(const [create,command,read] of [[createWorld,apply,economy],[createModern,applyModern,economyModern]]){
 const w=create(0,1234),r=w.realms.sol;delete r.research.mining;delete r.research.forestry;delete r.research.seaTrade;r.research.economy=3;r.research.warfare=2;r.innovations=17;
 assert.equal(growthModel.migrateWorldInnovations(w),true);assert.equal(r.innovations,761);assert.equal(r.research.economy,undefined);assert.equal(r.research.warfare,2);assert.equal(r.research.mining,0);assert.equal(r.research.forestry,0);assert.equal(r.research.seaTrade,0);
 const restored=JSON.parse(JSON.stringify(w));assert.equal(growthModel.migrateWorldInnovations(restored),false);assert.equal(restored.realms.sol.innovations,761);assert.throws(()=>command(w,'sol','RESEARCH',{key:'economy'},0));
 assert.equal(growthModel.combatAttack(3,null,100,100),3);assert.equal(growthModel.innovationMultiplier('logistics',3),1.15);assert.equal(growthModel.innovationMultiplier('intelligence',3),1.3);
}
console.log('V50 specialized income, linear bonuses and one-time Economy refund passed');

// V51: randomized resources; exactly four sites and equal opening gold, independent of composition.
const mixes=new Set();for(let i=1;i<=180;i++){
 const w=createModern(0,Math.imul(i,2654435761)>>>0),effective=MODERN_SITES.map(s=>({...s,...w.layout[s.id]})),byId=Object.fromEntries(effective.map(s=>[s.id,s]));
 for(const k of MODERN_REALMS){const own=effective.filter(s=>s.r===k),resources=own.filter(s=>['mine','forest','harbor'].includes(s.type));const n=t=>own.filter(s=>s.type===t).length;assert.equal(n('town'),3);assert.equal(n('farm'),2);assert.equal(n('watchtower'),3);assert.equal(resources.length,4);assert.equal(own.length,100);assert.equal(own.filter(s=>s.type!=='land').length,12);assert.ok(own.every(s=>!s.richMine));assert.equal(economyModern(w,k).gold,24);mixes.add(['mine','forest','harbor'].map(n).join(','));
 for(const r of resources){const old=w.site[r.id].owner;w.site[r.id].owner='mire';assert.equal(economyModern(w,k).gold,21);w.site[r.id].owner=old;}
 const saved=JSON.parse(JSON.stringify(w));assert.deepEqual(saved.layout,w.layout);
 }
}
assert.equal(mixes.size,15);console.log('V51 all 15 resource combinations, four sites, equal opening income and serialization passed');

// V52: population never directly creates gold; existing research and building income are preserved.
for(const [create,read,step] of [[createWorld,economy,advance],[createModern,economyModern,advanceModern]]){
 const w=create(0,1234);w.raids={};const before=read(w,'sol').gold;w.site.sol0.pop+=100000;assert.equal(read(w,'sol').gold,before);w.site.sol0.b.tradepost=3;assert.equal(read(w,'sol').gold,before+14);const stock=w.realms.sol.gold;step(w,3600000);assert.equal(w.realms.sol.gold,stock+before+14);
}
console.log('V52 population-independent gold and hourly credit passed');

// V53: one Trade Post per capital; no additional building in other locations.
for(const [create,read,sites] of [[createWorld,economy,SITES],[createModern,economyModern,MODERN_SITES]]){
 const w=create(0,1234);for(const k of ['sol','alder','frost']){assert.equal(w.site[k+'0'].b.tradepost,1);assert.equal(w.site[k+'0'].b.barracks,1);assert.equal(w.site[k+'0'].b.academy,1);assert.equal(w.site[k+'0'].b.granary,1);assert.equal(w.realms[k].gold,1000);assert.equal(w.realms[k].innovations,100);for(const s of sites.filter(s=>s.id!==k+'0'&&w.site[s.id].owner===k))assert.equal(w.site[s.id].b.tradepost,0);}
}
console.log('V53 capital Trade Posts and starting stocks passed');

// V54: starting treasury defaults migrate, but existing balances and custom defaults survive.
const oldTreasury=globalThis.KingdomsV36.populationRules({startGold:3220});assert.equal(oldTreasury.startGold,1000);assert.equal(globalThis.KingdomsV36.populationRules({startGold:2480,startTimber:740}).startGold,1000);assert.equal(globalThis.KingdomsV36.populationRules({startGold:1500}).startGold,1500);assert.equal(globalThis.KingdomsV36.populationRules({...oldTreasury,startGold:3220}).startGold,3220);
const existing=createModern(0,1234);existing.realms.sol.gold=4321;advanceModern(existing,0);assert.equal(existing.realms.sol.gold,4321);assert.equal(economyModern(existing,'sol').gold,24);

// V56: deterministic combat and Palace ownership, including existing saves.
const B56=globalThis.KingdomsV36.deterministicBattle;
for(const [a,d,wa,wd,as,ds] of [[100,100,1,1,0,2],[104,100,1,1,36,0],[105,100,1,1,37,0],[110,100,1,1,42,0],[200,100,1,1,132,0],[100,100,2,1,32,0],[1,0,1,1,1,0],[0,100,1,1,0,100]]){const r=B56(a,d,wa,wd);assert.equal(r.as,as);assert.equal(r.ds,ds);assert.equal(r.al+r.as,a);assert.equal(r.dl+r.ds,d);}
for(const [create,read,act] of [[createWorld,economy,apply],[createModern,economyModern,applyModern]]){const w=create(0,1234),e=read(w,'sol'),other=read(w,'alder');assert.throws(()=>act(w,'sol','BUILD',{siteId:'sol0',building:'palace'},0));w.site.sol0.owner='alder';assert.equal(read(w,'alder').gold,other.gold+5+7);assert.equal(read(w,'alder').food,other.food+200+50);assert.equal(read(w,'sol').gold,e.gold-12);assert.equal(read(w,'sol').food,e.food-250);}
console.log('V56 deterministic combat and Palace fixture passed');
