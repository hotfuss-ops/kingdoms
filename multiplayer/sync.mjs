/* Per-player projections. Only rebuild a view after a real simulation event.
   Tokens and projected IDs are opaque and scoped to a single kingdom.
   Bounded in-memory history is disposable; a missing baseline forces a full sync. */
const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const listKeys=['orders','reports','worldEvents'];
function listDiff(old=[],next=[]){
 if(same(old,next))return null;
 const prev=new Map(old.map(x=>[x.id,x])),curr=new Set(next.map(x=>x.id));
 return {upsert:next.filter(x=>!same(prev.get(x.id),x)),remove:old.filter(x=>!curr.has(x.id)).map(x=>x.id),ids:next.map(x=>x.id)};
}
export function diffProjection(old,next){
 const fields={},site={},lists={};
 for(const [k,v] of Object.entries(next)){
  if(k==='site'||listKeys.includes(k))continue;
  if(!same(old[k],v))fields[k]=v;
 }
 for(const [k,v] of Object.entries(next.site))if(!same(old.site[k],v))site[k]=v;
 for(const k of listKeys){const d=listDiff(old[k],next[k]);if(d)lists[k]=d;}
 return {fields,site,lists};
}
export function mergeProjection(old,patch){
 const next={...old,...patch.fields,site:{...old.site,...patch.site}};
 for(const [k,v] of Object.entries(patch.lists)){
  const map=new Map((old[k]||[]).map(x=>[x.id,x]));for(const id of v.remove)map.delete(id);for(const x of v.upsert)map.set(x.id,x);
  next[k]=v.ids.map(id=>map.get(id));if(next[k].some(x=>!x))throw Error('Missing projection list item');
 }
 return next;
}
export class ProjectionCache {
 constructor(makeId=()=>crypto.randomUUID(),idStore=null){this.realms=new Map();this.makeId=makeId;this.idStore=idStore;}
 // IDs are private per realm and must survive Durable Object eviction. Only the
 // bounded currently projected IDs (including retained report links) persist.
 // Projection snapshots and sync tokens remain disposable in-memory data.
 loadIds(k){return new Map(this.idStore?.load(k)||[]);}
 current(w,k,now,project){
  let entry=this.realms.get(k);
  const sightBucket=w.orders?.some(o=>!w.realms?.[o.owner])?Math.floor(now/900000):0;
  const undoBucket=w.ruleset==='next-1'?(w.orders||[]).filter(o=>o.owner===k).flatMap(o=>[Number.isSafeInteger(o.undoUntil)&&now<o.undoUntil?'m:'+o.id:'',Number.isSafeInteger(o.waypointUndoUntil)&&now<o.waypointUndoUntil?'w:'+o.id:''].filter(Boolean)).join('|'):'';
  if(entry&&entry.revision===w.revision&&entry.sightBucket===sightBucket&&entry.undoBucket===undoBucket)return entry;
  const raw=project(w,k,now);
  const {revision,serverNow,...state}=raw;
  const previousIds=entry?.ids||this.loadIds(k),ids=new Map(previousIds),used=new Set();
  const opaque=(type,id)=>{const key=type+':'+id;used.add(key);if(!ids.has(key))ids.set(key,this.makeId());return ids.get(key);};
  state.orders=state.orders.map(o=>({...o,id:opaque('order',o.id)}));
  for(const key of ['reports','worldEvents'])state[key]=(state[key]||[]).map(r=>({...r,id:opaque(key,r.id),link:r.link?{...r.link,...(r.link.order?{order:opaque('order',r.link.order)}:{})}:null}));
  for(const key of ids.keys())if(!used.has(key))ids.delete(key);
  if(this.idStore&&(ids.size!==previousIds.size||[...ids].some(([key,value])=>previousIds.get(key)!==value)))this.idStore.save(k,[...ids]);
  if(entry&&same(entry.state,state)){entry.revision=w.revision;entry.sightBucket=sightBucket;entry.undoBucket=undoBucket;return entry;}
  const token=this.makeId(),history=entry?[{token:entry.token,state:entry.state},...entry.history].slice(0,4):[];
  entry={revision:w.revision,sightBucket,undoBucket,state,token,history,ids};this.realms.set(k,entry);return entry;
 }
 resolveOrder(k,id){const entry=this.realms.get(k);for(const [key,value] of entry?.ids||this.loadIds(k))if(value===id&&key.startsWith('order:'))return key.slice(6);return null;}
 response(w,k,now,since,project){
  const e=this.current(w,k,now,project);
  if(since===e.token)return {sync:'unchanged',token:e.token,serverNow:now};
  const base=e.history.find(x=>x.token===since);
  if(base){const patch=diffProjection(base.state,e.state);const result={sync:'delta',base:since,token:e.token,serverNow:now,patch};if(JSON.stringify(result).length<JSON.stringify(e.state).length)return result;}
  return {sync:'full',token:e.token,serverNow:now,state:e.state};
 }
}
