/* Named Test Mode saves, entirely separate from multiplayer. */
const TestSaves=(()=>{
 const prefix='kingdoms-test-save-v1:', migrated='kingdoms-test-legacy-migrated-v1';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(id);
 const newId=()=>globalThis.crypto?.randomUUID?.()||('local-'+Date.now()+'-'+Math.random().toString(36).slice(2));
 const ttl=48*60*60*1000;
 const activity=v=>finite(v?.lastActiveAt)?v.lastActiveAt:v?.savedAt;
 const expired=(v,now=Date.now())=>finite(activity(v))&&now-activity(v)>=ttl;
 function create(name,state,rules,formulas,worldAt,id=newId(),lastActiveAt=Date.now()){
  return {format:'kingdoms-test-save',version:1,id,name:String(name||'Test campaign').trim().slice(0,64)||'Test campaign',savedAt:Date.now(),lastActiveAt,worldAt,state:clone(state),rules:clone(rules),formulas:clone(formulas)};
 }
 function check(v,siteIds,realmIds,buildingKeys,ruleKeys,formulaKeys,defaults={}){
  if(!object(v)||v.format!=='kingdoms-test-save'||v.version!==1||!validId(v.id)||typeof v.name!=='string'||v.name.length>64||!finite(v.worldAt)||!finite(v.savedAt)||!object(v.state)||!object(v.rules)||!object(v.formulas))throw Error('Not a compatible Kingdoms Test Mode save.');
  const s=v.state;
  if(!['start','offset','nextTick','gold','food','innovations'].every(k=>finite(s[k]))||s.start<0||s.nextTick<0||v.worldAt<s.start||s.nextTick<v.worldAt-3600000||s.nextTick>v.worldAt+3600000||!object(s.site)||!Array.isArray(s.orders)||!Array.isArray(s.reports)||!object(s.research)||!object(s.council)||!object(s.council.seats)||!object(s.council.partners)||!object(s.retreats))throw Error('The saved world is incomplete or invalid.');
  const siteSet=new Set(siteIds),realmSet=new Set(realmIds);
  if(Object.keys(s.site).length!==siteIds.length||!siteIds.every(id=>{const a=s.site[id];return object(a)&&realmSet.has(a.owner)&&['pop','def','troops'].every(k=>finite(a[k])&&a[k]>=0)&&object(a.b)&&buildingKeys.every(k=>(k==='fortification'&&!Object.hasOwn(a.b,k))||finite(a.b[k])&&a.b[k]>=0&&Number.isInteger(a.b[k]));}))throw Error('The save uses an incompatible world map.');
  if(!s.orders.every(o=>object(o)&&typeof o.id==='string'&&['build','march','return','transfer','enemy','raidReturn'].includes(o.type)&&siteSet.has(o.to)&&(o.type==='build'?buildingKeys.includes(o.building):siteSet.has(o.from)&&finite(o.n)&&o.n>=0&&Array.isArray(o.hexes)&&Array.isArray(o.legs))&&finite(o.start)&&finite(o.end)&&o.end>=o.start))throw Error('Invalid saved orders.');
  if(!s.reports.every(r=>object(r)&&typeof r.msg==='string'&&finite(r.t)))throw Error('Invalid saved reports.');
  if((Object.hasOwn(s,'timber')&&!finite(s.timber))||!ruleKeys.every(k=>finite(globalThis.KingdomsV36.populationRules(v.rules)[k]??(/^seed(?:Pop|Army)_/.test(k)?defaults[k]:undefined)))||!formulaKeys.every(k=>typeof v.formulas[k]==='string'&&v.formulas[k].length<=500))throw Error('Incompatible game rules.');
  function safe(x,depth=0){
   if(depth>32)return false;
   if(typeof x==='string')return x.length<=20000&&!/[<>"'\x60&]/.test(x);
   if(typeof x==='number')return finite(x);
   if(x===null||typeof x==='boolean')return true;
   if(Array.isArray(x))return x.length<=20000&&x.every(y=>safe(y,depth+1));
   if(object(x))return Object.entries(x).every(([k,y])=>!['__proto__','constructor','prototype'].includes(k)&&/^[a-zA-Z0-9_. -]+$/.test(k)&&safe(y,depth+1));
   return false;
  }
  if(!safe(s)||!safe(v.rules)||!safe(v.formulas))throw Error('The file contains unsupported or unsafe data.');
  return v;
 }
 function prune(storage,now=Date.now()){
  const keys=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(prefix))keys.push(k);}
  for(const k of keys){try{const v=JSON.parse(storage.getItem(k));if(v?.format==='kingdoms-test-save'&&validId(v.id)&&k===prefix+v.id&&expired(v,now))storage.removeItem(k);}catch{}}
 }
 function list(storage){
  prune(storage);
  const out=[];
  for(let i=0;i<storage.length;i++){
   const k=storage.key(i);if(!k?.startsWith(prefix))continue;
   try{const v=JSON.parse(storage.getItem(k));if(v?.format==='kingdoms-test-save'&&validId(v.id)&&k===prefix+v.id)out.push(v);}catch{}
  }
  return out.sort((a,b)=>b.savedAt-a.savedAt);
 }
 function put(storage,v){if(!validId(v.id))throw Error('Invalid save ID.');storage.setItem(prefix+v.id,JSON.stringify(v));return v;}
 function get(storage,id){if(!validId(id))return null;const raw=storage.getItem(prefix+id);if(!raw)return null;const v=JSON.parse(raw);if(expired(v)){remove(storage,id);return null;}return v;}
 function remove(storage,id){if(validId(id))storage.removeItem(prefix+id);}
 function restore(v,now=Date.now()){const s=clone(v.state);s.offset=v.worldAt-now;return {state:s,rules:clone(v.rules),formulas:clone(v.formulas)};}
 return {create,check,list,put,get,remove,restore,newId,migrated,prune,expired,ttl};
})();
