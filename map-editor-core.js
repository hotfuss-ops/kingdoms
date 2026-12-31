/* V80: independent, data-only map planning model. Never mutates the live atlas or world. */
(function(root){
'use strict';
const TERRAIN={
 plains:{label:'Plains',color:'#b8b07b',hours:2.5},forest:{label:'Forest',color:'#4c8056',hours:3},
 hills:{label:'Hills',color:'#a88b58',hours:3},mountain:{label:'Mountain',color:'#777c84',hours:Infinity},
 water:{label:'Water',color:'#315e82',hours:Infinity},river:{label:'River',color:'#62a6b8',hours:3.5},
 desert:{label:'Desert',color:'#d2ab67',hours:2.5},snow:{label:'Snow',color:'#d5e0e5',hours:2.5},
 swamp:{label:'Swamp',color:'#71805d',hours:2.5},darklands:{label:'Darklands',color:'#49495b',hours:2.5}
};
const SITE={ancient:{label:'The Ancient City · 2 VP',icon:'♜♜'},capital:{label:'Capital',icon:'♛'},city:{label:'City / village',icon:'⌂'},settlement:{label:'Settlement',icon:'▣'},farm:{label:'Pasture',icon:'⚘'},mine:{label:'Mine',icon:'◆'},logging:{label:'Logging camp',icon:'▲'},harbor:{label:'Harbor',icon:'⚓'},tower:{label:'Watchtower',icon:'♜'},circle:{label:'Circle of Power',icon:'◎'}};
const PLAYERS=[['sol','Solgard','#efc33c'],['alder','Alderhold','#c95c57'],['frost','Frostmere','#77abd6'],['gild','Gilded League','#c69b58'],['mire','Mirefen','#78a76a'],['azure','Azure Collegium','#6685d9'],['raven','Ravenhold','#9e83c9'],['iron','Ironcrest','#b76c96']];
const NEUTRALS=['Red Tusk Marches','Briar Glen','Karag-Dur','Stonemarket','Thornwood','White March','Raven Coast','Blackwater','Emberfield','Ashen Vale','Windmere','Stormhaven','Silverwood','Greyfen','Oakmarch','Evershall','Cragmoor','Moonfield','Westreach','Northwatch','Wolfswood','Duskfield','Stoneward','Hollowmere','Goldcrest','Rimewood','Cinderfall','Mistvale','Thornmere','Highmoor','Dawnwatch','Greenreach'];
const DEFAULT_NEUTRALS={3:9,4:12,5:15,6:16,7:18,8:20},DIRS=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const id=(q,r)=>q+','+r, xy=t=>[t.q*1.5,(t.r+t.q/2)*Math.sqrt(3)], adjacent=t=>DIRS.map(([a,b])=>id(t.q+a,t.r+b));
const legacyHours={plains:2,forest:2.5,hills:2,mountain:3,water:Infinity,river:3,desert:2,snow:2,swamp:2,darklands:2};
const isLand=t=>!!t&&t.terrain!=='water', hours=(t,profile='new')=>!t?Infinity:(profile==='legacy'?legacyHours[t.terrain]:TERRAIN[t.terrain]?.hours)??Infinity;
const pass=(m,t)=>Number.isFinite(hours(t,m.profile)), regions=m=>Object.values(m.regions), tiles=m=>Object.values(m.tiles), land=m=>tiles(m).filter(isLand);
const clone=o=>JSON.parse(JSON.stringify(o)), clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), safeInt=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const uid=()=>root.crypto?.randomUUID?.()??'draft-'+Date.now()+'-'+Math.random().toString(36).slice(2);
function regionDefaults(p,n){return Object.fromEntries([...PLAYERS.slice(0,p).map(([id,name,color])=>[id,{id,name,kind:'player',color:root.KingdomsNext?.palette[id]??color}]),...Array.from({length:n},(_,i)=>{let id='n'+String(i+1).padStart(2,'0');return [id,{id,name:NEUTRALS[i]??'Frontier '+(i+1),kind:'neutral',color:'#'+['8b9b8a','b0a375','8b9eaa','a18a92','9e976d','788e91'][i%6]}];})]);}
function create({name='Untitled map',players=5,neutrals=DEFAULT_NEUTRALS[players],width=68,height=52}={}){
 if(!safeInt(players,3,8)||!safeInt(neutrals,1,32)||!safeInt(width,20,100)||!safeInt(height,20,100))throw Error('Choose 3–8 players, 1–32 neutral regions, and a 20–100 hex grid.');
 return {version:1,id:uid(),name:String(name).trim().slice(0,100)||'Untitled map',sourceVersion:null,profile:'new',bounds:{q0:0,row0:0,width,height},playerTarget:100,neutralTarget:68,tolerance:20,override:'',center:null,regions:regionDefaults(players,neutrals),tiles:{}};
}
function normalized(raw){
 if(!raw||raw.version!==1||!raw.bounds||!raw.regions||!raw.tiles)throw Error('Invalid map draft (version 1 required).');
 const {q0,row0,width,height}=raw.bounds;if(!safeInt(q0,-500,500)||!safeInt(row0,-500,500)||!safeInt(width,20,100)||!safeInt(height,20,100))throw Error('Invalid grid bounds.');
 const m=create({name:raw.name,width,height});m.bounds={q0,row0,width,height};m.id=typeof raw.id==='string'&&/^[\w-]{1,100}$/.test(raw.id)?raw.id:uid();
 m.sourceVersion=safeInt(raw.sourceVersion,16,32)?raw.sourceVersion:null;m.profile=raw.profile==='legacy'?'legacy':'new';
 m.playerTarget=safeInt(raw.playerTarget,10,500)?raw.playerTarget:100;m.neutralTarget=safeInt(raw.neutralTarget,10,500)?raw.neutralTarget:68;m.tolerance=safeInt(raw.tolerance,0,100)?raw.tolerance:20;m.override=String(raw.override??'').slice(0,1000);m.regions={};
 for(const [k,v] of Object.entries(raw.regions)){if(!/^[a-z][a-z0-9_-]{0,20}$/.test(k)||!v||!['player','neutral'].includes(v.kind))throw Error('Invalid region.');m.regions[k]={id:k,name:String(v.name??k).slice(0,100),kind:v.kind,color:/^#[0-9a-f]{6}$/i.test(v.color)?v.color:'#9ba693'};}
 const p=regions(m).filter(r=>r.kind==='player').length,n=regions(m).length-p;if(!safeInt(p,3,8)||!safeInt(n,1,32))throw Error('Invalid region counts.');
 if(Object.keys(raw.tiles).length>10000)throw Error('Too many tiles.');
 m.tiles={};for(const [k,t] of Object.entries(raw.tiles)){if(!t||!safeInt(t.q,-600,600)||!safeInt(t.r,-650,650)||id(t.q,t.r)!==k||!inside(m,t.q,t.r)||!Object.hasOwn(TERRAIN,t.terrain))throw Error('Invalid hex '+k);const region=isLand(t)&&Object.hasOwn(m.regions,t.region)?t.region:null;
  const site=t.site&&Object.hasOwn(SITE,t.site.type)&&isLand(t)?{type:t.site.type,name:String(t.site.name??SITE[t.site.type].label).slice(0,100),...(t.site.border&&Object.hasOwn(m.regions,t.site.border)?{border:t.site.border}:{}),...(safeInt(t.site.population,0,10000000)?{population:t.site.population}:{})}:null;
  m.tiles[k]={q:t.q,r:t.r,terrain:t.terrain,region,site,...(typeof t.biome==='string'?{biome:t.biome.slice(0,40)}:{})};}
 m.center=typeof raw.center==='string'&&Object.hasOwn(m.tiles,raw.center)?raw.center:null;return m;
}
function inside(m,q,r){const b=m.bounds,row=r+Math.floor(q/2);return q>=b.q0&&q<b.q0+b.width&&row>=b.row0&&row<b.row0+b.height;}
function terrainOf(h){if(h.river===true||h.terrain==='river'||root.KingdomsV36?.isRiver?.(h))return 'river';return ({grassland:'plains',coast:'plains',settlement:'plains',hill:'hills',marsh:'swamp'})[h.terrain]??(Object.hasOwn(TERRAIN,h.terrain)?h.terrain:'plains');}
function fromAtlas(atlas,version){
 if(!atlas?.hexes?.length)throw Error('Map definition unavailable.');
 // Use the canonical current seeded anchors, on deep copies: representative deterministic resource draw, not a live campaign.
 const a=clone(atlas),m=create({name:(a.playerKeys.length)+'-player map copy',players:a.playerKeys.length,neutrals:Object.keys(a.regions).length-a.playerKeys.length});
 const qs=a.hexes.map(h=>h.q),rs=a.hexes.map(h=>h.r+Math.floor(h.q/2));
 const q0=Math.min(...qs)-2,row0=Math.min(...rs)-2,width=Math.max(20,Math.max(...qs)-q0+3),height=Math.max(20,Math.max(...rs)-row0+3);
 m.bounds={q0,row0,width,height};m.sourceVersion=version;m.regions={};const ps=new Set(a.playerKeys);
 for(const [k,v] of Object.entries(a.regions)){m.regions[k]={id:k,name:v.name,kind:ps.has(k)?'player':'neutral',color:a.colors?.[k]??PLAYERS.find(x=>x[0]===k)?.[2]??'#9ba693'};}
 let layout={},pops={};if(root.KingdomsV36?.campaignLayout){let seed=123456;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);({layout,pops}=root.KingdomsV36.campaignLayout(a.sites,a.hexes,a.regions,{},random,{realms:a.playerKeys,preserveGeography:true,symmetric:true,circles:true}));}
 const sitesBy=Object.fromEntries(a.sites.map(s=>[s.id,{...s,...layout[s.id],pop:pops[s.id]??s.pop}]));
 for(let q=q0;q<q0+width;q++)for(let row=row0;row<row0+height;row++){let r=row-Math.floor(q/2);m.tiles[id(q,r)]={q,r,terrain:'water',region:null,site:null};}
 for(const h of a.hexes){let s=sitesBy[h.site],type=s?.ancient?'ancient':s?.type==='town'?(ps.has(s.r)&&s.id===s.r+'0'?'capital':(s.pop>=900?'city':'settlement')):({farm:'farm',mine:'mine',forest:'logging',harbor:'harbor',watchtower:'tower',barbarian:'circle'})[s?.type];m.tiles[id(h.q,h.r)]={q:h.q,r:h.r,terrain:terrainOf(h),biome:h.biome,region:s?.r??h.region,site:type?{type,name:s.name,population:s.pop??0,...(s.border?{border:s.border}:{})}:null};}
 // Legacy capital IDs can differ; choose the largest original town in any player region lacking a capital.
 for(const k of a.playerKeys){let own=land(m).filter(t=>t.region===k&&['city','settlement','capital'].includes(t.site?.type));if(own.length&&!own.some(t=>t.site.type==='capital'))own.sort((u,v)=>v.site.population-u.site.population)[0].site.type='capital';}
 const originalCenter=a.hexes.find(h=>h.id===a.centerHex);m.center=originalCenter?id(originalCenter.q,originalCenter.r):null;if(!m.center)m.center=pickCenter(m);return normalized(m);
}
function target(m,k){return m.regions[k]?.kind==='player'?m.playerTarget:m.neutralTarget;}
function counts(m){let out=Object.fromEntries(regions(m).map(r=>[r.id,0]));for(const t of land(m))if(t.region&&Object.hasOwn(out,t.region))out[t.region]++;return out;}
function suggestedRegion(m,q,r){const count=counts(m), neighbors=adjacent({q,r}).map(k=>m.tiles[k]?.region).filter(k=>k&&Object.hasOwn(m.regions,k));const choices=[...new Set(neighbors)];if(choices.length&&choices.every(k=>count[k]>=target(m,k))){const empty=regions(m).find(r=>!count[r.id]);if(empty)return empty.id;}if(choices.length)return choices.sort((a,b)=>(count[a]>=target(m,a))-(count[b]>=target(m,b))||neighbors.filter(x=>x===b).length-neighbors.filter(x=>x===a).length||count[a]/target(m,a)-count[b]/target(m,b))[0];return regions(m).find(r=>!count[r.id])?.id??null;}
function paint(m,q,r,terrain,region='auto'){if(!inside(m,q,r)||!Object.hasOwn(TERRAIN,terrain))return false;let k=id(q,r),old=m.tiles[k];if(terrain==='water'&&old?.site)return false;
 m.tiles[k]={q,r,terrain,region:terrain==='water'?null:(isLand(old)?old.region:region==='auto'?suggestedRegion(m,q,r):Object.hasOwn(m.regions,region)?region:null),site:old?.site??null};return true;}
function compatible(m,t,type){if(!pass(m,t))return false;if(type==='harbor')return adjacent(t).some(k=>!isLand(m.tiles[k]));if(type==='logging')return ['forest','plains','hills','snow','desert'].includes(t.terrain);if(['capital','city','settlement','circle','farm'].includes(type))return ['plains','hills','desert','snow'].includes(t.terrain);return true;}
function component(m,start,allow){let found=new Set();if(!allow(m.tiles[start]))return found;found.add(start);let queue=[start];for(let i=0;i<queue.length;i++)for(let k of adjacent(m.tiles[queue[i]]))if(!found.has(k)&&allow(m.tiles[k])){found.add(k);queue.push(k);}return found;}
function components(m,group,allow){const left=new Set(group.map(t=>id(t.q,t.r))),out=[];while(left.size){const c=component(m,left.values().next().value,t=>t&&left.has(id(t.q,t.r))&&allow(t));if(!c.size){left.delete(left.values().next().value);continue;}for(const k of c)left.delete(k);out.push([...c]);}return out.sort((a,b)=>b.length-a.length);}
function paths(m,start,weighted=true,within=null){
 const dist=new Map(),steps=new Map(),prev=new Map();if(!pass(m,m.tiles[start])||(within&&!within(m.tiles[start])))return {dist,steps,prev};let heap=[];const push=v=>{let i=heap.push(v)-1;while(i){let p=(i-1)>>1;if(heap[p][0]<=v[0])break;heap[i]=heap[p];i=p;}heap[i]=v;};const pop=()=>{let first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=last[0])break;heap[i]=heap[c];i=c;}heap[i]=last;}return first;};
 dist.set(start,0);steps.set(start,0);push([0,start]);while(heap.length){let [d,k]=pop();if(d!==dist.get(k))continue;for(let n of adjacent(m.tiles[k])){let t=m.tiles[n];if(!pass(m,t)||(within&&!within(t)))continue;let v=d+(weighted?hours(t,m.profile):1);if(v<(dist.get(n)??Infinity)){dist.set(n,v);steps.set(n,steps.get(k)+1);prev.set(n,k);push([v,n]);}}}return {dist,steps,prev};
}
function route(m,from,to){let time=paths(m,from),hex=paths(m,from,false);if(!time.dist.has(to))return null;let path=[to];while(path[0]!==from)path.unshift(time.prev.get(path[0]));return {path,hours:time.dist.get(to),steps:path.length-1,shortestHexes:hex.dist.get(to)};}
const key=t=>id(t.q,t.r), distance=(a,b)=>{let [x,y]=xy(a),[u,v]=xy(b);return Math.hypot(x-u,y-v);}, angle=(a,b)=>{let [x,y]=xy(a),[u,v]=xy(b);return Math.atan2(y-v,x-u);}, angleDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function pickCenter(m){const all=land(m);if(!all.length)return null;let q=all.reduce((a,t)=>a+t.q,0)/all.length,r=all.reduce((a,t)=>a+t.r,0)/all.length;const connected=components(m,all.filter(t=>pass(m,t)),t=>pass(m,t))[0]??[];return connected.sort((a,b)=>distance(m.tiles[a],{q,r})-distance(m.tiles[b],{q,r}))[0]??null;}
function autoRegions(m){
 const all=land(m);if(all.length<regions(m).length)throw Error('Add at least one land tile per region before dividing.');
 if(!m.center)m.center=pickCenter(m);if(!pass(m,m.tiles[m.center]))throw Error('Choose a traversable geographic center first.');
 const center=m.tiles[m.center],p=regions(m).filter(r=>r.kind==='player'),n=regions(m).filter(r=>r.kind==='neutral'),d=paths(m,m.center,false).dist,max=Math.max(...d.values()),chosen=new Map(),used=new Set();
 const pick=(k,t)=>{chosen.set(k,key(t));used.add(key(t));};
 p.forEach((g,i)=>{const cap=all.find(t=>t.region===g.id&&t.site?.type==='capital'&&pass(m,t));if(cap&&!used.has(key(cap))){pick(g.id,cap);return;}
 const a=2*Math.PI*i/p.length-Math.PI/2,candidates=all.filter(t=>!used.has(key(t))&&compatible(m,t,'capital')&&d.has(key(t)));candidates.sort((u,v)=>Math.abs(d.get(key(u))-max*.77)*1.25+angleDiff(angle(u,center),a)*max*.9-(Math.abs(d.get(key(v))-max*.77)*1.25+angleDiff(angle(v,center),a)*max*.9));if(!candidates.length)throw Error('Not enough compatible capital seed tiles.');pick(g.id,candidates[0]);});
 const nearest=new Map(all.map(t=>[key(t),Infinity]));const addSeed=k=>{let seen=component(m,k,isLand);let q=[k],ds=new Map([[k,0]]);for(let i=0;i<q.length;i++)for(const a of adjacent(m.tiles[q[i]]))if(seen.has(a)&&!ds.has(a)){ds.set(a,ds.get(q[i])+1);q.push(a);}for(const [a,v] of ds)nearest.set(a,Math.min(nearest.get(a),v));};
 for(const k of used)addSeed(k);
 for(const g of n){const pool=all.filter(t=>!used.has(key(t))&&pass(m,t));if(!pool.length)throw Error('Not enough traversable neutral region seeds.');pool.sort((a,b)=>(nearest.get(key(b))-nearest.get(key(a)))||distance(b,center)-distance(a,center));pick(g.id,pool[0]);addSeed(key(pool[0]));}
 for(const t of all)t.region=null;let front=new Map(),sizes={};
 for(const [g,k] of chosen){m.tiles[k].region=g;sizes[g]=1;front.set(g,new Set(adjacent(m.tiles[k]).filter(n=>isLand(m.tiles[n]))));}
 let progress=true;while(progress){progress=false;let order=[...chosen.keys()].sort((a,b)=>sizes[a]/target(m,a)-sizes[b]/target(m,b));for(const g of order){const f=front.get(g),seed=m.tiles[chosen.get(g)];let best=null,score=Infinity;for(const k of f){const t=m.tiles[k];if(!t||t.region){f.delete(k);continue;}let neighbors=adjacent(t).filter(n=>m.tiles[n]?.region===g).length, s=distance(seed,t)-neighbors*1.3;if(s<score){score=s;best=k;}}if(!best)continue;const t=m.tiles[best];t.region=g;sizes[g]++;progress=true;f.delete(best);for(const n of adjacent(t))if(isLand(m.tiles[n])&&!m.tiles[n].region)f.add(n);}}
 // Exchange connected frontier cells to reduce area error without breaking either region.
 const assigned=Object.values(sizes).reduce((a,b)=>a+b,0),budget=regions(m).reduce((a,g)=>a+target(m,g.id),0),scale=assigned/budget;
 const desired=Object.fromEntries(regions(m).map(g=>[g.id,target(m,g.id)*scale]));
 const seeds=new Set(chosen.values());
 for(let sweep=0;sweep<10;sweep++){
  let transfers=0;
  for(const t of all){
   const donor=t.region,k=key(t);if(!donor||seeds.has(k)||sizes[donor]<=Math.floor(desired[donor]))continue;
   const near=adjacent(t).map(k=>m.tiles[k]).filter(isLand),other=[...new Set(near.map(t=>t.region).filter(n=>n&&n!==donor))];
   const gain=(g)=>((sizes[donor]-desired[donor])**2+(sizes[g]-desired[g])**2)-((sizes[donor]-1-desired[donor])**2+(sizes[g]+1-desired[g])**2);
   other.sort((a,b)=>gain(b)-gain(a)||near.filter(x=>x.region===b).length-near.filter(x=>x.region===a).length);
   const receiver=other.find(g=>gain(g)>0.05&&sizes[g]<Math.ceil(desired[g]));if(!receiver)continue;
   const own=near.filter(x=>x.region===donor);
   if(own.length>1&&component(m,key(own[0]),x=>x&&x.region===donor&&key(x)!==k).size!==sizes[donor]-1)continue;
   t.region=receiver;sizes[donor]--;sizes[receiver]++;transfers++;
  }
  if(!transfers)break;
 }
 return {sizes,unassigned:all.filter(t=>!t.region).length};
}
function frontier(m,k,other){return land(m).filter(t=>t.region===k&&adjacent(t).some(n=>m.tiles[n]?.region===other));}
function midpoint(m,k,other){const border=frontier(m,k,other),groups=components(m,border,t=>t.region===k),g=groups[0]??[];if(!g.length)return [];const set=new Set(g),bfs=start=>{let d=new Map([[start,0]]),q=[start];for(let i=0;i<q.length;i++)for(let n of adjacent(m.tiles[q[i]]))if(set.has(n)&&!d.has(n)){d.set(n,d.get(q[i])+1);q.push(n);}return {d,end:q[q.length-1]};};const a=bfs(g[0]).end,b=bfs(a),end=b.end,c=bfs(end);return g.sort((u,v)=>Math.abs(b.d.get(u)-c.d.get(u))-Math.abs(b.d.get(v)-c.d.get(v))||distance(m.tiles[u],m.tiles[a])-distance(m.tiles[v],m.tiles[a]));}
function neutralBorders(m,k){return regions(m).filter(r=>r.kind==='neutral').map(r=>({id:r.id,chain:midpoint(m,k,r.id)})).filter(r=>r.chain.length).sort((a,b)=>b.chain.length-a.chain.length);}
function medoid(m,usable,region){
 // Mountains can split one region. Include detours across its boundary.
 const targets=land(m).filter(t=>t.region===region&&pass(m,t)).map(key);
 let best=null,value=Infinity;
 for(const t of usable){
  const frontier=[key(t)],d=new Map([[key(t),0]]);
  let sum=0,left=targets.length;
  for(const id of frontier){
   const cell=m.tiles[id],steps=d.get(id);
   if(cell.region===region){sum+=steps;if(!--left)break;}
   if(sum>=value)break;
   for(const n of adjacent(cell))if(!d.has(n)&&pass(m,m.tiles[n])){d.set(n,steps+1);frontier.push(n)}
  }
  if(!left&&sum<value){value=sum;best=t}
 }
 return best;
}
function capitalPlan(m,caps){
 if(!m.center)m.center=pickCenter(m);if(!pass(m,m.tiles[m.center]))throw Error('Set a traversable geographic center first.');
 const c=m.tiles[m.center],rad=paths(m,m.center,false).dist,radHours=paths(m,m.center).dist;let all=land(m),players=caps.map(x=>x.region),cache=new Map();
 if(caps.every(t=>compatible(m,t,'capital')&&radHours.has(key(t)))&&new Set(caps.map(t=>radHours.get(key(t)))).size===1)return new Map(caps.map(t=>[t.region,key(t)]));
 const list=players.map(k=>all.filter(t=>t.region===k&&compatible(m,t,'capital')&&rad.has(key(t))));if(list.some(l=>!l.length))throw Error('A player region has no reachable capital candidate.');
 const upper=list.map(l=>Math.max(...l.map(t=>rad.get(key(t))))),goal=Math.min(...upper)*.9;
 const candidates=list.map((l,i)=>{let q=l.reduce((a,t)=>a+t.q,0)/l.length,r=l.reduce((a,t)=>a+t.r,0)/l.length,theta=angle({q,r},c);return l.sort((a,b)=>Math.abs(rad.get(key(a))-goal)+angleDiff(angle(a,c),theta)*3-(Math.abs(rad.get(key(b))-goal)+angleDiff(angle(b,c),theta)*3)).slice(0,16);});
 let selection=candidates.map(l=>l[0]);const from=t=>{let k=key(t);if(!cache.has(k))cache.set(k,paths(m,k).dist);return cache.get(k);};
 const spread=a=>Math.max(...a)-Math.min(...a),score=arr=>{const order=[...arr].sort((a,b)=>angle(a,c)-angle(b,c)),rs=arr.map(t=>rad.get(key(t))),hs=arr.map(t=>radHours.get(key(t))),gaps=order.map((t,i)=>from(t).get(key(order[(i+1)%order.length]))??1e5);return spread(rs)*5+spread(hs)*2+spread(gaps)*.8+rs.reduce((sum,n)=>sum+Math.abs(n-goal),0)*1.5-Math.min(...gaps)*.25;};
 for(let pass=0;pass<3;pass++)for(let i=0;i<selection.length;i++){let best=selection[i],s=score(selection);for(const t of candidates[i]){let test=[...selection];test[i]=t;let v=score(test);if(v<s){best=t;s=v;}}selection[i]=best;}
 return new Map(players.map((k,i)=>[k,key(selection[i])]));
}
function capsForRegion(m,k,capPlan=new Map()){
 const touch=new Set(frontierPlayers(m,k));
 if(touch.size!==2||m.profile!=='new')return null;
 const caps=land(m).filter(t=>t.site?.type==='capital'&&touch.has(t.region));
 if(caps.length!==2)return null;
 const ordered=land(m).filter(t=>t.site?.type==='capital').map(t=>m.tiles[capPlan.get(t.region)]??t);
 const center=m.tiles[m.center];if(!center)return null;
 ordered.sort((a,b)=>angle(a,center)-angle(b,center));
 const i=ordered.findIndex((a,i)=>touch.has(a.region)&&touch.has(ordered[(i+1)%ordered.length].region));
 if(i<0)return null;
 const a=paths(m,key(ordered[i])).dist,b=paths(m,key(ordered[(i+1)%ordered.length])).dist;
 return t=>a.get(key(t))-b.get(key(t));
}
function frontierPlayers(m,k){
 return land(m).filter(t=>t.region===k&&pass(m,t)).flatMap(t=>adjacent(t).map(id=>m.tiles[id]).filter(n=>pass(m,n)&&m.regions[n.region]?.kind==='player').map(n=>n.region));
}
function balance(m,{generate=false}={}){
 const by=Object.fromEntries(regions(m).map(r=>[r.id,land(m).filter(t=>t.region===r.id)])),warnings=[],moved=[];const backup=clone(m.tiles);
 if(!m.center)m.center=pickCenter(m);if(!m.center||!pass(m,m.tiles[m.center]))throw Error('Add land and set a traversable geographic center first.');
 // A plan already satisfying every grid constraint needs no destructive
 // reroll. Moving its capitals independently can invalidate shared objectives.
 if(!generate){const d=validate(m);if(!d.issues.length&&new Set(d.radial.map(x=>x.hours)).size===1)return {moved,warnings};}
 if(generate){for(const reg of regions(m)){const existing=by[reg.id].filter(t=>t.site);if(existing.length)continue;
   const canLog=by[reg.id].some(t=>compatible(m,t,'logging')),canPort=by[reg.id].some(t=>compatible(m,t,'harbor'));const types=reg.kind==='player'?['capital','city','settlement','farm','tower','tower','tower','mine','logging','harbor']:['circle','city','settlement','mine',canLog?'logging':'mine','farm'];if(by[reg.id].length<types.length){warnings.push(reg.name+': too few assigned hexes to place standard sites.');continue;}
   const targets=by[reg.id].filter(t=>key(t)!==m.center);
   if(targets.length<types.length){warnings.push(reg.name+' needs more space around the center.');continue;}
   types.forEach((type,i)=>{targets[i].site={type,name:reg.name+' '+SITE[type].label+(types.filter(x=>x===type).length>1?' '+(i+1):''),...((reg.kind==='neutral'&&['city','settlement'].includes(type))?{population:type==='city'?900:400}:{})};});}}
 if(generate&&!land(m).some(t=>t.site?.type==='ancient')){
  if(!m.tiles[m.center].site)m.tiles[m.center].site={type:'ancient',name:'The Ancient City'};
  else warnings.push('Free the center to place the Ancient City.');
 }
 const caps=land(m).filter(t=>t.site?.type==='capital'&&m.regions[t.region]?.kind==='player');let capPlan=new Map();if(caps.length){try{if(new Set(caps.map(t=>t.region)).size!==caps.length)throw Error('Each player region needs exactly one capital.');capPlan=capitalPlan(m,caps);}catch(e){if(generate){m.tiles=backup;throw e;}warnings.push(e.message);}}
 for(const reg of regions(m)){
  const group=by[reg.id],records=group.filter(t=>t.site).map(t=>({old:key(t),site:clone(t.site)}));if(!records.length)continue;
  const placed=new Map(),free=new Set(group.map(key)),place=(record,k)=>{if(!k||!free.has(k))return false;placed.set(k,record.site);free.delete(k);if(k!==record.old)moved.push({from:record.old,to:k,name:record.site.name});return true;};
  const rollback=()=>{for(const t of group)t.site=backup[key(t)]?.site??null;for(let i=moved.length-1;i>=0;i--)if(group.some(t=>key(t)===moved[i].to))moved.splice(i,1);};
  const pick=(record,candidates)=>candidates.find(t=>free.has(key(t))&&compatible(m,t,record.site.type));
  const cap=records.find(r=>r.site.type==='capital'),circle=records.find(r=>r.site.type==='circle');let anchor=null;
  const ancient=records.find(r=>r.site.type==='ancient');
  if(ancient&&!place(ancient,m.center)){warnings.push('Ancient City must be in the central region.');rollback();continue;}
  if(cap){const t=m.tiles[capPlan.get(reg.id)]??m.tiles[cap.old];if(!compatible(m,t,'capital')||!place(cap,key(t))){warnings.push(reg.name+': no compatible capital placement; sites unchanged.');rollback();continue;}anchor=t;}
  const gap=circle&&capsForRegion(m,reg.id,capPlan);
  if(circle){const t=medoid(m,group.filter(t=>free.has(key(t))&&compatible(m,t,'circle')&&(!gap||gap(t)===0)),reg.id);if(!t||!place(circle,key(t))){warnings.push(reg.name+': no compatible Circle placement; sites unchanged.');rollback();continue;}anchor??=t;}
  const towers=records.filter(r=>r.site.type==='tower'),borders=neutralBorders(m,reg.id);let failed=false;
  for(let i=0;i<towers.length;i++){const record=towers[i],border=borders[i];if(!border){failed=true;break;}const t=pick(record,border.chain.map(k=>m.tiles[k]));if(!t){failed=true;break;}record.site.border=border.id;place(record,key(t));}
  if(failed){warnings.push(reg.name+': not enough distinct compatible neutral frontiers for towers; sites unchanged.');rollback();continue;}
  anchor??=group.find(t=>pass(m,t));let rest=records.filter(r=>r!==ancient&&r!==cap&&r!==circle&&r.site.type!=='tower');rest.sort((a,b)=>({harbor:0,logging:1,city:2,settlement:2,farm:3,mine:4}[a.site.type]??5)-({harbor:0,logging:1,city:2,settlement:2,farm:3,mine:4}[b.site.type]??5));
  const distances=anchor?paths(m,key(anchor),false).dist:new Map(),radius=reg.kind==='neutral'?Math.min(7,Math.max(3,Math.floor(Math.sqrt(group.length)/1.5))):4;
  for(let i=0;i<rest.length;i++){const record=rest[i],bearing=i*2*Math.PI/Math.max(1,rest.length),existing=[...placed.keys()].map(k=>paths(m,k,false).dist);
   const town=['city','settlement'].includes(record.site.type);
   const otherTown=[...placed].find(([,s])=>['city','settlement'].includes(s.type));
   const resource=rest.slice(0,i).filter(r=>['logging','mine','farm','harbor'].includes(r.site.type)).length;
   const legal=t=>!gap||(town?Math.abs(gap(t))<=4&&(!otherTown||angleDiff(angle(t,anchor),angle(m.tiles[otherTown[0]],anchor))>Math.PI/2):resource===0?gap(t)<0:gap(t)>0);
   let candidates=group.filter(t=>free.has(key(t))&&compatible(m,t,record.site.type)&&distances.has(key(t))&&legal(t)).map(t=>{const k=key(t),d=distances.get(k),spacing=existing.length?Math.min(...existing.map(ds=>ds.get(k)??Infinity)):radius;return {t,score:Math.abs(d-radius)*1.2+angleDiff(angle(t,anchor),bearing)*2+Math.max(0,3-spacing)*8+Math.max(0,spacing-8)*12+(reg.kind==='neutral'&&d>8?100:0)};}).sort((a,b)=>a.score-b.score);
   if(!candidates.length){failed=true;break;}place(record,key(candidates[0].t));}
  if(failed){warnings.push(reg.name+': no compatible connected tile for every location; sites unchanged.');rollback();continue;}
  for(const t of group)t.site=placed.get(key(t))??null;
 }
 return {moved,warnings};
}
function validate(m){
 const all=land(m),rs=regions(m),cs=counts(m),issues=[],issuesByRegion={},add=(s,k)=>{issues.push(s);if(k)(issuesByRegion[k]??=[]).push(s);},budget=rs.reduce((a,r)=>a+target(m,r.id),0);let unassigned=all.filter(t=>!t.region).length;
 if(all.length!==budget)add('Land budget: '+all.length+' / '+budget+' hexes (water excluded).');if(unassigned)add(unassigned+' land hexes have no region.');
 const landGroups=components(m,all,isLand),travelGroups=components(m,all.filter(t=>pass(m,t)),t=>pass(m,t));if(landGroups.length>1)add('Land has '+landGroups.length+' separate components (islands need review).');if(travelGroups.length>1)add('Traversable terrain has '+travelGroups.length+' separate components (no land route between them).');
 const terrain={};for(const k of Object.keys(TERRAIN)){let list=tiles(m).filter(t=>(t.terrain===k||({Snowfields:'snow','Dunes and oases':'desert',Marsh:'swamp',Darklands:'darklands'})[t.biome]===k)),groups=components(m,list,()=>true);terrain[k]={count:list.length,groups:groups.map(g=>g.length)};if(['mountain','forest'].includes(k)&&groups.some(g=>g.length<5||g.length>(m.sourceVersion===32?15:8)))add(TERRAIN[k].label+': footprint sizes should be 5–8 hexes.');if(['desert','snow','swamp','darklands'].includes(k)&&!(m.sourceVersion>=28&&list.every(t=>t.terrain!==k))){let lo=k==='darklands'?10:40,hi=k==='darklands'?40:m.sourceVersion===32?200:100;if(groups.length!==1||list.length<lo||list.length>hi)add(TERRAIN[k].label+': target one connected '+lo+'–'+hi+'-hex zone.');}if(k==='river'&&groups.some(g=>g.length<6||g.length>10||g.some(key=>adjacent(m.tiles[key]).filter(n=>m.tiles[n]?.terrain==='river').length>2)||!g.some(key=>adjacent(m.tiles[key]).some(n=>m.tiles[n]?.terrain==='water'))))add('Rivers should be connected 6–10-hex, one tile wide and reach water.');}
 const caps=[];for(const r of rs){const group=all.filter(t=>t.region===r.id),sites=group.filter(t=>t.site),get=type=>sites.filter(t=>t.site.type===type),expected=target(m,r.id),tol=r.kind==='neutral'?m.tolerance:0;
 if(Math.abs(group.length-expected)>expected*tol/100)add(r.name+': '+group.length+' / '+expected+' hexes'+(tol?' (±'+tol+'%)':'')+'.',r.id);
 if(group.length&&components(m,group,t=>t.region===r.id).length>1)add(r.name+': disconnected region.',r.id);
 if(r.kind==='player'){if(get('capital').length!==1)add(r.name+': requires one capital.',r.id);else caps.push(get('capital')[0]);if(get('city').length+get('settlement').length!==2||get('tower').length!==3||['mine','harbor','logging','farm'].some(type=>get(type).length!==1))add(r.name+': target 1 capital, 2 other towns, 3 towers and one each of pasture, harbor, mine and logging camp.',r.id);
 const borders=neutralBorders(m,r.id),used=new Set();for(const t of get('tower')){let linked=borders.find(b=>b.chain.includes(key(t))&&!used.has(b.id));if(!linked){add(r.name+': tower lacks a distinct neutral frontier.',r.id);continue;}used.add(linked.id);if(linked.chain.indexOf(key(t))>2)add(r.name+': tower is away from its frontier midpoint.',r.id);}if(borders.length<3)add(r.name+': fewer than 3 neutral frontiers.',r.id);
 }else{if(get('circle').length!==1||get('city').length!==1||get('settlement').length!==1||sites.filter(t=>['mine','logging','harbor','farm'].includes(t.site.type)).length!==3||sites.length-get('ancient').length!==6)add(r.name+': target Circle, Village, Settlement and 3 economic sites.',r.id);}
 if(sites.some(t=>!compatible(m,t,t.site.type)))add(r.name+': incompatible terrain under a location.',r.id);
 if(sites.length){let reachable=new Set([key(sites[0])]),q=[sites[0]];for(let i=0;i<q.length;i++){let d=paths(m,key(q[i]),false).dist;for(const t of sites)if(!reachable.has(key(t))&&(d.get(key(t))??Infinity)<=8){reachable.add(key(t));q.push(t);}}if(reachable.size!==sites.length)add(r.name+': locations do not form a connected 8-hex march network.',r.id);
 if(r.kind==='neutral'&&get('circle').length===1){const ct=get('circle')[0],ds=paths(m,key(ct),false).dist;if(sites.some(t=>(ds.get(key(t))??Infinity)>8))add(r.name+': a site is more than 8 hexes from the Circle.',r.id);const sharing=capsForRegion(m,r.id);
 const ideal=medoid(m,group.filter(t=>key(t)!==m.center&&compatible(m,t,'circle')&&(!sharing||sharing(t)===0)),r.id);if(ideal&&(ds.get(key(ideal))??Infinity)>2)add(r.name+': Circle is away from its compatible graph medoid.',r.id);}}
 }
 const center=m.center&&pass(m,m.tiles[m.center])?m.center:null;let radial=[],pairs=[],neighbors=[],centerRoutes=[],neighborRoutes=[];
 const pathFrom=(prev,from,to)=>{let p=[to];while(p[0]!==from){let k=prev.get(p[0]);if(!k)return [];p.unshift(k);}return p;};
 const regionEdges=new Map(rs.map(r=>[r.id,new Set()]));for(const t of all.filter(t=>pass(m,t)&&t.region))for(const k of adjacent(t)){const n=m.tiles[k];if(pass(m,n)&&n.region&&n.region!==t.region)regionEdges.get(t.region)?.add(n.region);}
 const regionHops=start=>{let q=[start],d=new Map([[start,0]]);for(let i=0;i<q.length;i++)for(const n of regionEdges.get(q[i])??[])if(!d.has(n)){d.set(n,d.get(q[i])+1);q.push(n);}return d;};
 const boundaryDist=start=>{const q=all.filter(t=>t.region===start&&pass(m,t)).map(key),d=new Map(q.map(k=>[k,0]));for(let i=0;i<q.length;i++)for(const n of adjacent(m.tiles[q[i]]))if(pass(m,m.tiles[n])&&!d.has(n)){d.set(n,d.get(q[i])+1);q.push(n);}return d;};
 if(!center)add('Choose a fixed traversable geographic center before balancing capitals.');
 else{const d=paths(m,center,false).dist,travel=paths(m,center),th=travel.dist;radial=caps.map(t=>({region:t.region,hexes:d.get(key(t))??null,hours:th.get(key(t))??null}));centerRoutes=caps.filter(t=>th.has(key(t))).map(t=>({path:pathFrom(travel.prev,center,key(t)),hours:th.get(key(t))}));if(radial.some(x=>x.hexes===null))add('At least one capital cannot reach the center.');let values=radial.filter(x=>x.hexes!==null).map(x=>x.hexes);if(values.length>1&&Math.max(...values)-Math.min(...values)>2)add('Capital-to-center hex distances differ by more than 2 (planning guideline).');
 const ordered=caps.slice().sort((a,b)=>angle(a,m.tiles[center])-angle(b,m.tiles[center]));for(let i=0;i<ordered.length;i++){const a=ordered[i],d=paths(m,key(a),false).dist,travel=paths(m,key(a)),h=travel.dist,buff=boundaryDist(a.region),hops=regionHops(a.region);for(let j=i+1;j<ordered.length;j++){let b=ordered[j],gap=Math.min(...all.filter(t=>t.region===b.region&&pass(m,t)).map(t=>buff.get(key(t))??Infinity)),row={a:a.region,b:b.region,hexes:d.get(key(b))??null,hours:h.get(key(b))??null,frontierGap:Number.isFinite(gap)?Math.max(0,gap-1):null,regionBuffer:hops.has(b.region)?Math.max(0,hops.get(b.region)-1):null};pairs.push(row);if(j===i+1||(i===0&&j===ordered.length-1)){neighbors.push(row);if(h.has(key(b)))neighborRoutes.push({path:pathFrom(travel.prev,key(a),key(b)),hours:h.get(key(b))});}}}if(neighbors.some(x=>x.hexes===null))add('At least one neighboring capital pair has no land route.');let v=neighbors.filter(x=>x.hexes!==null).map(x=>x.hexes);if(v.length>1&&Math.max(...v)-Math.min(...v)>4)add('Neighboring capital gaps differ by more than 4 hexes (planning guideline).');}
 if(m.profile==='new'&&center&&caps.length>=3){
  if(all.filter(t=>t.site?.type==='ancient').length!==1||m.tiles[center]?.site?.type!=='ancient')add('Place one Ancient City on the center hex.');
  const order=caps.slice().sort((a,b)=>angle(a,m.tiles[center])-angle(b,m.tiles[center]));
  const travel=order.map(t=>paths(m,key(t)).dist);
  const inward=new Set();
  for(const [i,t] of order.entries()){
   const j=(i+1)%order.length,k=t.region,other=order[j].region,label=m.regions[k].name;
   const borders=[...regionEdges.get(k)].filter(r=>m.regions[r]?.kind==='neutral');
   const privateEdges=borders.filter(r=>[...regionEdges.get(r)].filter(x=>m.regions[x]?.kind==='player').length===1);
   if(borders.length!==3||privateEdges.length!==1)add(label+' needs one shared neighbor on each side and one inward region.',k);
   else {
    const inner=privateEdges[0],distance=travel[i].get(center);
    if(inward.has(inner)||!Number.isFinite(distance))add(label+' lacks a reachable inward frontier.',k);
    inward.add(inner);
   }
   const common=borders.filter(r=>regionEdges.get(other).has(r));
   if(common.length!==1){add(label+' and '+m.regions[other].name+' need exactly one shared region.',k);continue;}
   const r=common[0],name=m.regions[r].name,group=all.filter(x=>x.region===r&&x.site);
   const delta=x=>travel[i].get(key(x))-travel[j].get(key(x));
   for(const x of group){
    const type=x.site.type,limit=type==='circle'?0:['city','settlement'].includes(type)?4:null;
    if(limit!=null&&!(Math.abs(delta(x))<=limit))add(name+' · '+SITE[type].label+' exceeds the '+limit+'h capital gap.',r);
   }
   const econ=group.filter(x=>['logging','farm','mine','harbor'].includes(x.site.type));
   if(econ.filter(x=>delta(x)<0).length!==1||econ.filter(x=>delta(x)>0).length!==2)add(name+' needs one resource closer to '+label+' and two closer to '+m.regions[other].name+'.',r);
  }
 }
 if(neighbors.some(x=>x.frontierGap===0||x.regionBuffer===0))add('Neighboring player kingdoms touch without a neutral buffer.');return {budget,land:all.length,unassigned,counts:cs,terrain,radial,pairs,neighbors,centerRoutes,neighborRoutes,issues,issuesByRegion,landComponents:landGroups.map(g=>g.length),travelComponents:travelGroups.map(g=>g.length)};
}
root.KingdomsMapEditorCore={TERRAIN,SITE,PLAYERS,DEFAULT_NEUTRALS,DIRS,id,xy,adjacent,isLand,hours,pass,regions,tiles,land,clone,uid,create,normalized,inside,fromAtlas,target,counts,suggestedRegion,paint,compatible,pickCenter,paths,route,autoRegions,balance,validate,neutralBorders};
})(globalThis);
