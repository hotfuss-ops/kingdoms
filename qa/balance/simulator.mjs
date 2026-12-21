/*
 * Offline balance lab. Only the authoritative engine mutates simulated worlds.
 * Never imports Worker, storage, network or browser code.
 */
import * as E from '../../multiplayer/engine-v36.mjs';
const G=globalThis.KingdomsV36,H=E.H;
export const MAPS={3:16,5:17,6:18,8:19};
export const POLICIES={
 conqueror:{roles:['marshal','amb1'],build:{barracks:14,academy:6,granary:5,tradepost:5,fortification:2},research:{warfare:14,logistics:11,intelligence:2,provisioning:5,forestry:3,mining:3,seaTrade:3},target:{town:115,barbarian:128,watchtower:60,mine:42,harbor:42,forest:42,farm:54},reserve:.11,risk:1.30,send:.75,rival:1.15},
 economist:{roles:['amb1','amb2'],build:{barracks:7,academy:7,granary:8,tradepost:14,fortification:2},research:{warfare:7,logistics:7,intelligence:2,provisioning:8,forestry:9,mining:9,seaTrade:9},target:{town:135,barbarian:115,watchtower:34,mine:82,harbor:82,forest:82,farm:102},reserve:.15,risk:1.45,send:.63,rival:.8},
 scholar:{roles:['loremaster','amb1'],build:{barracks:8,academy:15,granary:5,tradepost:7,fortification:2},research:{warfare:13,logistics:12,intelligence:4,provisioning:7,forestry:5,mining:5,seaTrade:5},target:{town:133,barbarian:123,watchtower:40,mine:53,harbor:53,forest:53,farm:65},reserve:.15,risk:1.35,send:.68,rival:.93},
 defender:{roles:['marshal','steward'],build:{barracks:10,academy:5,granary:7,tradepost:5,fortification:9},research:{warfare:7,logistics:6,intelligence:5,provisioning:9,forestry:3,mining:3,seaTrade:3},target:{town:100,barbarian:145,watchtower:90,mine:45,harbor:45,forest:45,farm:72},reserve:.26,risk:1.65,send:.60,rival:.75},
 victory:{roles:['marshal','amb1'],build:{barracks:14,academy:6,granary:6,tradepost:6,fortification:1},research:{warfare:12,logistics:12,intelligence:3,provisioning:7,forestry:3,mining:3,seaTrade:3},target:{town:75,barbarian:240,watchtower:42,mine:28,harbor:28,forest:28,farm:60},reserve:.10,risk:1.20,send:.80,rival:1.15},
 balanced:{roles:['amb1','marshal'],build:{barracks:11,academy:9,granary:7,tradepost:9,fortification:3},research:{warfare:11,logistics:10,intelligence:3,provisioning:8,forestry:5,mining:5,seaTrade:5},target:{town:120,barbarian:165,watchtower:55,mine:56,harbor:56,forest:56,farm:81},reserve:.16,risk:1.40,send:.68,rival:1}
};
export const POLICY_NAMES=Object.keys(POLICIES);
const DEFAULT={victoryTarget:1500,interval:6,maxHours:720};
const clone=x=>JSON.parse(JSON.stringify(x));
export function rng(seed){let x=(seed>>>0)||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function shuffled(a,random){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const graphCache=new Map();
export function makeGraph(w,map){
 const named=map.sites.map(s=>({...s,...w.layout[s.id]})).filter(s=>s.type!=='land');
 const key=w.mapVersion+'|'+named.map(s=>s.id).join(',');
 let cached=graphCache.get(key);
 if(!cached){
  const hex=Object.fromEntries(map.hexes.map(h=>[h.id,h])),r=map.rules;
  const terrain=h=>Math.max(.25,r.travel+(h.road?r.roadMod:0)+(r[h.terrain+'Mod']||0)+(h.travelModifiers||[]).reduce((n,m)=>n+(Number(m.hours)||0),0));
  const walks=new Map(named.map(s=>[s.hex,G.paths(hex,s.hex,8)]));
  const near=Object.fromEntries(named.map(s=>[s.id,[]]));
  for(let i=0;i<named.length;i++)for(let j=i+1;j<named.length;j++){
   const a=named[i],b=named[j],reverse=a.hex>b.hex,from=reverse?b:a,to=reverse?a:b,walk=walks.get(from.hex);
   if(!walk.dist.has(to.hex))continue;
   const path=[to.hex];while(path.at(-1)!==from.hex)path.push(walk.prev.get(path.at(-1)));path.reverse();
   const forward=path.slice(1).reduce((n,id)=>n+terrain(hex[id]),0),back=path.slice(0,-1).reduce((n,id)=>n+terrain(hex[id]),0);
   near[from.id].push({to:to.id,hours:forward});near[to.id].push({to:from.id,hours:back});
  }
  cached={near,hex,terrain};graphCache.set(key,cached);
 }
 // Location types can differ by seed; never cache the mutable site layout.
 return {near:cached.near,hex:cached.hex,terrain:cached.terrain,named,by:Object.fromEntries(named.map(s=>[s.id,s])),players:map.playerKeys,playerSet:new Set(map.playerKeys),rules:map.rules};
}

/* Privacy-equivalent lightweight observation: own state + public site owner/pop
 * and neutral defender counts + detected enemy marches only. No hidden player
 * garrisons, innovations, gold, prospective orders, or monster raid schedule.
 * E.view performs costly forecasts; those aren't needed by these simple bots.
 */
export function observe(w,k,graph){
 const me=w.realms[k],site={},reach=G.intelligenceReach(graph.hex,w.site,k,E.detectionHours(w,k),graph.terrain);
 for(const s of graph.named){
  const v=w.site[s.id];site[s.id]={owner:v.owner,pop:v.pop};
  if(v.owner===k)Object.assign(site[s.id],{troops:v.troops,b:{...v.b}});
  else if(!graph.playerSet.has(v.owner)&&reach.has(s.hex))site[s.id].publicTroops=v.troops;
 }
 const orders=w.orders.filter(o=>o.owner===k||w.intel?.[k]?.[o.id]!==undefined&&o.end>w.processedThrough&&o.type!=='build'&&(graph.playerSet.has(o.owner)||G.neutralMarchInSight(o,w.processedThrough,reach))).map(o=>({id:o.id,owner:o.owner,type:o.type,to:o.to,n:o.n,end:o.end,...(o.owner===k?{from:o.from,building:o.building}:{})}));
 return {realm:k,time:w.processedThrough,hour:(w.processedThrough-w.start)/H,site,orders,resources:{gold:me.gold,innovations:me.innovations},research:{...me.research},council:clone(me.council),vp:{...w.vp},income:E.economy(w,k),reserve:me.reserve};
}
const owned=(o,g)=>g.named.filter(s=>o.site[s.id].owner===o.realm);
function tier(pop,r){return G.settlementTier(pop,r);}
function partnerChoices(o,g,random){
 const weights={};for(const s of g.named)if(s.type==='town'&&o.site[s.id].owner!==o.realm){let k=o.site[s.id].owner;weights[k]=(weights[k]??0)+tier(o.site[s.id].pop,g.rules)**2;}
 const candidates=g.players.filter(k=>k!==o.realm&&weights[k]>0),tie=Object.fromEntries(candidates.map(k=>[k,random?random():0]));
 return candidates.sort((a,b)=>weights[b]-weights[a]||tie[a]-tie[b]||a.localeCompare(b));
}
export function councilOrders(o,g,p,random){
 const actions=[],partners=partnerChoices(o,g,random),used=new Set(),active={...Object.fromEntries(Object.entries(o.council.seats??{}).filter(([role,id])=>role.startsWith('amb')&&id).map(([role])=>[role,o.council.partners?.[role]]))};
 for(const [i,role] of p.roles.entries()){
  const id=i?'elara':'aldric',locked=(o.council.locks?.[role]??0)>o.time;
  if(role.startsWith('amb')){
   let partner=o.council.partners?.[role];
   const reserved=new Set(Object.entries(active).filter(([r])=>r!==role).map(([,realm])=>realm));
   if(!partners.includes(partner)||used.has(partner)||reserved.has(partner)){if(locked)continue;partner=partners.find(k=>!used.has(k)&&!reserved.has(k));if(!partner)continue;actions.push(['PARTNER',{role,partner}]);}
   active[role]=partner;
   used.add(partner);
  }
  if(!o.council.seats?.[role]&&!Object.values(o.council.seats??{}).includes(id))actions.push(['COUNCIL',{role,id}]);
 }
 return actions;
}
function researchOrders(o,g,p){
 const q={...o.research},actions=[],income=o.income;let points=o.resources.innovations;
 const need=income.consume>0?income.food/income.consume-1:0;
 for(let i=0;i<3;i++){
  const choices=G.innovationKeys.map(key=>{
   const level=q[key]??0,cost=Math.floor(g.rules.researchCost*(level+1)*1.17**level);
   let score=p.research[key]??1;
   if(key==='provisioning')score*=need<0?2.8:need<.15?1.55:.55;
   if(key==='forestry')score*=Math.min(2.4,income.forests/2);
   if(key==='mining')score*=Math.min(2.4,income.mines/2);
   if(key==='seaTrade')score*=Math.min(2.4,income.harbors/2);
   if(key==='intelligence')score*=.7;
   return {key,cost,score:score/Math.sqrt(cost)};
  }).filter(c=>c.cost<=points&&c.score>0).sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
  if(!choices.length)break;const c=choices[0];points-=c.cost;q[c.key]++;actions.push(['RESEARCH',{key:c.key}]);
 }
 return actions;
}
function buildingOrders(o,g,p){
 let gold=o.resources.gold,food=o.income.food,consume=o.income.consume,footmen=o.income.footmen,knowledge=o.income.innovations;
 const busy=new Set(o.orders.filter(x=>x.type==='build').map(x=>x.to)),actions=[];
 for(let n=0;n<4;n++){
  const choices=[];
  for(const s of owned(o,g)){
   if(s.type!=='town'||busy.has(s.id))continue;
   const v=o.site[s.id],border=g.near[s.id].some(x=>g.playerSet.has(o.site[x.to].owner)&&o.site[x.to].owner!==o.realm);
   for(const [b,base] of Object.entries(p.build)){
    const level=v.b[b]??0;if(level>=tier(v.pop,g.rules))continue;
    const cost=G.cityDevelopmentCost(g.rules.buildGold+g.rules.buildGoldQuadratic*level**2,v.b);
    if(cost>gold)continue;
    let score=base;
    if(b==='granary'){const ratio=consume>0?food/consume:1;score*=ratio<.95?3:ratio<1.10?1.8:ratio<1.3?.95:.33;}
    if(b==='barracks'){score*=footmen<15?1.7:footmen<45?1.15:.8;}
    if(b==='academy'){score*=knowledge<20?1.5:knowledge<70?1.05:.75;}
    if(b==='tradepost')score*=o.income.gold<40?1.5:o.income.gold>150?.7:1;
    if(b==='fortification')score*=border?1.5:.25;
    score*=1+Math.min(.2,v.pop/30000);
    choices.push({siteId:s.id,building:b,cost,score:score/(cost**.8*(1+.11*level))});
   }
  }
  choices.sort((a,b)=>b.score-a.score||a.siteId.localeCompare(b.siteId)||a.building.localeCompare(b.building));
  if(!choices.length)break;const c=choices[0];gold-=c.cost;busy.add(c.siteId);actions.push(['BUILD',{siteId:c.siteId,building:c.building}]);
  if(c.building==='granary')food+=g.rules.granaryOutput;if(c.building==='barracks')footmen+=g.rules.barracksOutput;if(c.building==='academy')knowledge+=g.rules.academyOutput;
 }
 return actions;
}
function armyStrength(o,attack=true){return G.combatAttack(o.research.warfare,o.council,o.income.food,o.income.consume);}
function estimate(o,g,s,hours){
 const v=o.site[s.id],enemy=g.playerSet.has(v.owner),arrival=o.hour+hours;
 if(!enemy){
  const reinforcement=s.type==='barbarian'?10*Math.max(0,Math.floor(arrival/3)-Math.floor(o.hour/3)):0;
  // A raid may return unseen; the policy risk buffer supplies an uncertainty margin.
  return {d:Math.max(0,(v.publicTroops??(s.type==='town'?Math.round(v.pop*.1):s.type==='barbarian'?100:20))+reinforcement),mult:G.neutralWarfareLevel(0,arrival*3600000),fort:0};
 }
 // Deliberately approximate rivals from public location type and public population,
 // never their actual garrison/buildings/research.
 const d=s.type==='town'?Math.min(700,Math.max(45,28+v.pop*.012+arrival*.65)):s.type==='barbarian'?50+arrival*.47:s.type==='watchtower'?50+arrival*.28:20+arrival*.13;
 return {d:Math.ceil(d),mult:1+Math.min(12,Math.floor(arrival/36)),fort:s.type==='town'?Math.min(3,Math.floor(arrival/100)):0};
}
function garrison(o,g,p,s){
 const rival=g.near[s.id].some(x=>g.playerSet.has(o.site[x.to].owner)&&o.site[x.to].owner!==o.realm);
 const v=o.site[s.id];let floor=s.type==='barbarian'?25:s.type==='town'?18:s.type==='watchtower'?12:5;
 if(rival)floor+=s.type==='barbarian'?30:s.type==='town'?20:10;
 if(s.id===o.realm+'0')floor+=20;
 return Math.min(v.troops,Math.max(floor,Math.floor(v.troops*p.reserve)));
}
function attackOptions(o,g,p,from,available,busy,random){
 const speed=G.innovationMultiplier('logistics',o.research.logistics),att=armyStrength(o),out=[];
 for(const edge of g.near[from.id]){
  const to=g.by[edge.to],v=o.site[to.id];if(v.owner===o.realm||busy.has(to.id))continue;
  const hours=edge.hours/speed,enemy=g.playerSet.has(v.owner),est=estimate(o,g,to,hours);
  // Find minimum winning army with the actual stepwise, capped size bonus.
  if(!G.deterministicBattle(available,est.d,att,est.mult,est.fort,to.type==='watchtower').won)continue;
  let lo=1,hi=available;
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(G.deterministicBattle(mid,est.d,att,est.mult,est.fort,to.type==='watchtower').won)hi=mid;else lo=mid+1;}
  const minimum=Math.ceil(lo*p.risk)+15;
  if(available<minimum)continue;
  const n=Math.min(available,Math.max(minimum,Math.floor(available*p.send)));
  const predicted=G.deterministicBattle(n,est.d,att,est.mult,est.fort,to.type==='watchtower');if(!predicted.won||predicted.as<8)continue;
  let value=p.target[to.type]??25;
  if(enemy){value*=p.rival;if(to.type==='barbarian')value*=1+Math.min(.8,(o.vp[v.owner]??0)/1500);}
  if(to.type==='farm'&&o.income.food<o.income.consume*1.1)value*=1.6;
  if(to.type==='town'&&!enemy)value*=1+Math.min(.25,v.pop/5000);
  // A location that opens a new attack vector towards an unowned Circle is more valuable.
  if(to.type!=='barbarian'&&g.near[to.id].some(x=>g.by[x.to].type==='barbarian'&&o.site[x.to].owner!==o.realm&&!g.near[from.id].some(y=>y.to===x.to)))value*=1.24;
  const score=value/(1+hours*.065)*(0.65+0.35*predicted.as/n)*(random?(.97+random()*.06):1);
  out.push({kind:'ATTACK',from:from.id,to:to.id,n,score,hours});
 }
 return out;
}
function movementOrders(o,g,p,random){
 const me=o.realm,own=owned(o,g),speed=G.innovationMultiplier('logistics',o.research.logistics),busy=new Set(o.orders.filter(x=>x.owner===me&&x.type==='march').map(x=>x.to)),incoming=new Map(),threats=new Map(),actions=[],used=new Set();
 for(const a of o.orders){
  if(a.owner===me&&['transfer','return'].includes(a.type))incoming.set(a.to,(incoming.get(a.to)??0)+(a.n??0));
  else if(a.owner!==me&&['march','raid'].includes(a.type)&&o.site[a.to]?.owner===me){const old=threats.get(a.to);if(!old||old.end>a.end)threats.set(a.to,a);}
 }
 const maxMoves=Math.min(5,Math.max(2,Math.ceil(own.length/8)));
 for(let step=0;step<maxMoves;step++){
  let best=null;const consider=x=>{if(!best||x.score>best.score)best=x;};
  for(const from of own){
   if(used.has(from.id))continue;const v=o.site[from.id],available=v.troops-garrison(o,g,p,from);if(available<15)continue;
   // Reinforce a visible threatened location in time to make a difference.
   for(const edge of g.near[from.id]){
    const threat=threats.get(edge.to);if(!threat||o.time+edge.hours/speed*H>=threat.end)continue;
    const target=o.site[edge.to],need=Math.max(0,Math.ceil(threat.n*1.25)-target.troops-(incoming.get(edge.to)??0));
    if(need>0&&available>=Math.min(need,30))consider({kind:'TRANSFER',from:from.id,to:edge.to,n:Math.min(available,need),score:p===POLICIES.defender?220:180,hours:edge.hours/speed});
   }
   for(const x of attackOptions(o,g,p,from,available,busy,random))consider(x);
   // Move troops from safe/recruiting areas to forward staging points only when
   // they unlock an attack the source can't make. Avoid circular transfers.
   if(available<35)continue;
   const direct=new Set(g.near[from.id].map(x=>x.to));
   for(const edge of g.near[from.id]){
    const stage=g.by[edge.to],dest=o.site[stage.id];if(dest.owner!==me||used.has(stage.id)||incoming.get(stage.id)>available)continue;
    const hours=edge.hours/speed,combined=available+dest.troops+(incoming.get(stage.id)??0)-garrison(o,g,p,stage);
    const targets=attackOptions(o,g,p,stage,combined,busy,null).filter(x=>!direct.has(x.to));
    if(!targets.length)continue;
    const next=targets.reduce((a,b)=>a.score>b.score?a:b);
    consider({kind:'TRANSFER',from:from.id,to:stage.id,n:Math.min(available,Math.max(35,next.n-dest.troops+garrison(o,g,p,stage))),score:next.score*.76/(1+hours*.035),hours});
   }
  }
  if(!best||best.n<1)break;
  // Mutate only this private planning snapshot; the real engine handles the order.
  o.site[best.from].troops-=best.n;used.add(best.from);
  if(best.kind==='ATTACK')busy.add(best.to);else incoming.set(best.to,(incoming.get(best.to)??0)+best.n);
  actions.push([best.kind,{from:best.from,to:best.to,n:best.n}]);
 }
 return actions;
}
function tallyAction(t,kind,p){t.total++;t[kind]=(t[kind]??0)+1;const item=p.building??p.key??p.role;if(item){const key=kind+':'+item;t[key]=(t[key]??0)+1;}}
function advance(w,at){let result;do{result=E.advance(w,at,500);}while(!result.caughtUp);}

export function runCampaign(options={}){
 const {players=3,seed=1234,victoryTarget,maxHours,interval,assignments,mode='mixed',trace=false,randomizeTradeTies=false}={...DEFAULT,...options};
 const version=MAPS[players];if(!version||!Number.isInteger(maxHours)||maxHours<1||!Number.isInteger(interval)||interval<1||interval>24||![1000,1500,2000].includes(victoryTarget)||!Number.isInteger(seed))throw Error('Invalid simulation options');
 const map=E.campaignMap(version),w=E.createWorld(0,seed,{},version,victoryTarget),g=makeGraph(w,map);
 const policy=assignments??Object.fromEntries(map.playerKeys.map((k,i)=>[k,POLICY_NAMES[i%POLICY_NAMES.length]]));
 if(map.playerKeys.some(k=>!Object.hasOwn(POLICIES,policy[k])))throw Error('Unknown or missing policy');
 const random=rng(seed^0x9e3779b9),counts=Object.fromEntries(map.playerKeys.map(k=>[k,{total:0}])),firstCircle={},reportSeen=Object.fromEntries(map.playerKeys.map(k=>[k,0])),timeline=[],checkpoints=[],deaths=Object.fromEntries(map.playerKeys.map(k=>[k,0]));
 let last=0;
 function track(){
  for(const k of map.playerKeys){
   const fresh=w.realms[k].reports.filter(r=>Number(r.id)>reportSeen[k]);
   for(const r of fresh){
    reportSeen[k]=Math.max(reportSeen[k],Number(r.id));
    const b=r.battle;if(!b)continue;
    if(b.newOwner===k&&b.oldOwner!==k&&g.by[b.site]?.type==='barbarian'&&!b.raid)firstCircle[k]=Math.min(firstCircle[k]??Infinity,r.t/H);
    const attacker=b.attacker===map.regions[k].name,defender=b.defender===map.regions[k].name;
    if(attacker||defender)deaths[k]+=Number(attacker?b.al:b.dl)||0;
   }
  }
 }
 function summary(k){const e=E.economy(w,k),sites=g.named.filter(s=>w.site[s.id].owner===k),land=map.hexes.filter(h=>w.site[h.site].owner===k).length;
  return {policy:policy[k],vp:w.vp[k],circles:sites.filter(s=>s.type==='barbarian').length,firstCircle:firstCircle[k]??null,land,population:sites.filter(s=>s.type==='town').reduce((n,s)=>n+w.site[s.id].pop,0),towns:sites.filter(s=>s.type==='town').length,troops:sites.reduce((n,s)=>n+w.site[s.id].troops,0)+w.realms[k].reserve+w.orders.filter(o=>o.owner===k&&['march','transfer','return'].includes(o.type)).reduce((n,o)=>n+o.n,0),goldPerHour:e.gold,knowledgePerHour:e.innovations,recruitsPerHour:e.footmen,foodBalance:e.food-e.consume,treasury:w.realms[k].gold,researchLevels:Object.values(w.realms[k].research).reduce((a,b)=>a+b,0),losses:deaths[k],actions:{...counts[k]}};
 }
 for(let hour=0;hour<=maxHours;hour=Math.min(maxHours,hour+interval)){
  advance(w,hour*H);last=w.victory?w.victory.at/H:hour;track();
  if(trace&&(hour%24===0||w.victory||hour===maxHours))timeline.push({hour:last,realms:Object.fromEntries(g.players.map(k=>[k,summary(k)]))});
  for(const milestone of [24,72,168,336])if(!w.victory&&hour>=milestone&&hour-interval<milestone){checkpoints.push({milestone,hour,realms:Object.fromEntries(g.players.map(k=>[k,summary(k)]))});}
  if(w.victory||hour===maxHours)break;
  // Shuffle action order independently from world RNG to avoid permanent first-seat priority.
  for(const k of shuffled(map.playerKeys,random)){
   const p=POLICIES[policy[k]],dispatch=([kind,payload])=>{try{E.apply(w,k,kind,payload,w.processedThrough);}catch(e){throw Error(`seed ${seed}, map ${players}, hour ${hour}, ${k} ${kind} ${JSON.stringify(payload)}: ${e.message}`,{cause:e});}tallyAction(counts[k],kind,payload);};
   let o=observe(w,k,g);
   const council=councilOrders(o,g,p,randomizeTradeTies?random:undefined);for(const a of council)dispatch(a);
   if(council.length)o=observe(w,k,g);
   const research=researchOrders(o,g,p);for(const a of research)dispatch(a);
   if(research.length)o=observe(w,k,g);
   for(const a of buildingOrders(o,g,p))dispatch(a);
   // Queued construction doesn't change current output. Moves operate on a private copy.
   for(const a of movementOrders(o,g,p,random))dispatch(a);
  }
 }
 const realms=Object.fromEntries(g.players.map(k=>[k,summary(k)]));
 return {players,mapVersion:version,seed,mode,interval,victoryTarget,maxHours,hours:last,completed:!!w.victory,winners:w.victory?.winners??[],realms,checkpoints,...(trace?{timeline}:{})};
}

export function makeSchedule({maps=[3,5,6,8],blocks=4,controls=8,seed=6202601,mirrorPolicy='balanced',...opts}={}){
 const schedule=[];
 const mirrorPolicies=mirrorPolicy==='all'?POLICY_NAMES:[mirrorPolicy];if(mirrorPolicies.some(p=>!Object.hasOwn(POLICIES,p)))throw Error('Invalid mirror policy');
 for(const players of maps){
  const m=E.campaignMap(MAPS[players]),keys=m.playerKeys;
  for(let block=0;block<blocks;block++){
   // Rotate all six strategies through every seat; same world seed across a block.
   const s=(seed+players*100003+block*7919)>>>0||1;
   for(let r=0;r<POLICY_NAMES.length;r++)schedule.push({...opts,players,seed:s,mode:'mixed',assignments:Object.fromEntries(keys.map((k,i)=>[k,POLICY_NAMES[(i+r)%POLICY_NAMES.length]]))});
  }
  for(const p of mirrorPolicies)for(let i=0;i<controls;i++)schedule.push({...opts,players,seed:(seed+players*100003+1000000+i*7919)>>>0||1,mode:'mirror',assignments:Object.fromEntries(keys.map(k=>[k,p]))});
 }
 return schedule;
}
