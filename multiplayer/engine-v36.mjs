import {RULES as baseRules,SITES as baseSites,HEXES as baseHexes,REALMS as baseRealms,REGIONS as baseRegions} from './world-v36.mjs';
import '../map-realm.js';
import '../map-symmetric.js';
import '../next-rules.js';
import '../circle-rules.js';
import '../next-maps.js';
const N=globalThis.KingdomsNext;
import '../global-stats.js';
const G=globalThis.KingdomsV36,M=globalThis.KingdomsCircles;
export const H=3600000;
const baseMap={rules:baseRules,sites:baseSites,hexes:baseHexes,playerKeys:baseRealms,regions:baseRegions};
export function campaignMap(v=2){if(v===2)return baseMap;const m=globalThis.KingdomsRealmAtlas?.[v];if(!m)throw Error('Unsupported campaign map');return m;}
const contexts=new Map([2,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32].map(v=>{const m=campaignMap(v);return [v,{m,S:Object.fromEntries(m.sites.map(s=>[s.id,s])),X:Object.fromEntries(m.hexes.map(h=>[h.id,h]))}];}));
let R,SITES,HEXES,REALMS,REGIONS,S,X,activeMapVersion;
function setMap(v){const c=contexts.get(v);if(!c)throw Error('Unsupported campaign map');({rules:R,sites:SITES,hexes:HEXES,playerKeys:REALMS,regions:REGIONS}=c.m);({S,X}=c);activeMapVersion=v;}
setMap(2);
function withMap(v,fn){const prior=activeMapVersion;setMap(v);try{return fn();}finally{setMap(prior);}}
const B=['barracks','academy','granary','tradepost','fortification'],Q=globalThis.KingdomsV36.innovationKeys,C=globalThis.KingdomsV36.councilRoles;
const player=k=>REALMS.includes(k),own=(w,k)=>SITES.filter(s=>w.site[s.id].owner===k),towns=(w,k)=>own(w,k).filter(s=>s.type==='town'),tier=p=>G.settlementTier(p,R),pop=(w,k)=>towns(w,k).reduce((n,s)=>n+w.site[s.id].pop,0);
const copy=x=>JSON.parse(JSON.stringify(x)),clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),fail=m=>{throw Error(m);};
function rand(w){let x=w.random>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;w.random=x>>>0;return w.random/4294967296;}
function id(w){return String(++w.sequence);}
const warReports=w=>REALMS.map(k=>w.realms[k].reports||[]);
const warStats=w=>globalThis.KingdomsGlobalStats.warStatsFor(w,REALMS,REGIONS,warReports(w));
function ensureWarStats(w){return globalThis.KingdomsGlobalStats.ensureWarStats(w,REALMS,REGIONS,warReports(w));}
function recordWarBattle(w,a,d,al,dl){if(player(a)&&player(d))globalThis.KingdomsGlobalStats.addWarBattle(ensureWarStats(w),a,d,al,dl);}
function report(w,k,msg,t,battle=null,link=null){if(player(k)){ensureWarStats(w);w.realms[k].reports.unshift({id:id(w),msg,t,battle,link});w.realms[k].reports.splice(200);}}
const researchMultiplier=globalThis.KingdomsV36.innovationMultiplier;
function output(k,l){return Math.max(0,(R[k+'Output']||0)*(l||0));}
function buildCost(level,buildings){return globalThis.KingdomsV36.cityDevelopmentCost(R.buildGold+R.buildGoldQuadratic*(level-1)**2,buildings);}
function raidSlot(w,t){let hours=w.seedSettings?.raidInterval??R.raidInterval,interval=hours*H;if(w.seedSettings){const day=t===w.start?0:Math.floor((t-w.start-1)/interval)+1;return w.start+day*interval+(1+Math.floor(rand(w)*hours))*H;}let base=Math.floor(t/interval)*interval,slot=base+Math.floor(rand(w)*hours)*H;return slot>t?slot:base+interval+Math.floor(rand(w)*hours)*H;}
export function createWorld(now,seed,seedSettings={},mapVersion=2,victoryTarget=1500,ruleset='classic'){
 if(!['classic','next-1'].includes(ruleset)||(ruleset==='next-1')!==(mapVersion>=20))throw Error('Unsupported map and ruleset pairing.');
 return withMap(mapVersion,()=>{
  const w=createWorldInner(now,seed,seedSettings,mapVersion,victoryTarget);
  if(ruleset==='next-1'){
   w.ruleset=ruleset;
   for(const a of Object.values(w.realms)){a.research.warfare=0;a.research.fieldMedics=0;a.research.farming=0;a.provisioningTarget=1;}
   for(const v of Object.values(w.site))v.b.granary=0;
   N.chronicleInit(w,now);withLayout(w,()=>recordHistory(w,now));
  }
  migrateTerritory(w);return w;
 });
}
function recordHistory(w,t){
 N.sample(w,t,REALMS,ensureWarStats(w),k=>G.armyCount({owner:k,sites:own(w,k),siteState:w.site,orders:w.orders,reserve:w.realms[k].reserve}));
 w.nextSample=t+4*H;
}
function factors(w,k,t,extra=0){
 if(!player(k))return N.modifiers(G.neutralWarfareLevel(w.start,t));
 const a=w.realms[k],e=economy(w,k);
 return N.modifiers(a.research.warfare,a.council,e.food,e.armyBaseFood+extra*N.foodRules.soldierFood,a.provisioningTarget);
}
function createWorldInner(now,seed,seedSettings,mapVersion,victoryTarget){
 if(!Number.isSafeInteger(now)||now<0)fail('Invalid server clock');
 const w={version:2,mapVersion,start:now,processedThrough:now,nextTick:Math.floor(now/H)*H+H,revision:0,sequence:0,random:(seed>>>0)||1,site:{},realms:{},orders:[],raids:{},intel:{},worldEvents:[],settlementVersion:43,seedSettings:G.validateCampaignSettings(seedSettings)};
 if(M.enabled(mapVersion)){w.seedSettings={...w.seedSettings,neutralPopulation:1300,neutralSettlementsMin:2,neutralSettlementsMax:2};w.victoryTarget=M.target(victoryTarget);w.vp=Object.fromEntries(REALMS.map(k=>[k,0]));w.victory=null;}
 const {layout,pops}=G.campaignLayout(SITES,HEXES,REGIONS,w.seedSettings,()=>rand(w),mapVersion===2?{}:{preserveGeography:true,realms:REALMS,symmetric:campaignMap(mapVersion).symmetric===true,circles:M.enabled(mapVersion)});w.layout=layout;
 for(const k of REALMS){
  w.realms[k]={gold:R.startGold,food:0,innovations:R.startInnovations,research:Object.fromEntries(Q.map(x=>[x,x==='warfare'?1:0])),council:{seats:{},partners:{},locks:{}},reserve:0,reports:[]};}
 const cfg=w.seedSettings;
 for(const base of SITES){const s={...base,...layout[base.id]},p=player(s.r),t=s.type==='town';w.site[s.id]={owner:s.r,pop:s.type==='barbarian'?0:t?pops[s.id]:s.type==='land'?0:s.pop,troops:s.type==='barbarian'?cfg.barbWarriors:p?(s.id===s.r+'0'?cfg.capitalTroops:s.type==='watchtower'?cfg.towerTroops:t?cfg.otherTownTroops:0):t?Math.round(pops[s.id]*cfg.neutralGarrisonRate):s.type==='land'?0:cfg.seedSiteDefense,recruitCarry:0,popCarry:0,b:{barracks:p&&s.id===s.r+'0'?R.startBarracks:0,academy:p&&s.id===s.r+'0'?R.startAcademy:0,granary:p&&t?R.startGranary:0,tradepost:p&&s.id===s.r+'0'?R.startTradepost:0,fortification:0}};if(s.type==='barbarian'){w.raids[s.id]=raidSlot(w,now);if(w.victoryTarget){const group=M.seedGroup(s,HEXES,REALMS,()=>rand(w));w.site[s.id].monsters=group;w.site[s.id].troops=M.total(group);}}}
 return w;
}
function economyInner(w,k){
 const a=w.realms[k],q=a.research,c=a.council.seats,next=N.active(w),list=own(w,k);
 if(next)return N.economyFor({list,stateFor:id=>w.site[id],army:G.armyCount({owner:k,sites:list,siteState:w.site,orders:w.orders,reserve:a.reserve}),q,c,r:key=>R[key],palaceFor:s=>player(s.r)&&s.id===s.r+'0',target:a.provisioningTarget});
 const ts=list.filter(s=>s.type==='town'),population=pop(w,k),growth={};const trade=0;
 const civilianFood=next?0:population*R.civilFood,armyFood=G.armyCount({owner:k,sites:list,siteState:w.site,orders:w.orders,reserve:a.reserve})*(next?N.foodRules.soldierFood:R.soldierFood),royalFood=next?0:R.baseFood,councilInnovation=0;
 const e={gold:trade,food:royalFood,royalFood,trade,innovations:councilInnovation,councilInnovation,upkeep:0,consume:civilianFood+armyFood,civilianFood,armyFood,footmen:0,pop:0,growth,farms:0,granary:0,mines:0,harbors:0,forests:0};
 for(const s of list){let b=w.site[s.id].b;if(s.type==='forest'){e.gold+=R.forestGold;e.forests++;}if(s.type==='mine'){e.gold+=R.mine;e.mines++;}if(s.type==='harbor'){e.gold+=R.harbor;e.harbors++;}if(s.type==='farm'){e.food+=next?N.foodRules.farm:R.farm;e.farms++;}if(s.type==='town'){e.gold+=output('tradepost',b.tradepost)+((player(s.r)&&s.id===s.r+'0')?5:0);e.food+=next?N.foodRules.granaryOutput*b.granary:output('granary',b.granary)+((player(s.r)&&s.id===s.r+'0')?200:0);e.granary+=b.granary;e.innovations+=output('academy',b.academy);e.footmen+=output('barracks',b.barracks);}}
 const goldBase=e.gold,foodBase=e.food;
 e.gold+=globalThis.KingdomsV36.innovationGold(list,q);e.food+=globalThis.KingdomsV36.innovationFood(q);e.goldResearch=e.gold-goldBase;e.foodResearch=e.food-foodBase;e.goldCouncil=e.gold*(c.treasurer?R.treasurer:0);e.foodCouncil=e.food*(c.steward?R.steward:0);e.councilInnovation=e.innovations*(c.loremaster?R.loremaster:0);e.gold+=e.goldCouncil;e.food+=e.foodCouncil;e.innovations+=e.councilInnovation;
 if(next){e.armyBaseFood=armyFood;e.provisioning=N.foodPlan(e.food,armyFood,a.provisioningTarget);e.armyFood=e.consume=e.provisioning.demand;}
 const entries=ts.map(s=>[s.id,w.site[s.id].pop,w.site[s.id].b.granary]);
 const plan=next?N.growthPlan(entries,e.food,e.consume):G.cityGrowthPlan(entries,e.food,e.consume,R.populationGrowth);e.growthRate=plan.realmRate;e.growth=plan.growth;e.growthRates=plan.rates;e.pop=plan.total;return e;
}
function normalizeProvisioning(w){if(N.active(w))for(const k of REALMS){const a=w.realms[k];a.provisioningTarget=economy(w,k).provisioning.target;}}
function tick(w,t){
 const grow=t>=w.start+24*H&&Math.floor((t-w.start)/(24*H))>Math.floor((t-H-w.start)/(24*H));
 for(const [k,e] of REALMS.map(k=>[k,economy(w,k)])){const a=w.realms[k];a.gold=Math.max(0,a.gold+e.gold-e.upkeep);a.food=0;a.innovations+=e.innovations;for(const s of towns(w,k)){let v=w.site[s.id];if(grow)v.pop+=e.growth[s.id];v.recruitCarry+=output('barracks',v.b.barracks);let n=Math.floor(v.recruitCarry+1e-9);v.troops+=n;v.recruitCarry-=n;}}
 if(grow)for(const s of SITES){const v=w.site[s.id];if(s.type==='town'&&!player(v.owner))v.pop+=globalThis.KingdomsV36.neutralGain(v.pop,R.populationGrowth,R.neutralFoodDeficit);}
 for(const s of SITES.filter(s=>s.type==='barbarian')){const v=w.site[s.id];if(v.owner!==s.r)continue;if(w.victoryTarget){const n=M.reinforcement(w.start,t);if(n){v.monsters.push(...M.reinforce(v.monsters,n));v.troops+=n;}continue;}if(!w.seedSettings){v.popCarry+=R.barbBaseGrowth*R.barbGrowth;let p=Math.floor(v.popCarry);v.pop+=p;v.popCarry-=p;}v.recruitCarry+=w.seedSettings?.barbRecruitHourly??(R.barracksOutput*R.barbRecruit);let n=Math.floor(v.recruitCarry);v.troops+=n;v.recruitCarry-=n;}
 M.addVictory(w,SITES,REALMS,t);
}
const travel=h=>h.nextGrid?N.travel(h):G.isRiver(h)?G.riverCrossingHours:Math.max(.25,R.travel+(h.road?R.roadMod:0)+(R[h.terrain+'Mod']||0)+(h.travelModifiers||[]).reduce((n,m)=>n+(Number(m.hours)||0),0));
const travelSpeed=(w,k)=>player(k)?researchMultiplier('logistics',w.realms[k].research.logistics):1;
function pathData(path,speed=1){let hours=0;const legs=path.slice(1).map(hex=>{const h=Math.max(1,Math.round(travel(X[hex])*H/speed))/H;hours+=h;return {hex,hours:h,arrivalHours:hours};}),points=path.map(h=>[X[h].x,X[h].y]);return {hours,hexes:path,legs,points};}
function logisticsInner(w,k){return Math.min(8,R.logisticsBase??8);}
function expeditionRouteInner(w,k,from,to){if(!S[from]||!S[to]||S[from].type==='land'||S[to].type==='land'||w.site[from].owner!==k||from===to)return null;const opposite=w.orders.find(o=>o.type==='march'&&o.from===to&&o.to===from&&o.owner!==k),old=opposite&&(opposite.routeHexes||opposite.hexes),p=old&&old.length-1<=logistics(w,k)?old.slice().reverse():G.symmetricPath(X,S[from].hex,S[to].hex,logistics(w,k));return p?pathData(p,travelSpeed(w,k)):null;}
function waypointRoute(w,k,from,to){if(!Object.hasOwn(S,from)||!Object.hasOwn(S,to)||from===to||S[from].type==='land'||S[to].type==='land')return null;const p=G.symmetricPath(X,S[from].hex,S[to].hex,logistics(w,k));return p?pathData(p,travelSpeed(w,k)):null;}
function continueWaypoint(w,o,n){if(!o.waypoint||!n||w.victory)return;const from=o.to,to=o.waypoint,r=waypointRoute(w,o.owner,from,to);if(!r||!r.hours||w.site[from].troops<n){report(w,o.owner,'Invalid queued waypoint route.',o.end,null,{site:from});return;}w.site[from].troops-=n;order(w,o.owner,w.site[to].owner===o.owner?'transfer':'march',from,to,n,r,o.end);report(w,o.owner,n+' footmen continued to '+S[to].name+'.',o.end,null,{site:to,order:w.orders.at(-1).id});}
function routeInner(w,k,from,to,victim=null){
 if(!Object.hasOwn(S,from)||!Object.hasOwn(S,to))return null;const a=S[from].hex,b=S[to].hex,d=new Map([[a,0]]),prev=new Map(),pending=new Set([a]);
 while(pending.size){let last=[...pending].sort((x,y)=>d.get(x)-d.get(y))[0];pending.delete(last);if(last===b){const path=[last];while(prev.has(path[0]))path.unshift(prev.get(path[0]));return pathData(path,travelSpeed(w,k));}
  for(const h of X[last].neighbors){const o=w.site[X[h].site].owner,prior=w.site[X[last].site].owner;if(victim?(o!==k&&o!==victim||prior===victim&&o!==victim):(h!==b&&o!==k))continue;let cost=d.get(last)+travel(X[h]);if(cost<(d.get(h)??Infinity)){d.set(h,cost);prev.set(h,last);pending.add(h);}}}return null;
}
function order(w,k,type,from,to,n,r,t,extra={}){w.orders.push({id:id(w),owner:k,type,from,to,n,start:t,end:t+Math.round(r.hours*H),hexes:r.hexes,legs:r.legs,points:r.points,...extra});}
function retreat(w,k,from,n){if(!n)return;if(w.seedSettings&&!player(k)&&(['mine','harbor','forest'].includes(S[from].type)||w.victoryTarget&&S[from].type==='farm'))return;const eligible=s=>s.type!=='land'&&(!w.seedSettings||player(k)||['town','barbarian'].includes(s.type));const near=X[S[from].hex].neighbors.map(x=>S[X[x].site]).filter(s=>w.site[s.id].owner===k&&eligible(s)),dest=near.find(s=>s.type==='town')||near[0]||own(w,k).filter(s=>eligible(s)&&s.id!==from).sort((a,b)=>Math.hypot(a.x-S[from].x,a.y-S[from].y)-Math.hypot(b.x-S[from].x,b.y-S[from].y)||a.id.localeCompare(b.id))[0];if(dest)w.site[dest.id].troops+=n;else if(player(k))w.realms[k].reserve+=n;}
function sendBack(w,o,n){if(n)order(w,o.owner,'return',o.to,o.from,n,pathData((o.routeHexes||o.hexes).slice().reverse(),travelSpeed(w,o.owner)),o.end,{...(o.victim?{victim:o.victim}:{}),...(o.monsters?{monsters:M.survivors(o.monsters,n)}:{})});}
// Research accelerates the remaining route in place. Attacks resolve against the owner at arrival.
function refreshTerritory(w){
 const owners=G.pressureOwners(X,S,w.site),changed=[];
 for(const [id,owner] of Object.entries(owners)){const v=w.site[id],old=v.owner;if(old===owner)continue;
  if(S[id].type==='land'&&v.troops>0){const n=v.troops;v.troops=0;if(player(old))w.realms[old].reserve+=n;else{const dest=SITES.find(s=>s.type!=='land'&&w.site[s.id].owner===old);if(dest)w.site[dest.id].troops+=n;}}
  v.owner=owner;changed.push(id);
 }w.pressureVersion=1;return changed;
}
export function migrateTerritory(w){if(w.pressureVersion===1)return false;withLayout(w,()=>refreshTerritory(w));w.revision++;return true;}
function balance(w,k){if(!player(k))return null;const e=economy(w,k);return {gold:e.gold-e.upkeep,food:e.food-e.consume,innovations:e.innovations,footmen:e.footmen,population:e.pop};}
function delta(before,after){return before&&after?Object.fromEntries(Object.keys(before).map(k=>[k,Math.round((after[k]-before[k])*100)/100])):{};}
function worldNews(w,o,s,old,count=1){
 (w.worldEvents??=[]).unshift({id:id(w),msg:'World event · '+REGIONS[o.owner].name+' captured '+s.name+' from '+REGIONS[old].name+' · '+count+' hex'+(count===1?'':'es')+' claimed.',t:o.end,category:'world',battle:null,link:{site:s.id}});
 w.worldEvents.splice(100);
}
const strength=(w,k,at,attacking=false,extraTroops=0)=>{
 if(!player(k))return G.neutralWarfareLevel(w.start,at);
 const e=economy(w,k),q=w.realms[k].research;
 if(N.active(w))return N.modifiers(q.warfare,w.realms[k].council,e.food,e.armyBaseFood+extraTroops*N.foodRules.soldierFood,w.realms[k].provisioningTarget).total;
 return G.combatAttack(q.warfare,w.realms[k].council,e.food,e.consume+extraTroops*R.soldierFood);
};
function recoverBattle(w,att,def,al,dl){
 if(!N.active(w))return;
 const recover=(k,losses)=>{
  if(!player(k))return {count:0};
  const a=w.realms[k],count=N.recoveryCount(losses,a.research,a.council),site=k+'0',capital=w.site[site],owned=capital?.owner===k;
  if(count){if(owned)capital.troops+=count;else a.reserve=(a.reserve||0)+count;}
  return {count,rate:N.recoveryRate(a.research,a.council),site:owned?site:null};
 };
 return {att:recover(att,al),def:recover(def,dl)};
}
function encounter(w,e){
 const a=e.attacker,d=e.defender,m=G.deterministicBattle(a.n,d.n,strength(w,a.owner,e.at,true),strength(w,d.owner,e.at,false),0,false,N.active(w)),winner=m.won?a:d,loser=m.won?d:a;
 const review=N.active(w)?N.review(a.n,d.n,factors(w,a.owner,e.at),factors(w,d.owner,e.at)):null;
 if(review){delete winner.undoUntil;delete winner.waypointUndoUntil;}
 recordWarBattle(w,a.owner,d.owner,m.al,m.dl);
 const counts={a:a.n,d:d.n};winner.n=m.won?m.as:m.ds;w.orders=w.orders.filter(o=>o.id!==loser.id);
 const recovery=recoverBattle(w,a.owner,d.owner,m.al,m.dl),location=S[winner.to],result={...(review?{review,recovery}:{}),site:location.id,attacker:REGIONS[a.owner].name,defender:REGIONS[d.owner].name,...counts,al:m.al,dl:m.dl,as:m.as,ds:m.ds,won:m.won,p:m.won?1:0,victorSide:m.won?'attacker':'defender',oldOwner:null,newOwner:null,encounter:true,gain:'Mid-path battle · no territory captured',delta:{},retreat:'Defeated army destroyed.',army:winner.n+' surviving footmen continue toward '+location.name+'.'};
 N.chronicleRecord(w,e.at,result,location.name,k=>REGIONS[k].name);
 for(const o of [a,d])report(w,o.owner,(o===winner?'Victory':'Defeat')+' · Mid-path battle',e.at,{...result,won:o===winner,p:o===winner?1:0},{site:location.id,...(N.active(w)?{battleSite:N.encounterSite(HEXES,e.point)}:{}),...(o===winner?{order:winner.id}:{})});
}

function battle(w,o,raid){
 const t=w.site[o.to],s=S[o.to],old=t.owner;if(old===o.owner){t.troops+=o.n;if(o.monsters)(t.monsters??=[]).push(...o.monsters);report(w,o.owner,o.n+' troops reinforced '+s.name+'.',o.end,null,{site:s.id});continueWaypoint(w,o,o.n);return;}
 const beforeA=balance(w,o.owner),beforeD=balance(w,old);
 const a=o.n,d=t.troops,{won,al,dl,as,ds}=globalThis.KingdomsV36.deterministicBattle(a,d,strength(w,o.owner,o.end,true,o.n),strength(w,old,o.end),s.type==='town'?(t.b?.fortification??0):0,s.type==='watchtower',N.active(w)),p=won?1:0;let loot=0;
 const review=N.active(w)?{...N.review(a,d,factors(w,o.owner,o.end,a),factors(w,old,o.end),s.type==='town'?t.b?.fortification:0,s.type==='watchtower'),attackerKind:player(o.owner)?'player':'monster',defenderKind:player(old)?'player':s.type==='barbarian'||t.monsters?.length?'monster':'neutral'}:null;
 if(raid){t.troops=ds;if(t.monsters)t.monsters=M.survivors(t.monsters,ds);if(won&&player(old)){loot=Math.min(w.realms[old].gold,Math.floor(as*R.raidGold));w.realms[old].gold-=loot;}sendBack(w,o,as);}
 else if(won){N.closeUndoAt(w,o.to,old);retreat(w,old,o.to,ds);if(s.type==='town'&&player(old)){G.destroyCapturedEconomy(t.b);w.orders=w.orders.filter(x=>x.type!=='build'||x.to!==s.id);t.recruitCarry=0;}t.owner=o.owner;t.troops=as;if(o.monsters)t.monsters=M.survivors(o.monsters,as);else delete t.monsters;const changed=refreshTerritory(w);worldNews(w,o,s,old,1+changed.filter(id=>w.site[id].owner===o.owner).length);}else{t.troops=ds;if(t.monsters)t.monsters=M.survivors(t.monsters,ds);sendBack(w,o,as);}
 recordWarBattle(w,o.owner,old,al,dl);
 const recovery=recoverBattle(w,o.owner,old,al,dl);
 const result={...(review?{review,recovery}:{}),site:s.id,attacker:REGIONS[o.owner].name,defender:REGIONS[old].name,a,d,al,dl,as,ds,p,won,victorSide:won?'attacker':'defender',oldOwner:old,newOwner:t.owner,raid,gain:raid?loot+' gold looted':won?'Territory captured':'Territory retained',delta:delta(beforeA,balance(w,o.owner)),retreat:'Defeated army destroyed; victorious survivors remain or return according to order type.',army:''};
 N.chronicleRecord(w,o.end,result,s.name,k=>REGIONS[k].name);
 report(w,o.owner,(won?'Victory':'Defeat')+' · '+s.name,o.end,result,{site:s.id});report(w,old,(!won?'Victory':'Defeat')+' · '+s.name,o.end,{...result,won:!won,p:1-p,delta:delta(beforeD,balance(w,old))},{site:s.id});if(!raid&&won)continueWaypoint(w,o,as);
}
function finish(w,o){const t=w.site[o.to];if(o.type==='build'){if(!B.includes(o.building))return;if(t.owner===o.owner){t.b[o.building]=(t.b[o.building]??0)+1;report(w,o.owner,o.building+' completed at '+S[o.to].name+'.',o.end);}else report(w,o.owner,'Construction lost after capture.',o.end,null,{site:o.to});return;}if(['march','raid','transfer','return'].includes(o.type))battle(w,o,o.type==='raid');}
function launchRaid(w,id,t){let s=S[id],a=w.site[id];const interval=(w.seedSettings?.raidInterval??R.raidInterval)*H,origin=w.seedSettings?w.start:0;w.raids[id]=raidSlot(w,w.seedSettings?t:origin+(Math.floor((t-origin)/interval)+1)*interval-1);if(a.owner!==s.r)return;let n=Math.floor(a.troops*(w.seedSettings?.raidFraction??R.raidFraction));if(n<1)return;const borders=[...new Set(HEXES.filter(h=>w.site[h.site].owner===s.r).flatMap(h=>h.neighbors.map(x=>w.site[X[x].site].owner)))].filter(player);let options=borders.map(k=>{let c=towns(w,k).map(s2=>({id:s2.id,r:route(w,s.r,id,s2.id,k)})).filter(x=>x.r&&x.r.hours>0).sort((a,b)=>a.r.hours-b.r.hours)[0];return c?{k,...c}:null;}).filter(Boolean);if(!options.length)return;let x=options[Math.floor(rand(w)*options.length)];let monsters;if(w.victoryTarget){const split=M.split(a.monsters,w.seedSettings.raidFraction);monsters=split.raid;n=M.total(monsters);if(!n)return;a.monsters=split.home;}a.troops-=n;order(w,s.r,'raid',id,x.id,n,x.r,t,{victim:x.k,...(monsters?{monsters}:{})});}
function detectionHoursInner(w,k){const a=w.realms[k];return Math.max(0,R.baseDetection*(1+(a.council.seats.spymaster?R.spymaster:0))*researchMultiplier('intelligence',a.research.intelligence));}
function detectionAt(w,k,o,d){
 if(o.owner===k||!['march','raid','transfer','return'].includes(o.type)||o.type!=='march'&&w.site[o.to].owner!==k||w.intel?.[k]?.[o.id]!==undefined)return Infinity;
 const leg=o.legs?.find(l=>G.intelligenceOrigin(X[l.hex],S,w.site,k));
 return leg?Math.max(o.start,Math.round(o.start+(leg.arrivalHours-d)*H)):Infinity;
}
function detectionEvents(w){const active=w.orders.filter(o=>['march','raid','transfer','return'].includes(o.type));if(!active.length)return [];return REALMS.flatMap(k=>{const d=detectionHours(w,k);return active.map(o=>({k,o,at:detectionAt(w,k,o,d)})).filter(x=>Number.isFinite(x.at)&&x.at<x.o.end);});}
function detect(w,t){
 let changed=false;w.intel??={};const live=new Set(w.orders.map(o=>o.id));
 for(const k of REALMS){const intel=w.intel[k]??={};for(const key of Object.keys(intel))if(!live.has(key))delete intel[key];}
 for(const {k,o,at} of detectionEvents(w)){if(at>t||o.end<=t)continue;
  w.intel[k][o.id]=Math.max(o.start,t);
  report(w,k,'Intelligence · '+o.n+' '+REGIONS[o.owner].name+(o.monsters?' monster strength':' troops')+' detected approaching '+S[o.to].name+'.',t,null,{order:o.id,site:o.to});w.realms[k].reports[0].category='intelligence';changed=true;
 }
 return changed;
}
function nextEventInner(w){if(w.victory)return Infinity;return Math.min(w.nextTick,w.nextSample??Infinity,...w.orders.map(o=>o.end),...Object.values(w.raids),...detectionEvents(w).map(x=>Math.max(w.processedThrough,x.at)),G.nextEncounter(w.orders,w.processedThrough)?.at??Infinity);}
function advanceInner(w,now,limit=500){
 if(!Number.isSafeInteger(now)||now<w.processedThrough)fail('Invalid server clock');
 let steps=0;if(w.victory){w.processedThrough=now;return {caughtUp:true,steps:0,nextEvent:Infinity};}
 N.chronicleInit(w,w.processedThrough);
 // Older campaigns acquire detection state lazily, without resetting their worlds.
 if(detect(w,w.processedThrough)){w.revision++;steps++;}
 while(nextEvent(w)<=now&&steps<limit){
  const t=nextEvent(w);N.chronicleAdvance(w,t);
  if(t===w.nextTick){tick(w,t);w.nextTick+=H;}
  else{const meet=G.nextEncounter(w.orders,w.processedThrough),raid=Object.entries(w.raids).find(([,due])=>due===t);
   if(meet?.at===t)encounter(w,meet);else if(raid)launchRaid(w,raid[0],t);
   else if(t===w.nextSample&&!w.orders.some(o=>o.end===t))recordHistory(w,t);
   else{const i=w.orders.findIndex(o=>o.end===t);if(i>=0){const [o]=w.orders.splice(i,1);finish(w,o);}}
  }
  normalizeProvisioning(w);if(w.victory)N.chronicleAdvance(w,t,true);if(!w.victory)detect(w,t);w.revision++;w.processedThrough=t;steps++;
 }
 const caughtUp=nextEvent(w)>now;if(caughtUp)w.processedThrough=now;return {caughtUp,steps,nextEvent:nextEvent(w)};
}
// The same visibility predicate governs the private projection and actions.
function hostileOrderVisible(w,k,o,t,reach){
 return !!o&&o.owner!==k&&w.intel?.[k]?.[o.id]!==undefined&&o.end>t&&o.type!=='build'&&(player(o.owner)||G.neutralMarchInSight(o,t,reach??G.intelligenceReach(X,w.site,k,detectionHours(w,k),travel,S)));
}
function applyInner(w,k,kind,p,t){
 if(w.victory)fail('This campaign has ended.');
 if(!player(k)||!p||typeof p!=='object'||Array.isArray(p)||t!==w.processedThrough||nextEvent(w)<=t)fail('Campaign is not ready.');const a=w.realms[k];
 if(kind==='BUILD'){if(!Object.hasOwn(S,p.siteId))fail('Unknown site.');let s=S[p.siteId],v=w.site[s.id],b=p.building;if(s.type!=='town'||v.owner!==k||!B.includes(b))fail('Invalid construction.');const level=v.b[b]??0;if(level>=tier(v.pop)||w.orders.some(o=>o.type==='build'&&o.to===s.id))fail('Town busy or maximum level.');const cost=buildCost(level+1,v.b);if(a.gold<cost)fail('Insufficient resources.');a.gold-=cost;let minutes=G.constructionMinutes(R.buildMinutes+R.buildQuadratic*level**2,a.council);w.orders.push({id:id(w),owner:k,type:'build',to:s.id,building:b,start:t,end:t+minutes*60000});}
 else if(kind==='RESEARCH'){if(!Q.includes(p.key)&&!(N.active(w)&&['fieldMedics','farming'].includes(p.key)))fail('Invalid innovation.');let level=a.research[p.key]||0,cost=Math.floor(R.researchCost*(level+1)*1.17**level);if(a.innovations<cost)fail('Insufficient innovations.');a.innovations-=cost;a.research[p.key]=level+1;if(p.key==='logistics')for(const o of w.orders)if(o.owner===k)G.accelerateMarch(o,t,researchMultiplier('logistics',level),researchMultiplier('logistics',level+1));}
 else if(kind==='HARBOR_OUTPUT'){
  if(!N.active(w)||!Object.hasOwn(S,p.siteId)||S[p.siteId].type!=='harbor'||w.site[p.siteId].owner!==k||!['gold','food'].includes(p.mode))fail('Invalid harbor specialization.');
  w.site[p.siteId].harborMode=p.mode;
 }
 else if(kind==='PROVISION_ARMY'){
  if(!N.active(w)||!Number.isInteger(p.level)||p.level<1||p.level>3||p.level>economy(w,k).provisioning.max)fail('Insufficient food production for this provisioning level.');
  a.provisioningTarget=p.level;
 }
 else if(kind==='SABOTAGE'){
  const o=w.orders.find(x=>x.id===p.orderId&&x.owner!==k);
  if(!hostileOrderVisible(w,k,o,t))fail('Army is not currently detectable.');
  const s=G.sabotageMarch(o,t,k,a,p.expectedCost),msg=(N.active(w)?'Sabotage March · ':'Sabotage · ')+REGIONS[k].name+' slowed '+REGIONS[o.owner].name+' army approaching '+S[o.to].name+'. '+G.sabotageCalculation(s);
  for(const realm of [k,o.owner])if(player(realm)){report(w,realm,msg,t,null,{order:o.id,site:o.to,tab:realm===k?'Intrigue':'Army'});w.realms[realm].reports[0].category='sabotage';}
 }
 else if(kind==='COUNCIL'){let role=p.role,i=p.id;if((!C.includes(role)&&!(N.active(w)&&role==='cleric'))||!['','aldric','elara',...(N.active(w)?['mira']:[])].includes(i))fail('Invalid council appointment.');globalThis.KingdomsV36.councilAppointment(a.council,role,i,t,N.active(w));}
 else if(kind==='ATTACK'||kind==='TRANSFER'){if(!Object.hasOwn(S,p.from)||!Object.hasOwn(S,p.to))fail('Unknown site.');let from=S[p.from],to=S[p.to],n=p.n;if(from.id===to.id||from.type==='land'||to.type==='land'||w.site[from.id].owner!==k||!Number.isSafeInteger(n)||n<1||n>w.site[from.id].troops)fail('Invalid troop order.');if(kind==='ATTACK'){if(w.site[to.id].owner===k)fail('Invalid frontier target.');}else if(w.site[to.id].owner!==k)fail('Invalid reinforcement target.');let path=expeditionRoute(w,k,from.id,to.id);if(!path||!path.hours)fail('Location is outside movement range.');w.site[from.id].troops-=n;order(w,k,kind==='ATTACK'?'march':'transfer',from.id,to.id,n,path,t,N.active(w)?{undoUntil:t+N.undoWindow}:{});report(w,k,n+' footmen dispatched to '+to.name+'.',t,null,{order:w.orders.at(-1).id,site:to.id});}
 else if(kind==='CANCEL_MARCH'){
  const o=w.orders.find(x=>x.id===p.orderId);
  N.undo(w,o,k,t);
  report(w,k,o.n+' footmen returned to the original garrison · order cancelled.',t,null,{site:o.from});w.realms[k].reports[0].category='military-order';
  for(const realm of REALMS)if(realm!==k&&w.intel?.[realm]?.[o.id]!==undefined&&realm!==o.sabotage?.by){
   report(w,realm,'Intelligence · Previously detected army march cancelled.',t,null,{site:o.to});w.realms[realm].reports[0].category='intelligence';
  }
  if(o.sabotage){const s=o.sabotage;w.realms[s.by].gold+=s.cost;report(w,s.by,'March cancelled. Sabotage cost refunded.',t,null,{site:o.to});}
 }
 else if(kind==='WAYPOINT'){const o=w.orders.find(x=>x.id===p.orderId&&x.owner===k&&['march','transfer'].includes(x.type));if(!o||o.end<=t)fail('Army is no longer marching.');if(o.waypoint&&p.to!==o.waypoint)fail('Committed waypoint cannot be changed or removed.');if(typeof p.to!=='string'||!waypointRoute(w,k,o.to,p.to)?.hours)fail('Waypoint is outside movement range.');if(!o.waypoint&&N.active(w))o.waypointUndoUntil=t+N.undoWindow;o.waypoint=p.to;}
 else if(kind==='CANCEL_WAYPOINT'){const o=w.orders.find(x=>x.id===p.orderId);N.undoWaypoint(w,o,k,t);}
 else fail('Unsupported command.');normalizeProvisioning(w);detect(w,t);w.revision++;return {ok:true};
}
// Private hostile projection starts at detection, not the original departure point.
function spottedOrder(o,t){
 t=Math.max(t,o.start);const elapsed=Math.max(0,(t-o.start)/H),legs=o.legs||[];
 let i=legs.findIndex(l=>elapsed<l.arrivalHours);if(i<0)i=legs.length-1;
 if(i<0)return null;
 const leg=legs[i],f=clamp((elapsed-(leg.arrivalHours-leg.hours))/leg.hours,0,1),a=o.points[i],b=o.points[i+1],p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
 const remaining=legs.slice(i).map((l,j)=>({hex:l.hex,hours:j===0?l.arrivalHours-elapsed:l.hours,arrivalHours:l.arrivalHours-elapsed}));
 return {id:o.id,owner:o.owner,type:o.type,from:X[o.hexes[i]].site,to:o.to,n:o.n,start:t,end:o.end,points:[p,...o.points.slice(i+1)],hexes:o.hexes.slice(i),legs:remaining,spotted:true,...(o.victim?{victim:o.victim}:{}),...(o.monsters?{monsters:copy(o.monsters)}:{})};
}
function viewInner(w,k,now){
 if(!player(k))fail('Invalid kingdom.');const a=w.realms[k],d=detectionHours(w,k);const reach=G.intelligenceReach(X,w.site,k,d,travel,S),inSight=s=>reach.has(s.hex);
 const site=Object.fromEntries(SITES.map(s=>{const v=w.site[s.id];return [s.id,v.owner===k?{owner:v.owner,pop:v.pop,troops:v.troops,b:copy(v.b),...(N.active(w)&&s.type==='harbor'?{harborMode:N.harborMode(v)}:{})}:{owner:v.owner,pop:v.pop,...(s.type!=='land'?(inSight(s)?{publicTroops:v.troops,...(v.monsters?{monsters:copy(v.monsters)}:{})}:{intelHidden:true}):{})}];}));
 const visible=w.orders.filter(o=>o.owner===k||hostileOrderVisible(w,k,o,now,reach));
 const strengthCache=new Map(),forecastStrength=(realm,at,attack)=>{const key=realm+'|'+attack;if(!player(realm))return strength(w,realm,at,attack);if(!strengthCache.has(key))strengthCache.set(key,strength(w,realm,at,attack));return strengthCache.get(key);};
 const forecasts=G.committedForecasts({realm:k,relative:N.active(w),...(N.active(w)?{recoverFor:(r,n)=>player(r)?N.recoveryCount(n,w.realms[r].research,w.realms[r].council):0}:{}),orderList:w.orders,routeFor:o=>waypointRoute(w,o.owner,o.to,o.waypoint),now,siteFor:id=>S[id],stateFor:id=>w.site[id],player,strength:forecastStrength,nextTick:w.nextTick,...(w.victoryTarget?{recruitFor:(s,owner,level,tick,ticks)=>s.type==='barbarian'&&owner===s.r?M.reinforcement(w.start,tick,ticks):s.type==='town'&&player(owner)?ticks*output('barracks',level):0}:{}),rateFor:(s,owner,level)=>s.type==='town'&&player(owner)?output('barracks',level):s.type==='barbarian'&&owner===s.r?(w.seedSettings?.barbRecruitHourly??R.barracksOutput*R.barbRecruit):0,modern:true});
 const encounters=G.encounterForecasts(visible,now,forecastStrength,N.active(w));
 const orders=visible.flatMap(o=>{const second=forecasts.waypoints.get(o.id),provisional=N.undoAvailable(w,o,k,now),hiddenTarget=id=>site[id]?.intelHidden&&(!player(w.site[id]?.owner)||provisional),waypointPreview=o.owner===k&&second&&!hiddenTarget(o.to)?{from:second.from,to:second.to,n:second.n,start:second.start,end:second.end,...(!hiddenTarget(second.to)&&!(N.waypointUndoAvailable(w,o,k,now)&&site[second.to]?.intelHidden)&&forecasts.has(second.id)?{forecast:forecasts.get(second.id)}:{})}:null;const forecast=encounters.get(o.id)||(hiddenTarget(o.to)?undefined:forecasts.get(o.id)),v=o.owner===k?copy(o):spottedOrder(o,w.intel[k][o.id]);return v?[{...v,...(o.sabotage?{sabotaged:true,...(o.owner===k||o.sabotage.by===k?{sabotage:copy(o.sabotage)}:{})}:{}),...(o.owner!==k?{sabotageAvailable:!w.victory&&!o.sabotage&&!o.sabotaged&&G.sabotageEligible(o,now)}:{}),...(forecast?{forecast}:{}),...(waypointPreview?{waypointPreview}:{})}]:[];});
 return {...(N.active(w)?{ruleset:w.ruleset,provisioningTarget:economy(w,k).provisioning.target,militaryHistory:copy(N.historyRows(w,w.victory?.at??now)),warChronicles:copy(w.warChronicles??[])}:{}),version:w.version,mapVersion:w.mapVersion??2,...(w.victoryTarget?{victoryTarget:w.victoryTarget,vp:copy(w.vp),victory:copy(w.victory)}:{}),warStats:copy(warStats(w)),globalStats:globalThis.KingdomsGlobalStats.aggregate({realms:REALMS,sites:SITES,hexes:HEXES,siteState:w.site,orders:w.orders,researchKeys:N.active(w)?[...Q,'fieldMedics','farming']:Q,researchFor:realm=>w.realms[realm].research,goldFor:realm=>{const e=economy(w,realm);return e.gold-e.upkeep},reserveFor:realm=>w.realms[realm].reserve}),layout:w.layout??{},seedSettings:w.seedSettings??null,realm:k,start:w.start,serverNow:now,nextTick:w.nextTick,revision:w.revision,site,orders,resources:{gold:a.gold,food:0,innovations:a.innovations},research:Object.fromEntries((N.active(w)?[...Q,'fieldMedics','farming']:Q).map(key=>[key,a.research[key]||0])),council:copy(a.council),reserve:a.reserve,reports:copy(a.reports),worldEvents:copy(w.worldEvents||[]),income:economy(w,k),detectionHours:d,logistics:logistics(w,k)};
}

// The legacy engine uses static site references. Install the persisted layout only
// for a synchronous engine call; restore immediately even if an action fails.
let activeLayoutWorld=null;
function withLayout(w,fn){if(activeLayoutWorld===w)return fn();if(activeLayoutWorld)throw Error('Nested engine world');return withMap(w.mapVersion??2,()=>{const changes=[];activeLayoutWorld=w;try{for(const [id,patch] of Object.entries(w.layout||{})){const site=S[id];if(!site)throw Error('Unknown layout site');changes.push([site,site.type,site.name,site.r,site.neutralResource,site.border]);site.type=patch.type;site.name=patch.type==='forest'?G.loggingSiteName(patch.name):patch.name;site.r=patch.r??site.r;site.neutralResource=patch.neutralResource??false;if(Object.hasOwn(patch,'border'))site.border=patch.border;}return fn();}finally{for(const [site,type,name,r,neutralResource,border] of changes){site.type=type;site.name=name;site.r=r;site.border=border;if(neutralResource===undefined)delete site.neutralResource;else site.neutralResource=neutralResource;}activeLayoutWorld=null;}});}
export function economy(w,...args){return withLayout(w,()=>economyInner(w,...args));}
export function logistics(w,...args){return withLayout(w,()=>logisticsInner(w,...args));}
export function expeditionRoute(w,...args){return withLayout(w,()=>expeditionRouteInner(w,...args));}
export function route(w,...args){return withLayout(w,()=>routeInner(w,...args));}
export function detectionHours(w,...args){return withLayout(w,()=>detectionHoursInner(w,...args));}
export function nextEvent(w,...args){return withLayout(w,()=>nextEventInner(w,...args));}
export function advance(w,...args){return withLayout(w,()=>advanceInner(w,...args));}
export function apply(w,...args){return withLayout(w,()=>applyInner(w,...args));}
export function view(w,...args){return withLayout(w,()=>viewInner(w,...args));}

