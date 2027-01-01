/* The host game provides state, map helpers and the existing report dialog. */
function nextGame(){return KingdomsNext.active(state)}
function localSample(t){
 KingdomsNext.sample(state,t,playerRealms,KingdomsGlobalStats.ensureWarStats(state,playerRealms,regions,[state.reports]),localArmyCount);
 state.nextSample=t+4*H;
}
function localReview(a,d,att,def,t,s,extra=0){
 if(!nextGame())return;
 function side(k,attack){
  const warfare=playerRealms.has(k)?k===myRealm?researchLevel('warfare'):0:neutralLevel(t);
  const warmaster=k===myRealm?KingdomsV36.warmasterAttack(state.council):0;
  const total=combatStrength(k,t,attack,attack?extra:0);
  return {warfare,warmaster,total,provisions:total-warfare-warmaster};
 }
 return {...KingdomsNext.review(a,d,side(att,true),side(def,false),s?fortificationLevel(s):0,s?.type==='watchtower'),attackerKind:playerRealms.has(att)?'player':'monster',defenderKind:playerRealms.has(def)?'player':s?.type==='barbarian'||state.site[s?.id]?.monsters?.length?'monster':'neutral'};
}
function nextRoyalEvents(reports,now,battle){
 const military=/^\s*(?:\d[\d,.]*\s+(?:footmen|troops|soldiers)\s+(?:dispatched|continued|reinforced|arrived|returned)\b|(?:military order|march order|garrison transfer)\b)/i;
 return reports.filter(r=>!!r.battle===battle&&r.t>now-24*H&&r.t<=now&&
  (battle||(!['military-order','order'].includes(r.category)&&!military.test(r.msg||''))))
  .sort((a,b)=>b.t-a.t);
}
function nextChronicle(now){
 for(const [id,battle] of [['battleReports',true],['reports',false]]){
  const el=$(id),head=el.previousElementSibling;
  if(!head.querySelector('button')){
   const button=document.createElement('button');button.textContent=head.textContent;
   button.setAttribute('aria-expanded','true');button.setAttribute('aria-controls',id);
   button.onclick=()=>{el.hidden=!el.hidden;button.setAttribute('aria-expanded',String(!el.hidden))};
   head.replaceChildren(button);
  }
  const recent=nextRoyalEvents(state.reports,now,battle);
  const signature=JSON.stringify(recent);
  if(el.dataset.nextEvents===signature&&el.innerHTML)continue;
  el.dataset.nextEvents=signature;
  const html=reportRows(recent);
  if(el.dataset.rendered!==html)el.innerHTML=el.dataset.rendered=html;
 }
}
function nextReport(r){
 const b=r.battle,v=reportVictor(r),ref=chronicleReference(r);
 const eventSite=r.link?.battleSite||b?.site||ref.site||state.orders.find(o=>o.id===ref.order)?.to;
 const located=eventSite&&byId(eventSite)&&state.site[eventSite];
 const hex=located?eventSite:myRealm+'0';
 const locationLabel=!located?'Royal capital (realm-wide event)':b?.encounter&&!r.link?.battleSite?'March destination (older report; exact battle hex unavailable)':byId(hex).type==='land'?'Battlefield hex':byId(hex).name;
 $('battleModal').classList.toggle('battle-report-dialog',!!b);
 $('reportTitle').textContent=b?(b.encounter?'Mid-path battle':b.raid?'Raid on '+locationLabel:'Battle of '+locationLabel):'Royal news & alerts';
 const review=b?.review;
 let html='<p>'+esc(r.msg)+'</p>';
 if(b){
  const key=name=>Object.keys(regions).find(k=>regions[k].name===name)||'';
  const ak=key(b.attacker),dk=key(b.defender);
  const aKind=review?.attackerKind||'monster',dKind=review?.defenderKind||(byId(b.site)?.type==='barbarian'?'monster':'neutral');
  const val=n=>typeof n==='number'?n.toLocaleString('en-US',{maximumFractionDigits:4}):esc(String(n));
  const bonus=n=>n>0?'+'+val(n):val(n);
  const row=(d,label,a,cls='')=>'<div class="battle-columns '+cls+'"><b>'+val(d)+'</b><small>'+esc(label)+'</small><b>'+val(a)+'</b></div>';
  const breakdown=(label,side,size,armor=0,tower=false,attacking=false)=>{
   const items=[['Warfare',side.warfare],['Provisioning',side.provisions],['Warmaster',side.warmaster]];
   if(size)items.push(['Army Size',size]);
   if(!attacking){if(armor-(tower?1:0)>0)items.push(['Fortifications',armor-(tower?1:0)]);if(tower)items.push(['Watchtower',1]);}
   const total=bonus(side.total+size+armor);
   return '<details class="battle-bonus"><summary class="battle-columns"><b>'+(attacking?'—':total)+'</b><small>'+label+' <span aria-hidden="true">▾</span></small><b>'+(attacking?total:'—')+'</b></summary><div class="battle-bonus-items">'+items.map(([name,n])=>row(attacking?'—':bonus(n),name,attacking?bonus(n):'—')).join('')+'</div></details>';
  };
  const recovered=side=>side?side.count+(side.count&&!side.site?' (reserve)':''):'—';
  html='<section class="battle-preview battle-report-card"><div class="battle-columns battle-heading">'+battleFactionHeading('Defender',b.defender,dk,dKind)+'<div class="battle-emblem">'+metricIcon('battle')+'</div>'+battleFactionHeading('Attacker',b.attacker,ak,aKind)+'</div>'+
   row(b.d,'Starting troops',b.a,'battle-arrival')+
   (v&&!v.aborted?battleVictorSummary(v.name,v.survivors,'Victor',v.side==='attacker'?ak:dk,v.side==='attacker'?aKind:dKind):'<div class="battle-victor-summary"><strong>No battle fought</strong></div>')+
   (review&&!v?.aborted?breakdown('Total attack bonus',review.att,review.armySizeA,0,false,true)+breakdown('Total defense bonus',review.def,review.armySizeD,review.armor,review.tower):'')+
   row(b.dl,'Losses',b.al,'battle-loss')+row(b.ds,'Survivors',b.as,'battle-loss')+
   row(recovered(b.recovery?.def),'Troops recovered at capital',recovered(b.recovery?.att))+'</section>'+
   '<p>'+esc(b.gain||'')+' · '+esc(b.army||b.retreat||'')+'</p>'+
   (Object.keys(b.delta||{}).length?table(['Hourly change','Net'],Object.entries(b.delta).map(([k,n])=>[esc(k),sign(n)])):'');
 }
 $('reportBody').innerHTML=html+'<p class="muted">'+esc(locationLabel)+' · '+new Date(r.t).toISOString().slice(0,16).replace('T',' ')+' UTC</p><button class="action">'+(located?'Show hex on map':'Go to capital on map')+'</button>';
 $('reportBody').querySelector('button.action').onclick=()=>{closeReport();visitSite(hex)};
 $('battleModal').showModal();
}
const undoPending=new Set();
function cancelControl(o){
 if(!o?.undoUntil||!KingdomsNext.undoAvailable(state,o,myRealm,world()))return '';
 return '<button type="button" class="action secondary" data-undo="'+o.undoUntil+'" data-undo-order="'+esc(o.id)+'" onclick="undoMarch(\''+esc(o.id)+'\')" aria-label="Cancel this army order">Cancel · '+Math.ceil((o.undoUntil-world())/1000)+'s</button>';
}
async function undoMarch(id){
 if(!nextGame()||simulation||undoPending.has(id))return;
 undoPending.add(id);
 try{
  if(multiplayerRunning){await multiAction('CANCEL_MARCH',{orderId:id});return;}
  process();const o=state.orders.find(o=>o.id===id);
  KingdomsNext.undo(state,o,myRealm,world());
  // Exclude the cancellation from the 24-hour Royal Chronicle just like dispatches.
  report(o.n+' footmen returned to the original garrison · order cancelled.',world(),null,{site:o.from});
  state.reports[0].category='military-order';
  save();render();update();notify('Troops returned to their garrison.');
 }catch(e){notify(e.message);render();update();}
 finally{undoPending.delete(id);for(const b of document.querySelectorAll('[data-undo-order]'))if(b.dataset.undoOrder===id)b.disabled=false;}
}
function cancelWaypointControl(o){
 if(!KingdomsNext.waypointUndoAvailable(state,o,myRealm,world()))return '';
 return '<button type="button" class="action secondary" data-waypoint-undo="'+esc(o.id)+'" onclick="cancelWaypoint(\''+esc(o.id)+'\')">Cancel waypoint · '+Math.ceil((o.waypointUndoUntil-world())/1000)+'s</button>';
}
async function cancelWaypoint(id){
 const key='waypoint:'+id;if(!nextGame()||simulation||undoPending.has(key))return;
 undoPending.add(key);
 try{
  if(multiplayerRunning){await multiAction('CANCEL_WAYPOINT',{orderId:id});return;}
  process();const o=state.orders.find(o=>o.id===id);KingdomsNext.undoWaypoint(state,o,myRealm,world());save();render();update();notify('Second waypoint cancelled. First march continues.');
 }catch(e){notify(e.message);render();update();}
 finally{undoPending.delete(key);}
}
function nextWaypointForecast(o,forecasts){
 if(multiplayerRunning)return o.waypointPreview?.forecast?{order:o.waypointPreview,forecast:o.waypointPreview.forecast}:null;
 const q=forecasts.waypoints?.get(o.id);
 return q&&!troopHidden(byId(q.to))?{order:q,forecast:forecasts.get(q.id)}:null;
}
function marchColumn(o){
 const {forecasts}=armyArrivalForecast(o),f=forecasts.get(o.id),second=nextWaypointForecast(o,forecasts)?.forecast;
 const battle=[f,second].some(x=>['battle','encounter'].includes(x?.kind));
 const report=battle?'<button class="field-waypoint" onclick="armyInfo(\''+esc(o.id)+'\')">View report</button>':'-';
 return '<span>'+report+(o.undoUntil?cancelControl(o):'')+'</span>';
}
function provisioningPanel(e){
 const p=e.provisioning,labels=KingdomsNext.provisioningLabels,multipliers=KingdomsNext.provisioningMultipliers;
 return '<section class="panel pad section"><h3>Army provisioning</h3><label for="provisionSlider">'+p.label+' · '+sign(p.attack)+' Warfare</label><input id="provisionSlider" type="range" min="0" max="3" step="1" value="'+p.level+'" '+(state.victory?'disabled':'')+' onchange="setProvisioning(Number(this.value))" aria-label="Army provisioning"><div class="provision-levels">'+labels.map((label,i)=>'<span class="'+(i>p.max||i===0&&p.max>0?'muted':'')+'">'+label.replace(' provisioned','')+'<br><small>'+(i===0?'Below 100%':(multipliers[i]*100)+'%')+'</small></span>').join('')+'</div><p>Base demand: '+p.base.toFixed(1)+' /h · Allocated demand: '+p.demand.toFixed(1)+' /h · Food surplus: '+sign(p.surplus)+' /h</p><p class="muted">Badly provisioned applies automatically when food is insufficient. Unsupported targets automatically downgrade.</p></section>';
}
function setProvisioning(level){
 if(!nextGame()||state.victory||simulation)return;
 if(!multiplayerRunning)process();
 const p=economy().provisioning;
 if(level<1||level>p.max){notify('Food production cannot support that provisioning level.');render();return;}
 if(multiplayerRunning)return multiAction('PROVISION_ARMY',{level});
 state.provisioningTarget=level;save();render();update();
}
function harborControl(id){
 const mode=KingdomsNext.harborMode(state.site[id]),other=mode==='gold'?'food':'gold';
 return '<button class="action secondary harbor-switch" '+(state.victory?'disabled':'')+' onclick="setHarborOutput(\''+esc(id)+'\',\''+other+'\')" aria-label="Switch harbor to '+other+'">Produce '+(other==='food'?'food':'gold')+'</button>';
}
async function setHarborOutput(id,mode){
 if(!nextGame()||state.victory||simulation||byId(id)?.type!=='harbor'||state.site[id]?.owner!==myRealm||!['gold','food'].includes(mode))return;
 if(multiplayerRunning){const ok=await multiAction('HARBOR_OUTPUT',{siteId:id,mode});if(ok&&popupSite===id)renderMapPopup();return;}
 process();if(state.victory||state.site[id]?.owner!==myRealm)return;
 state.site[id].harborMode=mode;state.provisioningTarget=economy().provisioning.target;save();render();update();if(popupSite===id)renderMapPopup();
}
function incomeLines(key){
 const e=economy();if(e.incomeBreakdown?.[key])return Object.entries(e.incomeBreakdown[key]).map(([label,n])=>'<span>'+esc(label)+' <b>'+Number(n).toLocaleString('en-US',{maximumFractionDigits:2})+'</b></span>').join('');const palaces=own().filter(hasPalace).length;
 const trade=towns().reduce((n,s)=>n+buildingOutput('tradepost',state.site[s.id].b.tradepost),0);
 const entries={
 gold:[['Palaces',5*palaces],['Trading posts',trade],['Mines',e.mines*R('mine')],['Logging camps',e.forests*R('forestGold')],['Ports',e.harbors*R('harbor')],['Innovations',e.goldResearch],['Treasurer',e.goldCouncil],['Upkeep',-e.upkeep],['Net gold',e.gold-e.upkeep]],
 food:[['Base food',e.royalFood],['Palaces',nextGame()?0:200*palaces],['Granaries',buildingOutput('granary',e.granary)],['Pastures',e.farms*R('farm')],['Provisioning',e.foodResearch],['Royal Steward',e.foodCouncil],['Produced',e.food],['Civilians',-e.civilianFood],['Army',-e.armyFood],['Balance',e.food-e.consume]],
 innovations:[['Academies',e.innovations-e.councilInnovation],['Lore Master',e.councilInnovation],['Knowledge',e.innovations]]
 };
 return entries[key].map(([label,n])=>'<span>'+label+' <b>'+Number(n).toLocaleString('en-US',{maximumFractionDigits:2})+'</b></span>').join('');
}
function incomeDialog(key){
 $('reportTitle').textContent='Hourly '+(key==='innovations'?'knowledge':key);
 $('reportBody').innerHTML='<div class="income-lines">'+incomeLines(key)+'</div>';
 $('battleModal').showModal();
}
let historyMetric=0,historySelected=null;
function militaryChart(){
 const keys=[...playerRealms],stats=multiplayerRunning?multiGlobalStats:localGlobalStats();
 const latest=KingdomsNext.militaryData(keys,state.warStats,k=>stats?.find(x=>x.realm===k)?.troops);
 const now=state.victory?.at??(multiplayerRunning&&multiClockAt?multiClockAt:world()),rows=KingdomsNext.historyRows(state,now,latest),value=(r,k)=>r.data?.[k]?.[historyMetric],known=n=>Number.isFinite(n)&&n>=0;
 const peak=Math.max(1,...rows.flatMap(r=>keys.map(k=>value(r,k)).filter(known)));
 const x=t=>40+540*(t-now+72*H)/(72*H),y=n=>158-145*n/peak;
 const label=r=>new Date(r.at).toISOString().slice(5,16).replace('T',' ')+' UTC';
 const read=r=>'<strong>'+label(r)+'</strong><div class="trend-values">'+keys.map(k=>'<span><i style="background:'+colors[k]+'"></i>'+esc(regions[k].name)+' <b>'+(known(value(r,k))?fmt(value(r,k)):'—')+'</b></span>').join('')+'</div>';
 const nearest=t=>rows.reduce((best,r,i)=>Math.abs(r.at-t)<=Math.abs(rows[best].at-t)?i:best,0);
 const selected=historySelected===null?rows.length-1:nearest(historySelected);
 const set=i=>{
  const r=rows[i];if(!r)return;
  historySelected=i===rows.length-1?null:r.at;
  $('trendRead').innerHTML=read(r);$('trendCursor').setAttribute('transform','translate('+x(r.at)+' 0)');
  $('trendSlider').value=i;$('trendSlider').setAttribute('aria-valuetext',label(r));
 };
 window.selectMilitaryTime=value=>set(nearest(now-72*H+(value-40)*72*H/540));
 window.selectMilitarySample=i=>set(Number(i));
 const lines=k=>{
  let segments=[],points=[];const flush=()=>{if(points.length)segments.push(points);points=[];};
  for(let i=0;i<rows.length;i++){const r=rows[i],n=value(r,k);if(i&&r.at-rows[i-1].at>4*H)flush();if(known(n))points.push([x(r.at),y(n)]);else flush();}
  flush();return segments.map(p=>'<polyline fill="none" stroke="'+colors[k]+'" stroke-width="3" points="'+p.map(v=>v.join(',')).join(' ')+'"/>'+p.map(([cx,cy])=>'<circle fill="'+colors[k]+'" cx="'+cx+'" cy="'+cy+'" r="3"/>').join('')).join('');
 };
 return '<section class="trend"><h3>Military history · 72 hours</h3>'+['Army size','Kills','Losses'].map((m,i)=>'<button class="action secondary" aria-pressed="'+(i===historyMetric)+'" onclick="historyMetric='+i+';render()">'+m+'</button>').join('')+
 '<svg viewBox="0 0 600 184" aria-label="Military history chart" onpointerdown="this.setPointerCapture(event.pointerId);selectMilitaryTime((event.clientX-this.getBoundingClientRect().left)*600/this.clientWidth)" onpointermove="if(this.hasPointerCapture(event.pointerId))selectMilitaryTime((event.clientX-this.getBoundingClientRect().left)*600/this.clientWidth)">'+
 '<path d="M40 13H580M40 85H580M40 158H580" stroke="#57605b" fill="none"/><g fill="#e0cd9d" font-size="12"><text x="0" y="16">'+peak+'</text><text x="40" y="178">−72h</text><text x="310" y="178">−36h</text><text x="550" y="178">Now</text></g>'+
 keys.map(lines).join('')+
 '<path id="trendCursor" transform="translate('+x(rows[selected].at)+' 0)" d="M0 5V161" stroke="#fff" stroke-dasharray="4 3"/></svg><input id="trendSlider" type="range" min="0" max="'+(rows.length-1)+'" step="1" value="'+selected+'" aria-label="Military history timestamp" aria-valuetext="'+label(rows[selected])+'" oninput="selectMilitarySample(this.value)"><div id="trendRead">'+read(rows[selected])+'</div><small>Drag to inspect four-hour samples. Kills and losses are cumulative against player kingdoms.'+(state.warStats?.partial?' Older casualty totals may be incomplete.':'')+' A dash means no recorded value.</small></section>';
}
function draftTerrain(){
 const fill={grassland:'#d7ca86',mountain:'#474849',forest:'#428358',hill:'#ad7650',river:'#4299bc'};
 return '<rect width="2400" height="1800" fill="#204b62"/>'+hexes.map(h=>'<polygon points="'+hexVertices(h).map(p=>p.join(',')).join(' ')+'" fill="'+(h.terrain==='grassland'&&h.tint?h.tint:fill[h.terrain])+'" stroke="#433e32" stroke-width=".8" pointer-events="none"/>').join('');
}
