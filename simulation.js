/* A read-only, knowledge-limited military timeline. It never uses the live engine or dispatches commands. */
(function(){
 const H=3600000,clone=x=>JSON.parse(JSON.stringify(x));
 function project(base,until,ctx){
  const w=clone(base),events=[],k=ctx.realm,G=globalThis.KingdomsV36,M=globalThis.KingdomsCircles;
  until=Math.max(ctx.start,Math.min(until,(ctx.horizonStart??ctx.start)+72*H));let cursor=ctx.start,seq=0;
  const site=id=>ctx.sites[id],own=o=>!o.owner||o.owner===k,owner=o=>o.owner||k;
  const count=v=>v.owner===k?v.troops:v.def;
  const setCount=(v,n)=>{if(v.owner===k)v.troops=n;else v.def=n;};
  const known=v=>v&&!v.intelHidden&&!v.uncertain;
  const event=(at,id,text,uncertain=false)=>events.push({at,id,text,uncertain});
  const stop=(o,at,reason)=>{const a=w.site[o.to];if(a)a.uncertain=true;event(at,o.to,reason,true);};
  function recover(realm,losses){
   if(w.ruleset!=='next-1'||realm!==k)return;
   const n=globalThis.KingdomsNext.recoveryCount(Math.max(0,losses),w.research,w.council),a=w.site[k+'0'];
   if(!n)return;
   if(a?.owner===k)a.troops+=n;else{w.retreats??={};w.retreats[k]=(w.retreats[k]||0)+n;}
  }
  function food(extra=0){const f=ctx.foodModel;if(!f)return null;const ts=[],owned=Object.values(ctx.sites).filter(s=>w.site[s.id].owner===k);let production=f.base,demand=0,troops=(w.retreats?.[k]??f.reserve)+extra;for(const s of owned){const a=w.site[s.id];troops+=a.troops||0;if(s.type==='town'){ts.push([s.id,a.pop,a.b?.granary||0]);demand+=a.pop*f.civil;production+=(a.b?.granary||0)*f.granary;if(f.palaces.includes(s.id))production+=200;}if(s.type==='farm')production+=f.pasture;if(s.type==='harbor'&&w.ruleset==='next-1'&&globalThis.KingdomsNext.harborMode(a)==='food')production+=f.harborFood||0;}troops+=w.orders.filter(o=>own(o)&&o.type!=='build').reduce((n,o)=>n+o.n,0);demand+=troops*f.soldier;production*=1+f.steward;const provision=w.ruleset==='next-1'?globalThis.KingdomsNext.foodPlan(production,demand,w.provisioningTarget):null;return {production,demand:provision?.demand??demand,provision,ts};}
  const strength=(realm,at,attack,extra=0)=>{if(realm!==k)return ctx.players.includes(realm)?null:G.neutralWarfareLevel(w.start,at);const f=food(extra);return f?(attack?ctx.foodModel.attackBase:ctx.foodModel.defenseBase)+(f.provision??G.provisioning(f.production,f.demand)).attack:attack?ctx.attack:ctx.defense;};
  function onward(o,n,at){
   if(!own(o)||!o.waypoint||!n)return;
   const a=w.site[o.to],b=w.site[o.waypoint],r=ctx.route(o.to,o.waypoint);
   if(a.owner!==k||a.troops<n||!r?.hours)return;
   a.troops-=n;const type=b.owner===k?'transfer':'march';
   w.orders.push({id:'sim-'+(++seq),owner:k,type,from:o.to,to:o.waypoint,n,start:at,end:at+Math.round(r.hours*H),hexes:r.hexes,legs:r.legs,points:r.points,...(o.waypointPreview?.forecast?{forecast:o.waypointPreview.forecast}:{})});
   event(at,o.to,n+' troops continue to '+site(o.waypoint).name+'.');
  }
  function finish(o,at){
   const a=w.site[o.to],s=site(o.to),att=owner(o);if(!a||!s)return;
   if(o.type==='build'){if(a.owner===att&&known(a)){a.b[o.building]=(a.b[o.building]||0)+1;event(at,s.id,'Construction completed at '+s.name+'.');}return;}
   const f=o.forecast,serverBattle=ctx.authoritative&&f?.kind==='battle'&&f.attacker===att&&f.defender===a.owner&&o.end===at&&!a.uncertain;
   if(!known(a)&&!serverBattle){stop(o,at,'Arrival at '+s.name+' · outcome unknown.');return;}
   if(a.owner===att){setCount(a,(count(a)||0)+o.n);if(o.monsters)(a.monsters??=[]).push(...o.monsters);event(at,s.id,o.n+' troops arrive at '+s.name+'.');onward(o,o.n,at);return;}
   const defender=a.owner;
   const raid=o.type==='raid'||(o.type==='enemy'&&o.raid&&o.movementType!=='return');
   const A=strength(att,at,true,att===k?o.n:0),D=strength(a.owner,at,false),d=count(a)||0;
   let m;
   if(serverBattle)m=f;
   else if(A===null||D===null){if(f?.kind==='battle'&&f.attacker===att&&f.defender===a.owner&&f.defenders===d&&o.end===at)m=f;else{stop(o,at,'Battle at '+s.name+' · insufficient intelligence.');return;}}
   else m=G.deterministicBattle(o.n,d,A,D,s.type==='town'?(a.b?.fortification||0):0,s.type==='watchtower',w.ruleset==='next-1');
   event(at,s.id,(m.won?'Attacker wins':'Defender wins')+' at '+s.name+' · '+(m.won?m.as:m.ds)+' survivors.');
   if(raid||!m.won){setCount(a,m.ds);if(a.monsters&&M.total(a.monsters)>=m.ds)a.monsters=M.survivors(a.monsters,m.ds);recover(att,o.n-m.as);recover(defender,d-m.ds);return;}
   if(s.type==='town'&&ctx.players.includes(a.owner))G.destroyCapturedEconomy(a.b);
   a.owner=att;a.intelHidden=att!==k;a.uncertain=false;a.troops=att===k?m.as:0;a.def=att===k?0:m.as;if(o.monsters)a.monsters=M.survivors(o.monsters,m.as);else delete a.monsters;
   if(ctx.repaint)ctx.repaint(w);
   recover(att,o.n-m.as);recover(defender,d-m.ds);onward(o,m.as,at);
  }
  function tick(at){
   const f=ctx.foodModel;if(f&&at>=w.start+24*H&&Math.floor((at-w.start)/(24*H))>Math.floor((at-H-w.start)/(24*H))){const e=food(),plan=w.ruleset==='next-1'?globalThis.KingdomsNext.growthPlan(e.ts,e.production,e.demand):G.cityGrowthPlan(e.ts,e.production,e.demand,f.growth);for(const [id] of e.ts)w.site[id].pop+=plan.growth[id];for(const s of Object.values(ctx.sites)){const a=w.site[s.id];if(s.type==='town'&&!ctx.players.includes(a.owner))a.pop+=G.neutralGain(a.pop,f.growth,f.neutralDeficit);}}
   for(const s of Object.values(ctx.sites)){
    const a=w.site[s.id];if(!known(a))continue;
    if(a.owner===k&&s.type==='town')a.troops+=(a.b?.barracks||0)*ctx.barracks;
    if(s.type==='barbarian'&&a.owner===s.r&&!ctx.players.includes(a.owner)){
     const n=ctx.circles?M.reinforcement(w.start,at):ctx.neutralRecruit;
     if(n){a.def+=n;if(a.monsters)a.monsters.push(...M.reinforce(a.monsters,n));}
    }
   }
   if(w.ruleset==='next-1')M.addVictory(w,Object.values(ctx.sites),ctx.players,at);
   else if(w.victoryTarget&&w.vp){for(const s of Object.values(ctx.sites))if(s.type==='barbarian'&&ctx.players.includes(w.site[s.id].owner))w.vp[w.site[s.id].owner]=(w.vp[w.site[s.id].owner]||0)+1;}
  }
  // Existing orders may start before the frozen snapshot; their timed paths stay intact.
  let steps=0;
  while(steps++<1500){
   if(w.ruleset==='next-1'&&w.victory)break;
   const order=w.orders.filter(o=>o.end>=cursor).sort((a,b)=>a.end-b.end)[0];
   const attackOrders=w.orders.filter(o=>o.type==='march'||o.type==='enemy'&&!o.raid&&(!o.movementType||o.movementType==='march')).map(o=>({...o,type:'march',owner:owner(o)}));
   const meet=G.nextEncounter(attackOrders,cursor);
   const at=Math.min(w.nextTick,order?.end??Infinity,meet?.at??Infinity);
   if(at>until||!Number.isFinite(at))break;
   if(at===w.nextTick){tick(at);w.nextTick+=H;}
   else if(meet?.at===at){
    const a=w.orders.find(o=>o.id===meet.attacker.id),b=w.orders.find(o=>o.id===meet.defender.id);
    const A=strength(owner(a),at,true),D=strength(owner(b),at,false),f=a.forecast;
    const m=A!==null&&D!==null?G.deterministicBattle(a.n,b.n,A,D,0,false,w.ruleset==='next-1'):f?.kind==='encounter'&&f.at===at?f:null;
    if(!m){w.orders=w.orders.filter(o=>o.id!==a.id&&o.id!==b.id);stop(a,at,'Mid-path battle · outcome unknown.');stop(b,at,'Mid-path battle · outcome unknown.');}
    else{const winner=m.won?a:b,loser=m.won?b:a;const al=a.n-m.as,dl=b.n-m.ds;winner.n=m.won?m.as:m.ds;w.orders=w.orders.filter(o=>o.id!==loser.id);recover(owner(a),al);recover(owner(b),dl);event(at,winner.to,'Mid-path battle · '+winner.n+' survivors continue.');}
   }else if(order){w.orders=w.orders.filter(o=>o.id!==order.id);finish(order,at);}
   if(w.ruleset==='next-1'&&ctx.foodModel)w.provisioningTarget=food().provision.target;
   cursor=at;
  }
  return {state:w,events,at:until};
 }
 globalThis.KingdomsSimulation={project};
})();
