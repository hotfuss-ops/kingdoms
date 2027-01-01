/* Development rules shared by Test Mode and the authoritative server. */
(() => {
 const G=globalThis.KingdomsV36;
 const palette={sol:'#ffda35',alder:'#ed424f',frost:'#76dcff',azure:'#3156d3',gild:'#ff8226',mire:'#28ac50',raven:'#a653cf',iron:'#673e32'};
 const active=w=>w?.ruleset==='next-1';
 function travel(h){
  if(['mountain','water','lake','sea'].includes(h.terrain))return Infinity;
  // Approved next-1 travel: +30 minutes on ordinary land, forests and rivers.
  // Hills remain at the separately approved three-hour value. Cosmetic biomes
  // never override the underlying movement terrain.
  return G.isRiver(h)?3.5:['hill','hills','forest'].includes(h.terrain)?3:2.5;
 }
 // Minimize travel hours under a hard step budget. A cheaper prefix may use
 // more steps, so keep a separate frontier for every remaining step count.
 function fastest(by,a,b,limit){
  if(!by[a]||!by[b]||a===b||!Number.isFinite(travel(by[a]))||!Number.isFinite(travel(by[b])))return null;
  const reverse=a>b;if(reverse)[a,b]=[b,a];
  let front=new Map([[a,{cost:0,path:[a]}]]),best;
  for(let i=0;i<limit&&front.size;i++){
   const next=new Map();
   for(const [id,p] of front)for(const n of by[id].neighbors.slice().sort()){
    const cost=p.cost+travel(by[n]);
    if(cost>=(best?.cost??Infinity)||cost>=(next.get(n)?.cost??Infinity))continue;
    const candidate={cost,path:p.path.concat(n)};
    if(n===b)best=candidate;else next.set(n,candidate);
   }
   front=next;
  }
  return !best?null:reverse?best.path.reverse():best.path;
 }
 function encounterSite(hexes,point){
  if(!Array.isArray(point)||!point.every(Number.isFinite))return null;
  let best=null,d=Infinity;
  for(const h of hexes){const dist=(h.x-point[0])**2+(h.y-point[1])**2;if(dist<d){best=h;d=dist;}}
  return best?.site??null;
 }
 function sabotagePreview(end,at){
  if(!Number.isFinite(end)||!Number.isFinite(at)||end<=at)return null;
  const remaining=end-at, revised=Math.round(remaining/G.sabotageSpeed);
  return {remaining,revised,previousEnd:end,newEnd:at+revised,delay:revised-remaining};
 }
 function recoveryRate(research,council){return Math.min(1,Math.max(0,Number(research?.fieldMedics||0))*.03+(['aldric','elara','mira'].includes(council?.seats?.cleric)? .10:0));}
 function recoveryCount(losses,research,council){return Math.min(losses,Math.round(losses*recoveryRate(research,council)+Number.EPSILON*Math.max(1,losses)));}
 const foodRules={baseFood:0,civilFood:0,soldierFood:.1,farm:50,granaryOutput:25,startGranary:0,startBarracks:1,populationGrowth:.04};
 const provisioningMultipliers=Object.freeze([1,1,1.25,1.5]);
 const provisioningLabels=['Badly provisioned','Adequately provisioned','Well provisioned','Excellently provisioned'];
 // Badly provisioned is a forced shortfall, not an arbitrary ration multiplier.
 function foodPlan(production,base,target=1){
  target=Number.isInteger(target)?Math.max(1,Math.min(3,target)):1;
  const max=base<=0?1:production+1e-9<base?0:production+1e-9<base*provisioningMultipliers[2]?1:production+1e-9<base*provisioningMultipliers[3]?2:3;
  const level=Math.min(target,max),demand=base*provisioningMultipliers[level];
  return {target:Math.max(1,level),level,max,label:provisioningLabels[level],attack:level-1,base,demand,surplus:production-demand};
 }
 function growthPlan(entries,production,demand){
  return G.cityGrowthPlan(entries,0,0,.04+Math.max(0,production-demand)/10000);
 }
 const harborMode=v=>v?.harborMode==='food'?'food':'gold';
 function siteOutput(type,v,q,r){
  const mode=type==='farm'?'food':type==='harbor'?harborMode(v):'gold';
  const base=type==='farm'?foodRules.farm:type==='forest'?r('forestGold'):type==='mine'?r('mine'):type==='harbor'?r('harbor'):0;
  const bonus=type==='farm'?25*(q?.farming||0):G.innovationSiteGold(type,q);
  return {mode,base,bonus,total:base+bonus};
 }
 // Identical authoritative and local accounting, with the breakdown formed
 // from the exact rates used in the totals rather than inferred afterwards.
 function economyFor({list,stateFor,army,q,c,r,palaceFor,target}){
  const e={gold:0,food:0,royalFood:0,trade:0,innovations:0,councilInnovation:0,upkeep:0,civilianFood:0,footmen:0,pop:0,growth:{},farms:0,granary:0,mines:0,harbors:0,forests:0,goldResearch:0,foodResearch:0};
  const gold={'Palaces':0,'Trading posts':0,'Mines':0,'Logging camps':0,'Gold harbors':0,'Mining innovation':0,'Logging innovation':0,'Sea Trade innovation':0},food={'Granaries':0,'Pastures':0,'Food harbors':0,'Farming innovation':0,'Sea Trade innovation':0,'Provisioning innovation':G.innovationFood(q)},knowledge={'Academies':0};
  const entries=[];
  for(const s of list){
   const v=stateFor(s.id),b=v.b;
   if(s.type==='town'){
    gold.Palaces+=palaceFor(s)?5:0;gold['Trading posts']+=r('tradepostOutput')*(b.tradepost||0);food.Granaries+=foodRules.granaryOutput*(b.granary||0);e.granary+=b.granary||0;
    knowledge.Academies+=r('academyOutput')*(b.academy||0);e.footmen+=r('barracksOutput')*(b.barracks||0);entries.push([s.id,v.pop,b.granary||0]);continue;
   }
   if(!['mine','forest','harbor','farm'].includes(s.type))continue;
   const o=siteOutput(s.type,v,q,r);
   if(s.type==='mine'){e.mines++;gold.Mines+=o.base;gold['Mining innovation']+=o.bonus;}
   if(s.type==='forest'){e.forests++;gold['Logging camps']+=o.base;gold['Logging innovation']+=o.bonus;}
   if(s.type==='farm'){e.farms++;food.Pastures+=o.base;food['Farming innovation']+=o.bonus;}
   if(s.type==='harbor'){e.harbors++;const bucket=o.mode==='food'?food:gold;bucket[o.mode==='food'?'Food harbors':'Gold harbors']+=o.base;bucket['Sea Trade innovation']+=o.bonus;}
  }
  const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
  e.goldResearch=gold['Mining innovation']+gold['Logging innovation']+gold['Sea Trade innovation'];
  e.foodResearch=food['Farming innovation']+food['Sea Trade innovation']+food['Provisioning innovation'];
  e.goldCouncil=gold.Treasurer=sum(gold)*(c?.treasurer?r('treasurer'):0);
  e.foodCouncil=food['Royal Steward']=sum(food)*(c?.steward?r('steward'):0);
  e.councilInnovation=knowledge['Lore Master']=knowledge.Academies*(c?.loremaster?r('loremaster'):0);
  e.gold=sum(gold);e.food=sum(food);e.innovations=sum(knowledge);
  e.armyBaseFood=army*foodRules.soldierFood;e.provisioning=foodPlan(e.food,e.armyBaseFood,target);e.armyFood=e.consume=e.provisioning.demand;
  const plan=growthPlan(entries,e.food,e.consume);e.growth=plan.growth;e.growthRates=plan.rates;e.growthRate=plan.realmRate;e.pop=plan.total;
  e.incomeBreakdown={gold:{...gold,'Upkeep':-e.upkeep,'Net gold':e.gold-e.upkeep},food:{...food,'Produced':e.food,'Base military demand':-e.armyBaseFood,'Extra provisioning':e.armyBaseFood-e.armyFood,'Surplus / deficit':e.food-e.consume},innovations:{...knowledge,'Knowledge':e.innovations}};
  return e;
 }
 function modifiers(warfare,council,food,demand,target=1){
  const provisions=food==null?0:foodPlan(food,demand,target).attack,warmaster=G.warmasterAttack(council||{seats:{}});
  return {warfare,warmaster,provisions,total:warfare+warmaster+provisions};
 }
 function review(a,d,att,def,fort=0,tower=false){
  return {att,def,fort,tower,...G.battleDamage(a,d,att.total,def.total,fort,tower,true)};
 }
 const hour=3600000,day=24*hour,historySpan=72*hour;
 const known=n=>Number.isFinite(n)&&n>=0;
 function militaryData(realms,stats,troops){
  const keys=[...realms],sum=values=>values.every(known)?values.reduce((a,b)=>a+b,0):null;
  return Object.fromEntries(keys.map(k=>[k,[troops(k)??null,sum(keys.map(j=>stats?.kills?.[k]?.[j])),sum(keys.map(j=>stats?.kills?.[j]?.[k]))]]));
 }
 function historyRows(w,at,latest){
  const rows=new Map((w.militaryHistory||[]).filter(r=>r.at>=at-historySpan&&r.at<=at).map(r=>[r.at,r]));
  if(latest)rows.set(at,{at,data:latest});
  return [...rows.values()].sort((a,b)=>a.at-b.at);
 }
 function sample(w,at,realms,stats,troops){
  w.militaryHistory=historyRows(w,at,militaryData(realms,stats,troops)).slice(-19);
 }
 // Collect resolved events once, independently of capped private report lists.
 function chronicleInit(w,at){
  if(!active(w)||w.chronicleDay||w.chronicleClosed)return;
  w.warChronicles??=[];
  w.chronicleDay={day:Math.floor(at/day)*day,from:at,battles:[],count:0,captures:{}};
 }
 const date=at=>new Date(at).toISOString().slice(0,10);
 const utc=at=>new Date(at).toISOString().slice(11,16)+' UTC';
 function chronicleAdvance(w,at,final=false){
  if(!active(w)||w.chronicleClosed)return;
  chronicleInit(w,at);
  let d=w.chronicleDay;
  while(d.day+day<=at||final){
   const end=Math.min(at,d.day+day),paragraphs=[];
   if(final&&end===d.from&&!d.count&&!Object.keys(d.captures).length){delete w.chronicleDay;w.chronicleClosed=true;return;}
   if(d.from>d.day||end<d.day+day)paragraphs.push('Record covers '+utc(d.from)+' to '+(end===d.day+day?'midnight UTC':utc(end))+'.');
   for(const b of d.battles){
    const place=b.encounter?'on the road':'at '+b.site;
    paragraphs.push(b.attacker+' met '+b.defender+' '+place+'. '+b.victor+' prevailed; recorded losses were '+b.al+' for '+b.attacker+' and '+b.dl+' for '+b.defender+'.');
   }
   if(d.count>d.battles.length)paragraphs.push((d.count-d.battles.length)+' further battles were recorded across the realm.');
   const changes=Object.values(d.captures);
   if(changes.length)paragraphs.push('The banners changed: '+changes.map(c=>c.count===1?c.site+' passed from '+c.first+' to '+c.last:c.site+' changed hands '+c.count+' times, ending under '+c.last+' (formerly '+c.first+')').join('; ')+'.');
   if(!d.count&&!changes.length)paragraphs.push('No battles or changes of control were recorded in this period.');
   w.warChronicles.unshift({date:date(d.day),title:changes.length?'The Changing Banners':d.count?'The Clash of Hosts':'A Quiet Watch',paragraphs});
   if(final&&end===at){delete w.chronicleDay;w.chronicleClosed=true;return;}
   d=w.chronicleDay={day:d.day+day,from:d.day+day,battles:[],count:0,captures:{}};
  }
 }
 function chronicleRecord(w,at,b,site,realmName){
  if(!active(w)||!b||b.aborted||w.chronicleClosed)return;
  chronicleAdvance(w,at);
  const d=w.chronicleDay;if(at<d.from)return;
  if(b.a>0&&b.d>0&&[b.al,b.dl].every(known)&&['attacker','defender'].includes(b.victorSide)){
   d.count++;d.battles.push({at,site,encounter:!!b.encounter,attacker:b.attacker,defender:b.defender,victor:b[b.victorSide],al:b.al,dl:b.dl,size:b.a+b.d});
   d.battles.sort((a,b)=>(b.al+b.dl)-(a.al+a.dl)||b.size-a.size||a.at-b.at);
   d.battles.length=Math.min(3,d.battles.length);
  }
  if(!b.raid&&!b.encounter&&b.oldOwner&&b.newOwner&&b.oldOwner!==b.newOwner){
   const c=d.captures[b.site]??={site,first:realmName(b.oldOwner),count:0};c.last=realmName(b.newOwner);c.count++;
  }
 }
 const undoWindow=60000;
 function undoAvailable(w,order,k,now){
  // Deadline is assigned exactly once when the player dispatches the order.
  // start is mutable (Logistics and sabotage reschedule the remaining path).
  return !!(active(w)&&!w.victory&&order&&w.orders.includes(order)&&
   ['march','transfer'].includes(order.type)&&order.owner===k&&
   Number.isSafeInteger(order.n)&&order.n>0&&Number.isSafeInteger(order.undoUntil)&&
   Number.isFinite(now)&&now>=order.undoUntil-undoWindow&&now<order.undoUntil&&now<order.end&&
   w.site[order.from]?.owner===k);
 }
 function undo(w,order,k,now){
  if(!undoAvailable(w,order,k,now))throw Error('This order can no longer be cancelled.');
  const source=w.site[order.from],index=w.orders.indexOf(order);
  if(!Number.isSafeInteger(source.troops)||source.troops<0||!Number.isSafeInteger(source.troops+order.n))throw Error('Invalid original garrison.');
  source.troops+=order.n;
  w.orders.splice(index,1);
 }
 function waypointUndoAvailable(w,o,k,now){
  return !!(active(w)&&!w.victory&&o&&w.orders.includes(o)&&
   ['march','transfer'].includes(o.type)&&o.owner===k&&o.waypoint&&
   Number.isSafeInteger(o.waypointUndoUntil)&&Number.isFinite(now)&&
   now>=o.waypointUndoUntil-undoWindow&&now<o.waypointUndoUntil&&now<o.end);
 }
 function undoWaypoint(w,o,k,now){
  if(!waypointUndoAvailable(w,o,k,now))throw Error('This waypoint can no longer be cancelled.');
  delete o.waypoint;delete o.waypointUndoUntil;
 }
 // Losing the departure location during the grace period makes the order final,
 // even if the same kingdom later regains the location.
 function closeUndoAt(w,siteId,k){
  if(!active(w))return;
  for(const order of w.orders)if(order.owner===k&&order.from===siteId)delete order.undoUntil;
 }
 globalThis.KingdomsNext={active,travel,fastest,encounterSite,sabotagePreview,recoveryRate,recoveryCount,foodRules,foodPlan,growthPlan,provisioningLabels,provisioningMultipliers,harborMode,siteOutput,economyFor,modifiers,review,sample,militaryData,historyRows,chronicleInit,chronicleAdvance,chronicleRecord,undoWindow,undoAvailable,undo,waypointUndoAvailable,undoWaypoint,closeUndoAt,palette};
})();
