import {RULES as R,SITES as BASE_SITES,HEXES,REALMS,REGIONS} from './world-v36.mjs';
const G=globalThis.KingdomsV36;
export const H=3600000;
const X=Object.fromEntries(HEXES.map(h=>[h.id,h]));
const baseIds=new Set(BASE_SITES.map(s=>s.id)),emptyLayout=Object.freeze({}),contexts=new WeakMap();
function context(w){
 const layout=w.layout||emptyLayout;let ctx=contexts.get(layout);if(ctx)return ctx;
 for(const id of Object.keys(layout))if(!baseIds.has(id))throw Error('Unknown layout site');
 const sites=Object.freeze(BASE_SITES.map(base=>{const p=layout[base.id];return Object.freeze(p?{...base,type:p.type,name:p.name,r:p.r??base.r,neutralResource:p.neutralResource??false}:{...base});}));
 ctx=Object.freeze({sites,byId:Object.freeze(Object.fromEntries(sites.map(s=>[s.id,s])))});contexts.set(layout,ctx);return ctx;
}
const B=['barracks','academy','granary','tradepost'],Q=globalThis.KingdomsV36.innovationKeys,A=['amb1','amb2','amb3'],C=['marshal','treasurer','steward','loremaster','spymaster',...A];
const player=k=>REALMS.includes(k),own=(w,k)=>context(w).sites.filter(s=>w.site[s.id].owner===k),towns=(w,k)=>own(w,k).filter(s=>s.type==='town'),tier=p=>p<=R.tier1?1:p<=R.tier2?2:p<=R.tier3?3:p<=R.tier4?4:5,size=(w,k)=>towns(w,k).reduce((n,s)=>n+tier(w.site[s.id].pop)**2,0),pop=(w,k)=>towns(w,k).reduce((n,s)=>n+w.site[s.id].pop,0);
const copy=x=>JSON.parse(JSON.stringify(x)),clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),fail=m=>{throw Error(m);};
function rand(w){let x=w.random>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;w.random=x>>>0;return w.random/4294967296;}
function id(w){return String(++w.sequence);}
function report(w,k,msg,t,battle=null,link=null){if(player(k)){w.realms[k].reports.unshift({id:id(w),msg,t,battle,link});w.realms[k].reports.splice(200);}}
const researchMultiplier=globalThis.KingdomsV36.innovationMultiplier;
function output(k,l){return Math.max(0,(R[k+'Output']||0)*(l||0));}
function buildCost(level){return Math.max(0,Math.round(R.buildGold+R.buildGoldQuadratic*(level-1)**2));}
function raidSlot(w,t){let hours=w.seedSettings?.raidInterval??R.raidInterval,interval=hours*H;if(w.seedSettings){const day=t===w.start?0:Math.floor((t-w.start-1)/interval)+1;return w.start+day*interval+(1+Math.floor(rand(w)*hours))*H;}let base=Math.floor(t/interval)*interval,slot=base+Math.floor(rand(w)*hours)*H;return slot>t?slot:base+interval+Math.floor(rand(w)*hours)*H;}
export function createWorld(now,seed,seedSettings={}){
 if(!Number.isSafeInteger(now)||now<0)fail('Invalid server clock');
 const w={version:2,start:now,processedThrough:now,nextTick:Math.floor(now/H)*H+H,revision:0,sequence:0,random:(seed>>>0)||1,site:{},realms:{},orders:[],raids:{},intel:{},worldEvents:[],settlementVersion:43,seedSettings:G.validateCampaignSettings(seedSettings)};
 const {layout,pops}=G.campaignLayout(BASE_SITES,HEXES,REGIONS,w.seedSettings,()=>rand(w));w.layout=layout;
 for(const k of REALMS){
  w.realms[k]={gold:R.startGold,innovations:R.startInnovations,research:Object.fromEntries(Q.map(x=>[x,0])),council:{seats:{},partners:{},locks:{}},reserve:0,reports:[]};}
 const cfg=w.seedSettings;
 for(const base of BASE_SITES){const s={...base,...layout[base.id]},p=player(s.r),t=s.type==='town';w.site[s.id]={owner:s.r,pop:s.type==='barbarian'?0:t?pops[s.id]:s.type==='land'?0:s.pop,troops:s.type==='barbarian'?cfg.barbWarriors:p?(s.id===s.r+'0'?cfg.capitalTroops:s.type==='watchtower'?cfg.towerTroops:t?cfg.otherTownTroops:0):t?Math.round(pops[s.id]*cfg.neutralGarrisonRate):s.type==='land'?0:cfg.seedSiteDefense,recruitCarry:0,popCarry:0,b:{barracks:p&&s.id===s.r+'0'?R.startBarracks:0,academy:p&&s.id===s.r+'0'?R.startAcademy:0,granary:p&&t?R.startGranary:0,tradepost:p&&s.id===s.r+'0'?R.startTradepost:0}};if(s.type==='barbarian')w.raids[s.id]=raidSlot(w,now);}
 return w;
}
export function economy(w,k){
 const a=w.realms[k],c=a.council.seats,list=own(w,k),total=size(w,k);let trade=0;
 for(const role of A)if(c[role])trade+=Math.floor(R.tradeFactor*Math.sqrt(total*size(w,a.council.partners[role])));
 return globalThis.KingdomsV36.realmEconomy({sites:list,site:w.site,rules:R,research:a.research,trade,goldBonus:c.treasurer?R.treasurer:0,foodBonus:c.steward?R.steward:0,knowledgeBonus:c.loremaster?R.loremaster:0,neutralFlat:true});
}
function tick(w,t){
 const grow=t>=w.start+24*H&&Math.floor((t-w.start)/(24*H))>Math.floor((t-H-w.start)/(24*H));
 for(const [k,e] of REALMS.map(k=>[k,economy(w,k)])){const a=w.realms[k];a.gold=Math.max(0,a.gold+e.gold);a.innovations+=e.innovations;for(const s of towns(w,k)){let v=w.site[s.id];if(grow)v.pop+=e.growth[s.id];v.recruitCarry+=output('barracks',v.b.barracks);let n=Math.floor(v.recruitCarry+1e-9);v.troops+=n;v.recruitCarry-=n;}}
 if(grow)for(const s of context(w).sites){const v=w.site[s.id];if(s.type==='town'&&!player(v.owner))v.pop+=globalThis.KingdomsV36.neutralGain(v.pop,R.populationGrowth,R.neutralFoodDeficit);}
 for(const s of context(w).sites.filter(s=>s.type==='barbarian')){const v=w.site[s.id];if(v.owner!==s.r)continue;if(!w.seedSettings){v.popCarry+=R.barbBaseGrowth*R.barbGrowth;let p=Math.floor(v.popCarry);v.pop+=p;v.popCarry-=p;}v.recruitCarry+=w.seedSettings?.barbRecruitHourly??(R.barracksOutput*R.barbRecruit);let n=Math.floor(v.recruitCarry);v.troops+=n;v.recruitCarry-=n;}
}
const travel=h=>Math.max(.25,R.travel+(h.road?R.roadMod:0)+(R[h.terrain+'Mod']||0)+(h.travelModifiers||[]).reduce((n,m)=>n+(Number(m.hours)||0),0));
const travelSpeed=(w,k)=>player(k)?researchMultiplier('logistics',w.realms[k].research.logistics):1;
function pathData(path,speed=1){let hours=0;const legs=path.slice(1).map(hex=>{const h=Math.max(1,Math.round(travel(X[hex])*H/speed))/H;hours+=h;return {hex,hours:h,arrivalHours:hours};}),points=path.map(h=>[X[h].x,X[h].y]);return {hours,hexes:path,legs,points};}
export function logistics(w,k){return R.logisticsBase;}
export function expeditionRoute(w,k,from,to){if(!context(w).byId[from]||!context(w).byId[to]||context(w).byId[from].type==='land'||context(w).byId[to].type==='land'||w.site[from].owner!==k||from===to)return null;const p=G.pathTo(G.paths(X,context(w).byId[from].hex,logistics(w,k)),context(w).byId[to].hex);return p?pathData(p,travelSpeed(w,k)):null;}
export function route(w,k,from,to,victim=null){
 if(!Object.hasOwn(context(w).byId,from)||!Object.hasOwn(context(w).byId,to))return null;const a=context(w).byId[from].hex,b=context(w).byId[to].hex,d=new Map([[a,0]]),prev=new Map(),pending=new Set([a]);
 while(pending.size){let last=[...pending].sort((x,y)=>d.get(x)-d.get(y))[0];pending.delete(last);if(last===b){const path=[last];while(prev.has(path[0]))path.unshift(prev.get(path[0]));return pathData(path,travelSpeed(w,k));}
  for(const h of X[last].neighbors){const o=w.site[X[h].site].owner,prior=w.site[X[last].site].owner;if(victim?(o!==k&&o!==victim||prior===victim&&o!==victim):(h!==b&&o!==k))continue;let cost=d.get(last)+travel(X[h]);if(cost<(d.get(h)??Infinity)){d.set(h,cost);prev.set(h,last);pending.add(h);}}}return null;
}
function order(w,k,type,from,to,n,r,t,extra={}){w.orders.push({id:id(w),owner:k,type,from,to,n,start:t,end:t+Math.round(r.hours*H),hexes:r.hexes,legs:r.legs,points:r.points,...extra});}
function retreat(w,k,from,n){if(!n)return;if(w.seedSettings&&!player(k)&&['mine','harbor','forest'].includes(context(w).byId[from].type))return;const eligible=s=>s.type!=='land'&&(!w.seedSettings||player(k)||['town','barbarian'].includes(s.type));const near=X[context(w).byId[from].hex].neighbors.map(x=>context(w).byId[X[x].site]).filter(s=>w.site[s.id].owner===k&&eligible(s)),dest=near.find(s=>s.type==='town')||near[0]||own(w,k).filter(s=>eligible(s)&&s.id!==from).sort((a,b)=>Math.hypot(a.x-context(w).byId[from].x,a.y-context(w).byId[from].y)-Math.hypot(b.x-context(w).byId[from].x,b.y-context(w).byId[from].y)||a.id.localeCompare(b.id))[0];if(dest)w.site[dest.id].troops+=n;else if(player(k))w.realms[k].reserve+=n;}
function sendBack(w,o,n){if(n)order(w,o.owner,'return',o.to,o.from,n,pathData(o.hexes.slice().reverse(),travelSpeed(w,o.owner)),o.end,o.victim?{victim:o.victim}:{});}
// Movement is scheduled once; only a capture affecting a remaining route triggers rerouting.
function reachedIndex(o,t){let i=0;for(const leg of o.legs||[]){if(o.start+leg.arrivalHours*H>t)break;i++;}return Math.min(i,(o.hexes?.length||1)-1);}
function permitted(w,o,i){const owner=w.site[X[o.hexes[i]].site].owner,last=i===o.hexes.length-1;
 if(o.type==='march')return true; // Attack resolves against current owner at destination.
 if(o.type==='transfer')return !last||owner===o.owner;
 if(o.type==='raid')return owner===o.owner||owner===o.victim;
 if(o.type==='return'&&player(o.owner))return !last||owner===o.owner;
 if(o.type==='return')return owner===o.owner||!!o.victim&&owner===o.victim||i===0&&!last;
 return owner===o.owner;
}
function redirect(w,o,t){
 const index=reachedIndex(o,t);let safe=null;
 for(let i=index;i>=0;i--){const s=context(w).byId[X[o.hexes[i]].site];if(w.site[s.id].owner===o.owner){safe=s;break;}}
 const destinations=player(o.owner)?own(w,o.owner).filter(s=>s.type!=='land'):own(w,o.owner).filter(s=>s.type==='barbarian'||s.type==='town');
 const choices=safe?destinations.map(s=>({s,r:route(w,o.owner,safe.id,s.id)})).filter(x=>x.r).sort((a,b)=>a.r.hours-b.r.hours||a.s.id.localeCompare(b.s.id)):[];
 const c=choices[0];
 if(c){if(c.r.hours>0)order(w,o.owner,'return',safe.id,c.s.id,o.n,c.r,t);else w.site[c.s.id].troops+=o.n;}
 else if(player(o.owner))w.realms[o.owner].reserve+=o.n;
 report(w,o.owner,'Route blocked · '+context(w).byId[o.to].name+'. '+(c?'Army redirected to '+c.s.name+'.':'Survivors withdrawn to reserve.'),t,null,c?{site:c.s.id}:null);
}
function revalidateCapture(w,hex,t){
 for(const o of [...w.orders]){
  if(o.type==='build'||!o.hexes?.includes(hex))continue;
  const i=o.hexes.indexOf(hex),at=reachedIndex(o,t);
  if(i<at||permitted(w,o,i))continue;
  w.orders=w.orders.filter(x=>x.id!==o.id);redirect(w,o,t);
 }
}
function balance(w,k){if(!player(k))return null;const e=economy(w,k);return {gold:e.gold,food:e.food-e.consume,innovations:e.innovations,footmen:e.footmen,population:e.pop};}
function delta(before,after){return before&&after?Object.fromEntries(Object.keys(before).map(k=>[k,Math.round((after[k]-before[k])*100)/100])):{};}
function worldNews(w,o,s,old,count=1){
 (w.worldEvents??=[]).unshift({id:id(w),msg:'World event · '+REGIONS[o.owner].name+' captured '+s.name+' from '+REGIONS[old].name+' · '+count+' hex'+(count===1?'':'es')+' claimed.',t:o.end,category:'world',battle:null,link:{site:s.id}});
 w.worldEvents.splice(100);
}
const strength=(w,k)=>player(k)?(1+(w.realms[k].council.seats.marshal?R.marshal:0))*researchMultiplier('warfare',w.realms[k].research.warfare):1;
function battle(w,o,raid){
 const t=w.site[o.to],s=context(w).byId[o.to],old=t.owner;if(!raid&&old===o.owner){if(s.type!=='land')t.troops+=o.n;else sendBack(w,o,o.n);return;}if(raid&&old!==o.victim){sendBack(w,o,o.n);return;}
 const beforeA=balance(w,o.owner),beforeD=balance(w,old);
 const a=o.n,d=t.troops,power=a*strength(w,o.owner),def=d*strength(w,old)+R.defenderBase+(s.type==='town'?R['fort'+tier(t.pop)]:0),p=power**R.oddsExponent/(power**R.oddsExponent+def**R.oddsExponent),won=rand(w)<p;
 function loss(n,opp,yes,pow){if(n<=0||opp<=0)return 0;let low=clamp(R[yes?'winLow':'loseLow']+R[yes?'winPressure':'losePressure']*opp/(pow+opp),0,R.lossCap),high=clamp(low+R[yes?'winSpread':'loseSpread'],low,R.lossCap),l=Math.min(n-1,Math.round(n*low)),h=Math.min(n-1,Math.round(n*high));return l+Math.floor(rand(w)*(h-l+1));}
 const al=loss(a,def,won,power),dl=loss(d,power,!won,def),as=a-al,ds=d-dl;let loot=0;
 if(raid){t.troops=ds;if(won&&player(old)){loot=Math.min(w.realms[old].gold,Math.floor(as*R.raidGold));w.realms[old].gold-=loot;}sendBack(w,o,as);}
 else if(won){retreat(w,old,o.to,ds);const claimed=G.capturePlan(X,context(w).byId,w.site,o.owner,s.id,o.owner+'0');for(const id of claimed){w.site[id].owner=o.owner;if(id!==s.id)w.site[id].troops=0;}t.troops=as;worldNews(w,o,s,old,claimed.length);for(const id of claimed)revalidateCapture(w,context(w).byId[id].hex,o.end);}else{t.troops=ds;sendBack(w,o,as);}
 const result={site:s.id,attacker:REGIONS[o.owner].name,defender:REGIONS[old].name,a,d,al,dl,as,ds,p,won,oldOwner:old,newOwner:t.owner,raid,gain:raid?loot+' gold looted':won?'Territory captured':'Territory retained',delta:delta(beforeA,balance(w,o.owner)),retreat:'Surviving troops retreat or return',army:''};
 report(w,o.owner,(won?'Victory':'Defeat')+' · '+s.name,o.end,result,{site:s.id});report(w,old,(!won?'Victory':'Defeat')+' · '+s.name,o.end,{...result,won:!won,p:1-p,delta:delta(beforeD,balance(w,old))},{site:s.id});
}
function finish(w,o){const t=w.site[o.to];if(o.type==='build'){if(!B.includes(o.building))return;if(t.owner===o.owner){t.b[o.building]++;report(w,o.owner,o.building+' completed at '+context(w).byId[o.to].name+'.',o.end);}else report(w,o.owner,'Construction lost after capture.',o.end);return;}if(o.type==='march'||o.type==='raid'){battle(w,o,o.type==='raid');return;}if(o.type==='return'){if(t.owner===o.owner)t.troops+=o.n;else retreat(w,o.owner,o.to,o.n);return;}if(o.type==='transfer'){if(t.owner===o.owner){t.troops+=o.n;report(w,o.owner,o.n+' footmen reinforced '+context(w).byId[o.to].name+'.',o.end,null,{site:o.to});}else redirect(w,o,o.end);}}
function launchRaid(w,id,t){let s=context(w).byId[id],a=w.site[id];const interval=(w.seedSettings?.raidInterval??R.raidInterval)*H,origin=w.seedSettings?w.start:0;w.raids[id]=raidSlot(w,w.seedSettings?t:origin+(Math.floor((t-origin)/interval)+1)*interval-1);if(a.owner!==s.r)return;let n=Math.floor(a.troops*(w.seedSettings?.raidFraction??R.raidFraction));if(n<1)return;const borders=[...new Set(HEXES.filter(h=>w.site[h.site].owner===s.r).flatMap(h=>h.neighbors.map(x=>w.site[X[x].site].owner)))].filter(player);let options=borders.map(k=>{let c=towns(w,k).map(s2=>({id:s2.id,r:route(w,s.r,id,s2.id,k)})).filter(x=>x.r&&x.r.hours>0).sort((a,b)=>a.r.hours-b.r.hours)[0];return c?{k,...c}:null;}).filter(Boolean);if(!options.length)return;let x=options[Math.floor(rand(w)*options.length)];a.troops-=n;order(w,s.r,'raid',id,x.id,n,x.r,t,{victim:x.k});}
export function detectionHours(w,k){const a=w.realms[k];return Math.max(0,R.baseDetection*(1+(a.council.seats.spymaster?R.spymaster:0))*researchMultiplier('intelligence',a.research.intelligence));}
function detectionAt(w,k,o,d){
 if(o.owner===k||!['march','raid'].includes(o.type)||o.type==='raid'&&o.victim!==k||w.intel?.[k]?.[o.id]!==undefined)return Infinity;
 const leg=o.legs?.find(l=>w.site[X[l.hex].site].owner===k);
 return leg?Math.max(o.start,Math.round(o.start+(leg.arrivalHours-d)*H)):Infinity;
}
function detectionEvents(w){const active=w.orders.filter(o=>['march','raid'].includes(o.type));if(!active.length)return [];return REALMS.flatMap(k=>{const d=detectionHours(w,k);return active.map(o=>({k,o,at:detectionAt(w,k,o,d)})).filter(x=>Number.isFinite(x.at)&&x.at<x.o.end);});}
function detect(w,t){
 let changed=false;w.intel??={};const live=new Set(w.orders.map(o=>o.id));
 for(const k of REALMS){const intel=w.intel[k]??={};for(const key of Object.keys(intel))if(!live.has(key))delete intel[key];}
 for(const {k,o,at} of detectionEvents(w)){if(at>t||o.end<=t)continue;
  w.intel[k][o.id]=Math.max(o.start,t);
  report(w,k,'Intelligence · '+o.n+' '+REGIONS[o.owner].name+' troops detected approaching '+context(w).byId[o.to].name+'.',t,null,{order:o.id,site:o.to});w.realms[k].reports[0].category='intelligence';changed=true;
 }
 return changed;
}
export function nextEvent(w){return Math.min(w.nextTick,...w.orders.map(o=>o.end),...Object.values(w.raids),...detectionEvents(w).map(x=>Math.max(w.processedThrough,x.at)));}
export function advance(w,now,limit=500){
 if(!Number.isSafeInteger(now)||now<w.processedThrough)fail('Invalid server clock');
 let steps=0;
 // Older campaigns acquire detection state lazily, without resetting their worlds.
 if(detect(w,w.processedThrough)){w.revision++;steps++;}
 while(nextEvent(w)<=now&&steps<limit){
  const t=nextEvent(w);
  if(t===w.nextTick){tick(w,t);w.nextTick+=H;}
  else{const raid=Object.entries(w.raids).find(([,due])=>due===t);
   if(raid)launchRaid(w,raid[0],t);
   else{const i=w.orders.findIndex(o=>o.end===t);if(i>=0){const [o]=w.orders.splice(i,1);finish(w,o);}}
  }
  detect(w,t);w.revision++;w.processedThrough=t;steps++;
 }
 const caughtUp=nextEvent(w)>now;if(caughtUp)w.processedThrough=now;return {caughtUp,steps,nextEvent:nextEvent(w)};
}
export function apply(w,k,kind,p,t){
 if(!player(k)||!p||typeof p!=='object'||Array.isArray(p)||t!==w.processedThrough||nextEvent(w)<=t)fail('Campaign is not ready.');const a=w.realms[k];
 if(kind==='BUILD'){if(!Object.hasOwn(context(w).byId,p.siteId))fail('Unknown site.');let s=context(w).byId[p.siteId],v=w.site[s.id],b=p.building;if(s.type!=='town'||v.owner!==k||!B.includes(b))fail('Invalid construction.');if(v.b[b]>=tier(v.pop)+1||w.orders.some(o=>o.type==='build'&&o.to===s.id))fail('Town busy or maximum level.');const cost=buildCost(v.b[b]+1);if(a.gold<cost)fail('Insufficient resources.');a.gold-=cost;let minutes=Math.max(1,Math.round(R.buildMinutes+R.buildQuadratic*v.b[b]**2));w.orders.push({id:id(w),owner:k,type:'build',to:s.id,building:b,start:t,end:t+minutes*60000});}
 else if(kind==='RESEARCH'){if(!Q.includes(p.key))fail('Invalid innovation.');let level=a.research[p.key]||0,cost=Math.floor(R.researchCost*(level+1)*1.17**level);if(a.innovations<cost)fail('Insufficient innovations.');a.innovations-=cost;a.research[p.key]=level+1;}
 else if(kind==='COUNCIL'){let role=p.role,i=p.id;if(!C.includes(role)||!['','aldric','elara'].includes(i))fail('Invalid council appointment.');if(i&&A.includes(role)){let partner=a.council.partners[role];if(!partner||!size(w,partner)||partner===k||A.some(x=>x!==role&&a.council.seats[x]&&a.council.seats[x]!==i&&a.council.partners[x]===partner))fail('Select a distinct foreign trade partner.');}globalThis.KingdomsV36.councilAppointment(a.council,role,i,t);}
 else if(kind==='PARTNER'){let role=p.role,partner=p.partner;if(!A.includes(role)||typeof partner!=='string')fail('Invalid trade appointment.');if(partner&&(!Object.hasOwn(REGIONS,partner)||partner===k||!size(w,partner)||A.some(x=>x!==role&&a.council.seats[x]&&a.council.partners[x]===partner)))fail('Invalid trade partner.');globalThis.KingdomsV36.councilTradePartner(a.council,role,partner,t);}
 else if(kind==='ATTACK'||kind==='TRANSFER'){if(!Object.hasOwn(context(w).byId,p.from)||!Object.hasOwn(context(w).byId,p.to))fail('Unknown site.');let from=context(w).byId[p.from],to=context(w).byId[p.to],n=p.n;if(from.id===to.id||from.type==='land'||to.type==='land'||w.site[from.id].owner!==k||!Number.isSafeInteger(n)||n<1||n>w.site[from.id].troops)fail('Invalid troop order.');if(kind==='ATTACK'){if(w.site[to.id].owner===k||w.orders.some(o=>o.type==='march'&&o.owner===k&&o.to===to.id))fail('Invalid frontier target.');}else if(w.site[to.id].owner!==k)fail('Invalid reinforcement target.');let path=expeditionRoute(w,k,from.id,to.id);if(!path||!path.hours)fail('Location is outside movement range.');w.site[from.id].troops-=n;order(w,k,kind==='ATTACK'?'march':'transfer',from.id,to.id,n,path,t);report(w,k,n+' footmen dispatched to '+to.name+'.',t,null,{order:w.orders.at(-1).id,site:to.id});}
 else fail('Unsupported command.');detect(w,t);w.revision++;return {ok:true};
}
// Private hostile projection starts at detection, not the original departure point.
function spottedOrder(o,t){
 const elapsed=Math.max(0,(t-o.start)/H),legs=o.legs||[];
 let i=legs.findIndex(l=>elapsed<l.arrivalHours);if(i<0)i=legs.length-1;
 if(i<0)return null;
 const leg=legs[i],f=clamp((elapsed-(leg.arrivalHours-leg.hours))/leg.hours,0,1),a=o.points[i],b=o.points[i+1],p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
 const remaining=legs.slice(i).map((l,j)=>({hex:l.hex,hours:j===0?l.arrivalHours-elapsed:l.hours,arrivalHours:l.arrivalHours-elapsed}));
 return {id:o.id,owner:o.owner,type:o.type,from:X[o.hexes[i]].site,to:o.to,n:o.n,start:t,end:o.end,points:[p,...o.points.slice(i+1)],hexes:o.hexes.slice(i),legs:remaining,spotted:true};
}
export function view(w,k,now){
 if(!player(k))fail('Invalid kingdom.');const a=w.realms[k],d=detectionHours(w,k);
 const site=Object.fromEntries(context(w).sites.map(s=>{const v=w.site[s.id];return [s.id,v.owner===k?{owner:v.owner,pop:v.pop,troops:v.troops,b:copy(v.b)}:{owner:v.owner,pop:v.pop,...(!player(v.owner)?{publicTroops:v.troops}:{})}];}));
 const orders=w.orders.flatMap(o=>{if(o.owner===k)return [copy(o)];const at=w.intel?.[k]?.[o.id];if(at===undefined||o.end<=now)return [];const v=spottedOrder(o,at);return v?[v]:[];});
 return {version:w.version,layout:w.layout??{},seedSettings:w.seedSettings??null,realm:k,start:w.start,serverNow:now,nextTick:w.nextTick,revision:w.revision,site,orders,resources:{gold:a.gold,innovations:a.innovations},research:Object.fromEntries(Q.map(key=>[key,a.research[key]||0])),council:copy(a.council),reserve:a.reserve,reports:copy(a.reports),worldEvents:copy(w.worldEvents||[]),income:economy(w,k),detectionHours:d,logistics:logistics(w,k)};
}

