import {RULES as R,SITES,HEXES,REALMS,REGIONS} from './world-v30.mjs';
import '../global-stats.js';
const G=globalThis.KingdomsV36;
export const H=3600000;
for(const s of SITES)if(s.type==='forest')s.name=G.loggingSiteName(s.name);
const S=Object.fromEntries(SITES.map(s=>[s.id,s])),X=Object.fromEntries(HEXES.map(h=>[h.id,h]));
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
function raidSlot(w,t){let interval=R.raidInterval*H,base=Math.floor(t/interval)*interval,slot=base+Math.floor(rand(w)*R.raidInterval)*H;return slot>t?slot:base+interval+Math.floor(rand(w)*R.raidInterval)*H;}
export function createWorld(now,seed){
 if(!Number.isSafeInteger(now)||now<0)fail('Invalid server clock');
 const w={version:1,start:now,processedThrough:now,nextTick:Math.floor(now/H)*H+H,revision:0,sequence:0,random:(seed>>>0)||1,site:{},realms:{},orders:[],raids:{},intel:{},worldEvents:[],settlementVersion:43},pops=globalThis.KingdomsV36.playerPopulationSeeds(SITES,R.startPopulation,REALMS);
 for(const k of REALMS){
  w.realms[k]={gold:R.startGold,food:0,innovations:R.startInnovations,research:Object.fromEntries(Q.map(x=>[x,x==='warfare'?1:0])),council:{seats:{},partners:{},locks:{}},reserve:0,reports:[]};}
 for(const s of SITES){const p=player(s.r),t=s.type==='town';w.site[s.id]={owner:s.r,pop:s.type==='barbarian'?R.barbPop:t?(pops[s.id]??R['seedPop_'+s.id]??s.pop):s.pop,troops:s.type==='barbarian'?R.barbWarriors:t?(R['seedArmy_'+s.id]??s.def):s.type==='land'?0:p?s.def:R.seedSiteDefense,recruitCarry:0,popCarry:0,b:{barracks:p&&s.id===s.r+'0'?R.startBarracks:0,academy:p&&s.id===s.r+'0'?R.startAcademy:0,granary:p&&t?R.startGranary:0,tradepost:p&&s.id===s.r+'0'?R.startTradepost:0,fortification:0}};if(s.type==='barbarian')w.raids[s.id]=raidSlot(w,now);}
 migrateTerritory(w);return w;
}
export function economy(w,k){
 const a=w.realms[k],q=a.research,c=a.council.seats,list=own(w,k),ts=list.filter(s=>s.type==='town'),population=pop(w,k),growth={};const trade=0;
 const civilianFood=population*R.civilFood,armyFood=G.armyCount({owner:k,sites:list,siteState:w.site,orders:w.orders,reserve:a.reserve})*R.soldierFood,royalFood=R.baseFood,councilInnovation=0;
 const e={gold:trade,food:royalFood,royalFood,trade,innovations:councilInnovation,councilInnovation,upkeep:0,consume:civilianFood+armyFood,civilianFood,armyFood,footmen:0,pop:0,growth,farms:0,granary:0,mines:0,harbors:0,forests:0};
 for(const s of list){let b=w.site[s.id].b;if(s.type==='forest'){e.gold+=R.forestGold;e.forests++;}if(s.type==='mine'){e.gold+=R.mine;e.mines++;}if(s.type==='harbor'){e.gold+=R.harbor;e.harbors++;}if(s.type==='farm'){e.food+=R.farm;e.farms++;}if(s.type==='town'){e.gold+=output('tradepost',b.tradepost)+(globalThis.KingdomsV36.hasPalace(s)?5:0);e.food+=output('granary',b.granary)+(globalThis.KingdomsV36.hasPalace(s)?200:0);e.granary+=b.granary;e.innovations+=output('academy',b.academy);e.footmen+=output('barracks',b.barracks);}}
 const goldBase=e.gold,foodBase=e.food;
 e.gold+=globalThis.KingdomsV36.innovationGold(list,q);e.food+=globalThis.KingdomsV36.innovationFood(q);e.goldResearch=e.gold-goldBase;e.foodResearch=e.food-foodBase;e.goldCouncil=e.gold*(c.treasurer?R.treasurer:0);e.foodCouncil=e.food*(c.steward?R.steward:0);e.councilInnovation=e.innovations*(c.loremaster?R.loremaster:0);e.gold+=e.goldCouncil;e.food+=e.foodCouncil;e.innovations+=e.councilInnovation;
 const plan=G.cityGrowthPlan(ts.map(s=>[s.id,w.site[s.id].pop,w.site[s.id].b.granary]),e.food,e.consume,R.populationGrowth);e.growth=plan.growth;e.growthRates=plan.rates;e.pop=plan.total;return e;
}
function tick(w,t){
 const grow=t>=w.start+24*H&&Math.floor((t-w.start)/(24*H))>Math.floor((t-H-w.start)/(24*H));
 for(const [k,e] of REALMS.map(k=>[k,economy(w,k)])){const a=w.realms[k];a.gold=Math.max(0,a.gold+e.gold-e.upkeep);a.food=0;a.innovations+=e.innovations;for(const s of towns(w,k)){let v=w.site[s.id];if(grow)v.pop+=e.growth[s.id];v.recruitCarry+=output('barracks',v.b.barracks);let n=Math.floor(v.recruitCarry+1e-9);v.troops+=n;v.recruitCarry-=n;}}
 if(grow)for(const s of SITES){const v=w.site[s.id];if(s.type==='town'&&!player(v.owner))v.pop+=globalThis.KingdomsV36.neutralGain(v.pop,R.populationGrowth,R.neutralFoodDeficit);}
 for(const s of SITES.filter(s=>s.type==='barbarian')){const v=w.site[s.id];if(v.owner!==s.r)continue;v.popCarry+=R.barbBaseGrowth*R.barbGrowth;let p=Math.floor(v.popCarry);v.pop+=p;v.popCarry-=p;v.recruitCarry+=R.barracksOutput*R.barbRecruit;let n=Math.floor(v.recruitCarry);v.troops+=n;v.recruitCarry-=n;}
}
const travel=h=>G.isRiver(h)?G.riverCrossingHours:Math.max(.25,R.travel+(h.road?R.roadMod:0)+(R[h.terrain+'Mod']||0)+(h.travelModifiers||[]).reduce((n,m)=>n+(Number(m.hours)||0),0));
const travelSpeed=(w,k)=>player(k)?researchMultiplier('logistics',w.realms[k].research.logistics):1;
function pathData(path,speed=1){let hours=0;const legs=path.slice(1).map(hex=>{const h=Math.max(1,Math.round(travel(X[hex])*H/speed))/H;hours+=h;return {hex,hours:h,arrivalHours:hours};}),points=path.map(h=>[X[h].x,X[h].y]);return {hours,hexes:path,legs,points};}
export function route(w,k,from,to,victim=null){
 if(!Object.hasOwn(S,from)||!Object.hasOwn(S,to))return null;const a=S[from].hex,b=S[to].hex;if(player(k)&&!victim){const p=G.symmetricPath(X,a,b,Infinity);return p?pathData(p,travelSpeed(w,k)):null;}const d=new Map([[a,0]]),prev=new Map(),pending=new Set([a]);
 while(pending.size){let last=[...pending].sort((x,y)=>d.get(x)-d.get(y))[0];pending.delete(last);if(last===b){const path=[last];while(prev.has(path[0]))path.unshift(prev.get(path[0]));return pathData(path,travelSpeed(w,k));}
  for(const h of X[last].neighbors){const o=w.site[X[h].site].owner,prior=w.site[X[last].site].owner;if(victim?(o!==k&&o!==victim||prior===victim&&o!==victim):(h!==b&&o!==k))continue;let cost=d.get(last)+travel(X[h]);if(cost<(d.get(h)??Infinity)){d.set(h,cost);prev.set(h,last);pending.add(h);}}}return null;
}
function order(w,k,type,from,to,n,r,t,extra={}){w.orders.push({id:id(w),owner:k,type,from,to,n,start:t,end:t+Math.round(r.hours*H),hexes:r.hexes,legs:r.legs,points:r.points,...extra});}
function retreat(w,k,from,n){if(!n)return;const near=X[S[from].hex].neighbors.map(x=>S[X[x].site]).filter(s=>w.site[s.id].owner===k),dest=near.find(s=>s.type==='town')||near[0];if(dest)w.site[dest.id].troops+=n;else if(player(k))w.realms[k].reserve+=n;}
function sendBack(w,o,n){if(n)order(w,o.owner,'return',o.to,o.from,n,pathData((o.routeHexes||o.hexes).slice().reverse(),travelSpeed(w,o.owner)),o.end,o.victim?{victim:o.victim}:{});}
// Research accelerates the remaining route in place. Attacks resolve against the owner at arrival.
function reachedIndex(o,t){let i=0;for(const leg of o.legs||[]){if(o.start+leg.arrivalHours*H>t)break;i++;}return Math.min(i,(o.hexes?.length||1)-1);}
function permitted(w,o,i){const owner=w.site[X[o.hexes[i]].site].owner,last=i===o.hexes.length-1;
 if(o.type==='march')return true;
 if(o.type==='raid')return owner===o.owner||owner===o.victim;
 if(o.type==='return')return owner===o.owner||!!o.victim&&owner===o.victim||i===0&&!last;
 return !last||owner===o.owner;
}
function redirect(w,o,t){
 const index=reachedIndex(o,t),full=o.routeHexes||o.hexes,offset=full.length-o.hexes.length;let safe=null;
 for(let i=offset+index;i>=0;i--){const s=S[X[full[i]].site];if(w.site[s.id].owner===o.owner){safe=s;break;}}
 const destinations=player(o.owner)?towns(w,o.owner):own(w,o.owner).filter(s=>s.type==='barbarian'||s.type==='town');
 const choices=safe?destinations.map(s=>({s,r:route(w,o.owner,safe.id,s.id)})).filter(x=>x.r).sort((a,b)=>a.r.hours-b.r.hours||a.s.id.localeCompare(b.s.id)):[];
 const c=choices[0];
 if(c){if(c.r.hours>0)order(w,o.owner,'return',safe.id,c.s.id,o.n,c.r,t);else w.site[c.s.id].troops+=o.n;}
 else if(player(o.owner))w.realms[o.owner].reserve+=o.n;
 report(w,o.owner,'Route blocked · '+S[o.to].name+'. '+(c?'Army redirected to '+c.s.name+'.':'Survivors withdrawn to reserve.'),t,null,c?{site:c.s.id}:null);
}
function refreshTerritory(w){
 const owners=G.pressureOwners(X,S,w.site),changed=[];
 for(const [id,owner] of Object.entries(owners)){const v=w.site[id],old=v.owner;if(old===owner)continue;
  if(S[id].type==='land'&&v.troops>0){const n=v.troops;v.troops=0;if(player(old))w.realms[old].reserve+=n;else{const dest=SITES.find(s=>s.type!=='land'&&w.site[s.id].owner===old);if(dest)w.site[dest.id].troops+=n;}}
  v.owner=owner;changed.push(id);
 }w.pressureVersion=1;return changed;
}
export function migrateTerritory(w){if(w.pressureVersion===1)return false;refreshTerritory(w);w.revision++;return true;}
function revalidateCapture(w,hex,t){
 for(const o of [...w.orders]){
  if(o.type==='build'||!o.hexes?.includes(hex))continue;
  const i=o.hexes.indexOf(hex),at=reachedIndex(o,t);
  if(i<at||permitted(w,o,i))continue;
  w.orders=w.orders.filter(x=>x.id!==o.id);redirect(w,o,t);
 }
}
function balance(w,k){if(!player(k))return null;const e=economy(w,k);return {gold:e.gold-e.upkeep,food:e.food-e.consume,innovations:e.innovations,footmen:e.footmen,population:e.pop};}
function delta(before,after){return before&&after?Object.fromEntries(Object.keys(before).map(k=>[k,Math.round((after[k]-before[k])*100)/100])):{};}
function worldNews(w,o,s,old){
 (w.worldEvents??=[]).unshift({id:id(w),msg:'World event · '+REGIONS[o.owner].name+' captured '+s.name+' from '+REGIONS[old].name+'.',t:o.end,category:'world',battle:null,link:{site:s.id}});
 w.worldEvents.splice(100);
}
const strength=(w,k,at,attacking=false,extraTroops=0)=>{
 if(!player(k))return G.neutralWarfareLevel(w.start,at);
 const e=economy(w,k),q=w.realms[k].research;
 return G.combatAttack(q.warfare,w.realms[k].council,e.food,e.consume+extraTroops*R.soldierFood);
};
function encounter(w,e){
 const a=e.attacker,d=e.defender,m=G.deterministicBattle(a.n,d.n,strength(w,a.owner,e.at,true),strength(w,d.owner,e.at,false)),winner=m.won?a:d,loser=m.won?d:a;
 recordWarBattle(w,a.owner,d.owner,m.al,m.dl);
 const counts={a:a.n,d:d.n};winner.n=m.won?m.as:m.ds;w.orders=w.orders.filter(o=>o.id!==loser.id);
 const location=S[winner.to],result={site:location.id,attacker:REGIONS[a.owner].name,defender:REGIONS[d.owner].name,...counts,al:m.al,dl:m.dl,as:m.as,ds:m.ds,won:m.won,p:m.won?1:0,victorSide:m.won?'attacker':'defender',oldOwner:null,newOwner:null,encounter:true,gain:'Mid-path battle · no territory captured',delta:{},retreat:'Defeated army destroyed.',army:winner.n+' surviving footmen continue toward '+location.name+'.'};
 for(const o of [a,d])report(w,o.owner,(o===winner?'Victory':'Defeat')+' · Mid-path battle',e.at,{...result,won:o===winner,p:o===winner?1:0},{site:location.id,...(o===winner?{order:winner.id}:{})});
}

function battle(w,o,raid){
 const t=w.site[o.to],s=S[o.to],old=t.owner;if(!raid&&old===o.owner){if(s.type==='town')t.troops+=o.n;else sendBack(w,o,o.n);return;}if(raid&&old!==o.victim){sendBack(w,o,o.n);return;}
 const beforeA=balance(w,o.owner),beforeD=balance(w,old);
 const a=o.n,d=t.troops,{won,al,dl,as,ds}=globalThis.KingdomsV36.deterministicBattle(a,d,strength(w,o.owner,o.end,true,o.n),strength(w,old,o.end),s.type==='town'?(t.b?.fortification??0):0,s.type==='watchtower'),p=won?1:0;let loot=0;
 if(raid){t.troops=ds;if(won&&player(old)){loot=Math.min(w.realms[old].gold,Math.floor(as*R.raidGold));w.realms[old].gold-=loot;}sendBack(w,o,as);}
 else if(won){retreat(w,old,o.to,ds);if(s.type==='town'&&player(old)){G.destroyCapturedEconomy(t.b);w.orders=w.orders.filter(x=>x.type!=='build'||x.to!==s.id);t.recruitCarry=0;}t.owner=o.owner;t.troops=s.type==='town'?as:0;if(s.type!=='town')sendBack(w,o,as);const changed=refreshTerritory(w);worldNews(w,o,s,old);for(const id of [s.id,...changed])revalidateCapture(w,S[id].hex,o.end);}else{t.troops=ds;sendBack(w,o,as);}
 recordWarBattle(w,o.owner,old,al,dl);
 const result={site:s.id,attacker:REGIONS[o.owner].name,defender:REGIONS[old].name,a,d,al,dl,as,ds,p,won,victorSide:won?'attacker':'defender',oldOwner:old,newOwner:t.owner,raid,gain:raid?loot+' gold looted':won?'Territory captured':'Territory retained',delta:delta(beforeA,balance(w,o.owner)),retreat:'Defeated army destroyed; victorious survivors remain or return according to order type.',army:''};
 report(w,o.owner,(won?'Victory':'Defeat')+' · '+s.name,o.end,result,{site:s.id});report(w,old,(!won?'Victory':'Defeat')+' · '+s.name,o.end,{...result,won:!won,p:1-p,delta:delta(beforeD,balance(w,old))},{site:s.id});
}
function finish(w,o){const t=w.site[o.to];if(o.type==='build'){if(!B.includes(o.building))return;if(t.owner===o.owner){t.b[o.building]=(t.b[o.building]??0)+1;report(w,o.owner,o.building+' completed at '+S[o.to].name+'.',o.end);}else report(w,o.owner,'Construction lost after capture.',o.end);return;}if(o.type==='march'||o.type==='raid'){battle(w,o,o.type==='raid');return;}if(o.type==='return'){if(t.owner===o.owner)t.troops+=o.n;else retreat(w,o.owner,o.to,o.n);return;}if(o.type==='transfer'){if(t.owner===o.owner){t.troops+=o.n;report(w,o.owner,o.n+' footmen reinforced '+S[o.to].name+'.',o.end,null,{site:o.to});}else redirect(w,o,o.end);}}
function launchRaid(w,id,t){let s=S[id],a=w.site[id];w.raids[id]=raidSlot(w,Math.floor(t/(R.raidInterval*H))*R.raidInterval*H+R.raidInterval*H-1);if(a.owner!==s.r)return;let n=Math.floor(a.troops*R.raidFraction);if(n<1)return;const borders=[...new Set(HEXES.filter(h=>w.site[h.site].owner===s.r).flatMap(h=>h.neighbors.map(x=>w.site[X[x].site].owner)))].filter(player);let options=borders.map(k=>{let c=towns(w,k).map(s2=>({id:s2.id,r:route(w,s.r,id,s2.id,k)})).filter(x=>x.r&&x.r.hours>0).sort((a,b)=>a.r.hours-b.r.hours)[0];return c?{k,...c}:null;}).filter(Boolean);if(!options.length)return;let x=options[Math.floor(rand(w)*options.length)];a.troops-=n;order(w,s.r,'raid',id,x.id,n,x.r,t,{victim:x.k});}
export function detectionHours(w,k){const a=w.realms[k];return Math.max(0,R.baseDetection*(1+(a.council.seats.spymaster?R.spymaster:0))*researchMultiplier('intelligence',a.research.intelligence));}
function detectionAt(w,k,o,d){
 if(o.owner===k||!['march','raid'].includes(o.type)||o.type==='raid'&&o.victim!==k||w.intel?.[k]?.[o.id]!==undefined)return Infinity;
 const leg=o.legs?.find(l=>G.intelligenceOrigin(X[l.hex],S,w.site,k));
 return leg?Math.max(o.start,Math.round(o.start+(leg.arrivalHours-d)*H)):Infinity;
}
function detectionEvents(w){const active=w.orders.filter(o=>['march','raid'].includes(o.type));if(!active.length)return [];return REALMS.flatMap(k=>{const d=detectionHours(w,k);return active.map(o=>({k,o,at:detectionAt(w,k,o,d)})).filter(x=>Number.isFinite(x.at)&&x.at<x.o.end);});}
function detect(w,t){
 let changed=false;w.intel??={};const live=new Set(w.orders.map(o=>o.id));
 for(const k of REALMS){const intel=w.intel[k]??={};for(const key of Object.keys(intel))if(!live.has(key))delete intel[key];}
 for(const {k,o,at} of detectionEvents(w)){if(at>t||o.end<=t)continue;
  w.intel[k][o.id]=Math.max(o.start,t);
  report(w,k,'Intelligence · '+o.n+' '+REGIONS[o.owner].name+' troops detected approaching '+S[o.to].name+'.',t,null,{order:o.id,site:o.to});w.realms[k].reports[0].category='intelligence';changed=true;
 }
 return changed;
}
export function nextEvent(w){return Math.min(w.nextTick,...w.orders.map(o=>o.end),...Object.values(w.raids),...detectionEvents(w).map(x=>Math.max(w.processedThrough,x.at)),G.nextEncounter(w.orders,w.processedThrough)?.at??Infinity);}
export function advance(w,now,limit=500){
 if(!Number.isSafeInteger(now)||now<w.processedThrough)fail('Invalid server clock');
 let steps=0;
 // Older campaigns acquire detection state lazily, without resetting their worlds.
 if(detect(w,w.processedThrough)){w.revision++;steps++;}
 while(nextEvent(w)<=now&&steps<limit){
  const t=nextEvent(w);
  if(t===w.nextTick){tick(w,t);w.nextTick+=H;}
  else{const meet=G.nextEncounter(w.orders,w.processedThrough),raid=Object.entries(w.raids).find(([,due])=>due===t);
   if(meet?.at===t)encounter(w,meet);else if(raid)launchRaid(w,raid[0],t);
   else{const i=w.orders.findIndex(o=>o.end===t);if(i>=0){const [o]=w.orders.splice(i,1);finish(w,o);}}
  }
  detect(w,t);w.revision++;w.processedThrough=t;steps++;
 }
 const caughtUp=nextEvent(w)>now;if(caughtUp)w.processedThrough=now;return {caughtUp,steps,nextEvent:nextEvent(w)};
}
export function apply(w,k,kind,p,t){
 if(!player(k)||!p||typeof p!=='object'||Array.isArray(p)||t!==w.processedThrough||nextEvent(w)<=t)fail('Campaign is not ready.');const a=w.realms[k];
 if(kind==='BUILD'){if(!Object.hasOwn(S,p.siteId))fail('Unknown site.');let s=S[p.siteId],v=w.site[s.id],b=p.building;if(s.type!=='town'||v.owner!==k||!B.includes(b))fail('Invalid construction.');const level=v.b[b]??0;if(level>=tier(v.pop)||w.orders.some(o=>o.type==='build'&&o.to===s.id))fail('Town busy or maximum level.');const cost=buildCost(level+1,v.b);if(a.gold<cost)fail('Insufficient resources.');a.gold-=cost;let minutes=G.constructionMinutes(R.buildMinutes+R.buildQuadratic*level**2,a.council);w.orders.push({id:id(w),owner:k,type:'build',to:s.id,building:b,start:t,end:t+minutes*60000});}
 else if(kind==='RESEARCH'){if(!Q.includes(p.key))fail('Invalid innovation.');let level=a.research[p.key]||0,cost=Math.floor(R.researchCost*(level+1)*1.17**level);if(a.innovations<cost)fail('Insufficient innovations.');a.innovations-=cost;a.research[p.key]=level+1;if(p.key==='logistics')for(const o of w.orders)if(o.owner===k)G.accelerateMarch(o,t,researchMultiplier('logistics',level),researchMultiplier('logistics',level+1));}
 else if(kind==='SABOTAGE'){
  const o=w.orders.find(x=>x.id===p.orderId&&x.owner!==k&&['march','raid'].includes(x.type));
  if(!o||w.intel?.[k]?.[o.id]===undefined||!G.sabotageEligible(o,t)||!player(o.owner)&&!G.neutralMarchInSight(o,t,G.intelligenceReach(X,w.site,k,detectionHours(w,k),travel,S)))fail('Army is not currently detectable.');
  const s=G.sabotageMarch(o,t,k,a,p.expectedCost),msg='Sabotage · '+REGIONS[k].name+' slowed '+REGIONS[o.owner].name+' army approaching '+S[o.to].name+'. '+G.sabotageCalculation(s);
  for(const realm of [k,o.owner])if(player(realm)){report(w,realm,msg,t,null,{order:o.id,site:o.to,tab:realm===k?'Intrigue':'Army'});w.realms[realm].reports[0].category='sabotage';}
 }
 else if(kind==='COUNCIL'){let role=p.role,i=p.id;if(!C.includes(role)||!['','aldric','elara'].includes(i))fail('Invalid council appointment.');globalThis.KingdomsV36.councilAppointment(a.council,role,i,t);}
 else if(kind==='ATTACK'||kind==='TRANSFER'){if(!Object.hasOwn(S,p.from)||!Object.hasOwn(S,p.to))fail('Unknown site.');let from=S[p.from],to=S[p.to],n=p.n;if(from.id===to.id||from.type!=='town'||w.site[from.id].owner!==k||!Number.isSafeInteger(n)||n<1||n>w.site[from.id].troops)fail('Invalid troop order.');if(kind==='ATTACK'){if(to.type==='land'||w.site[to.id].owner===k)fail('Invalid frontier target.');}else if(to.type!=='town'||w.site[to.id].owner!==k)fail('Invalid reinforcement target.');let path=route(w,k,from.id,to.id);if(!path||!path.hours||path.legs.length>8)fail('Location is outside movement range.');w.site[from.id].troops-=n;order(w,k,kind==='ATTACK'?'march':'transfer',from.id,to.id,n,path,t);report(w,k,n+' footmen dispatched to '+to.name+'.',t,null,{order:w.orders.at(-1).id,site:to.id});}
 else fail('Unsupported command.');detect(w,t);w.revision++;return {ok:true};
}
// Private hostile projection starts at detection, not the original departure point.
function spottedOrder(o,t){
 t=Math.max(t,o.start);const elapsed=Math.max(0,(t-o.start)/H),legs=o.legs||[];
 let i=legs.findIndex(l=>elapsed<l.arrivalHours);if(i<0)i=legs.length-1;
 if(i<0)return null;
 const leg=legs[i],f=clamp((elapsed-(leg.arrivalHours-leg.hours))/leg.hours,0,1),a=o.points[i],b=o.points[i+1],p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
 const remaining=legs.slice(i).map((l,j)=>({hex:l.hex,hours:j===0?l.arrivalHours-elapsed:l.hours,arrivalHours:l.arrivalHours-elapsed}));
 return {id:o.id,owner:o.owner,type:o.type,from:X[o.hexes[i]].site,to:o.to,n:o.n,start:t,end:o.end,points:[p,...o.points.slice(i+1)],hexes:o.hexes.slice(i),legs:remaining,spotted:true,...(o.victim?{victim:o.victim}:{})};
}
export function view(w,k,now){
 if(!player(k))fail('Invalid kingdom.');const a=w.realms[k],d=detectionHours(w,k);const reach=G.intelligenceReach(X,w.site,k,d,travel,S),inSight=s=>reach.has(s.hex);
 const site=Object.fromEntries(SITES.map(s=>{const v=w.site[s.id];return [s.id,v.owner===k?{owner:v.owner,pop:v.pop,troops:v.troops,b:copy(v.b)}:{owner:v.owner,pop:v.pop,...(s.type!=='land'?(inSight(s)?{publicTroops:v.troops}:{intelHidden:true}):{})}];}));
 const visible=w.orders.filter(o=>o.owner===k||w.intel?.[k]?.[o.id]!==undefined&&o.end>now&&o.type!=='build'&&(player(o.owner)||G.neutralMarchInSight(o,now,reach)));
 const strengthCache=new Map(),forecastStrength=(realm,at,attack)=>{const key=realm+'|'+attack;if(!player(realm))return strength(w,realm,at,attack);if(!strengthCache.has(key))strengthCache.set(key,strength(w,realm,at,attack));return strengthCache.get(key);};
 const forecasts=G.committedForecasts({realm:k,orderList:visible,siteFor:id=>S[id],stateFor:id=>w.site[id],player,strength:forecastStrength,nextTick:w.nextTick,rateFor:(s,owner,level)=>s.type==='town'&&player(owner)?output('barracks',level):s.type==='barbarian'&&owner===s.r?R.barracksOutput*R.barbRecruit:0,modern:false});
 const encounters=G.encounterForecasts(visible,now,forecastStrength);
 const orders=visible.flatMap(o=>{const forecast=encounters.get(o.id)||(site[o.to]?.intelHidden&&!player(w.site[o.to]?.owner)?undefined:forecasts.get(o.id)),v=o.owner===k?copy(o):spottedOrder(o,w.intel[k][o.id]);return v?[{...v,...(o.sabotage?{sabotaged:true,...(o.owner===k||o.sabotage.by===k?{sabotage:copy(o.sabotage)}:{})}:{}),...(o.owner!==k?{sabotageAvailable:['march','raid'].includes(o.type)&&!o.sabotage&&G.sabotageEligible(o,now)}:{}),...(forecast?{forecast}:{})}]:[];});
 return {version:w.version,warStats:copy(warStats(w)),globalStats:globalThis.KingdomsGlobalStats.aggregate({realms:REALMS,sites:SITES,hexes:HEXES,siteState:w.site,orders:w.orders,researchKeys:Q,researchFor:realm=>w.realms[realm].research,goldFor:realm=>{const e=economy(w,realm);return e.gold-e.upkeep},reserveFor:realm=>w.realms[realm].reserve}),realm:k,start:w.start,serverNow:now,nextTick:w.nextTick,revision:w.revision,site,orders,resources:{gold:a.gold,food:0,innovations:a.innovations},research:Object.fromEntries(Q.map(key=>[key,a.research[key]||0])),council:copy(a.council),reserve:a.reserve,reports:copy(a.reports),worldEvents:copy(w.worldEvents||[]),income:economy(w,k),detectionHours:d};
}
