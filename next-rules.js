/* Development rules shared by Test Mode and the authoritative server. */
(() => {
 const G=globalThis.KingdomsV36;
 const palette={sol:'#ffda35',alder:'#ed424f',frost:'#76dcff',azure:'#3156d3',gild:'#ff8226',mire:'#28ac50',raven:'#a653cf',iron:'#673e32'};
 const active=w=>w?.ruleset==='next-1';
 function travel(h){
  if(['mountain','water','lake','sea'].includes(h.terrain))return Infinity;
  return G.isRiver(h)||['hill','hills'].includes(h.terrain)?3:h.terrain==='forest'?2.5:2;
 }
 // Minimize travel hours under a hard step budget. A cheaper prefix may use
 // more steps, so keep a separate frontier for every remaining step count.
 function fastest(by,a,b,limit){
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
 const provisioningLabels=['Badly provisioned','Adequately provisioned','Well provisioned','Excellently provisioned'];
 // Badly provisioned is a forced shortfall, not an arbitrary ration multiplier.
 function foodPlan(production,base,target=1){
  target=Number.isInteger(target)?Math.max(1,Math.min(3,target)):1;
  const max=base<=0?1:production+1e-9<base?0:production+1e-9<base*1.2?1:production+1e-9<base*1.4?2:3;
  const level=Math.min(target,max),demand=base*(level===3?1.4:level===2?1.2:1);
  return {target:Math.max(1,level),level,max,label:provisioningLabels[level],attack:level-1,base,demand,surplus:production-demand};
 }
 function growthPlan(entries,production,demand){
  return G.cityGrowthPlan(entries,0,0,.04+Math.max(0,production-demand)/10000);
 }
 function modifiers(warfare,council,food,demand,target=1){
  const provisions=food==null?0:foodPlan(food,demand,target).attack,warmaster=G.warmasterAttack(council||{seats:{}});
  return {warfare,warmaster,provisions,total:warfare+warmaster+provisions};
 }
 function review(a,d,att,def,fort=0,tower=false){
  return {att,def,fort,tower,...G.battleDamage(a,d,att.total,def.total,fort,tower,true)};
 }
 function sample(w,at,realms,stats,troops){
  const keys=[...realms],kills=stats.kills,rows=w.militaryHistory??=[];
  const data=Object.fromEntries(keys.map(k=>[k,[troops(k),keys.reduce((s,j)=>s+kills[k][j],0),keys.reduce((s,j)=>s+kills[j][k],0)]]));
  if(rows.at(-1)?.at===at)rows.pop();
  rows.push({at,data});if(rows.length>19)rows.shift();
 }
 function undo(w,order,k,now){
  if(!active(w)||!order||!['march','transfer'].includes(order.type)||order.owner!==k||
     !Number.isSafeInteger(order.undoUntil)||now>=order.undoUntil||now>=order.end||w.victory)throw Error('This order can no longer be cancelled.');
  const source=w.site[order.from];
  if(source.owner!==k)throw Error('The original garrison has fallen.');
  source.troops+=order.n;
  w.orders.splice(w.orders.indexOf(order),1);
 }
 globalThis.KingdomsNext={active,travel,fastest,encounterSite,sabotagePreview,recoveryRate,recoveryCount,foodRules,foodPlan,growthPlan,provisioningLabels,modifiers,review,sample,undo,palette};
})();
