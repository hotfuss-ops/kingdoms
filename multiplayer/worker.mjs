import {DurableObject} from 'cloudflare:workers';
import {LobbyError,createLobby,joinLobby,kickPlayer,claimKingdom,validateStart,lobbyView,member,validMapVersion,validateCampaignName,publicLobbySummary} from './lobby.mjs';
import * as legacy from './engine.mjs';
import * as modern from './engine-v36.mjs';
import {SITES as legacySites} from './world-v30.mjs';
const engine=w=>w.version===2?modern:legacy;
const createWorld=modern.createWorld,advance=(w,...args)=>engine(w).advance(w,...args),apply=(w,...args)=>engine(w).apply(w,...args),view=(w,...args)=>engine(w).view(w,...args),nextEvent=w=>engine(w).nextEvent(w);
import {ProjectionCache} from './sync.mjs';
import {warChroniclesFor} from './war-chronicles.mjs';
import {suggestionBox} from './suggestions.mjs';
import {TEST_TTL,RESERVATION_GRACE,temporaryExpiry,cleanupReason} from './campaign-lifecycle.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const error=(status,code,message)=>json({error:{code,message}},status);
const newToken=()=>crypto.randomUUID()+crypto.randomUUID();
const CODE_LIFETIME=24*3600000;
const MAX_CAMPAIGNS=4;
// Owner-approved reset of campaigns already present on 2026-12-14; never targets newer games.
const APPROVED_RESET_CUTOFF=Date.parse('2026-12-14T21:47:00Z');
const resetHost=request=>new URL(request.url).hostname==='kingdoms.swkraths89.workers.dev';
const codePattern=/^\d{5}$/;
function registry(env){return env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName('invitation-registry-v1'));}
async function registryRequest(env,action,data){
  return registry(env).fetch(new Request('https://campaign.internal/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}));
}
// Reconcile outside the registry object's serialized request, avoiding a registry/campaign lock cycle.
async function reconcileCapacity(env,approvedReset=false){
 const list=await registryRequest(env,'list-slots',{});
 if(!list.ok)throw new LobbyError(503,'REGISTRY_UNAVAILABLE','Campaign capacity is temporarily unavailable.');
 const {slots}=await list.json(),cleaned={staleReservation:0,expiredTest:0,unusedLobby:0,approvedReset:0};let unverified=0;const observed=new Map();
 for(const slot of slots){
  try{
   const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(slot.id));
   const r=await stub.fetch(new Request('https://campaign.internal/reconcile-slot/'+slot.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reservedAt:slot.reservedAt,approvedReset})}));
   if(!r.ok){unverified++;continue;}
   const {reason,state}=await r.json();observed.set(slot.id,state);if(!reason)continue;
   const released=await registryRequest(env,'release-campaign',{id:slot.id});
   if(!released.ok){unverified++;continue;}cleaned[reason]++;
  }catch{unverified++;}
 }
 const current=await registryRequest(env,'list-slots',{});
 if(!current.ok)throw new LobbyError(503,'REGISTRY_UNAVAILABLE','Campaign capacity is temporarily unavailable.');
 const {slots:remaining}=await current.json();
 const counts={running:0,lobby:0,orphaned:0,reservation:0,unknown:0};
 for(const slot of remaining){const state=observed.get(slot.id);counts[Object.hasOwn(counts,state)?state:'unknown']++;}
 return {used:remaining.length,max:MAX_CAMPAIGNS,available:Math.max(0,MAX_CAMPAIGNS-remaining.length),cleaned,unverified,counts};
}
// Read-only bounded directory: only opted-in lobby metadata; no roster, invite
// code, session token, world data, cleanup or migration on this path.
async function campaignDirectory(env){
 const list=await registryRequest(env,'list-slots',{});
 if(!list.ok)throw new LobbyError(503,'REGISTRY_UNAVAILABLE','Campaign list is temporarily unavailable.');
 const {slots}=await list.json();
 let unavailable=0;
 const summaries=await Promise.all(slots.map(async ({id})=>{
  try{
   const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id));
   const res=await stub.fetch(new Request('https://campaign.internal/directory/'+id));
   if(!res.ok){unavailable++;return null;}
   return (await res.json()).campaign;
  }catch{unavailable++;return null;}
 }));
 return {campaigns:summaries.filter(Boolean).sort((a,b)=>Number(b.joinable)-Number(a.joinable)||a.campaignName.localeCompare(b.campaignName)||a.id.localeCompare(b.id)),unavailable};
}
async function hashToken(token){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function authHash(request){
  const auth=request.headers.get('Authorization')||'';
  if(!/^Bearer [0-9a-f-]{72}$/i.test(auth))throw new LobbyError(401,'UNAUTHORIZED','Player session required.');
  return hashToken(auth.slice(7));
}
async function payload(request){
  const raw=await request.text();
  if(raw.length>4096)throw new LobbyError(413,'TOO_LARGE','Request too large.');
  try{const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b;}
  catch{throw new LobbyError(400,'INVALID_JSON','Expected a JSON object.');}
}
function respondError(e){return e instanceof LobbyError?error(e.status,e.code,e.message):error(500,'SERVER_ERROR','The server could not complete the request.');}
export default {
  async fetch(request,env){
    const origin=request.headers.get('Origin');
    const allowed=env.FRONTEND_ORIGIN;
    if(origin&&origin!==allowed&&origin!==new URL(request.url).origin)return error(403,'ORIGIN_DENIED','Origin not allowed.');
    const headers={'Access-Control-Allow-Origin':origin||allowed,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Max-Age':'600','Vary':'Origin'};
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    let response;
    try{
      const path=new URL(request.url).pathname;
      if(!path.startsWith('/api/')&&env.ASSETS)return env.ASSETS.fetch(request);
      if(path==='/'&&request.method==='GET')response=Response.redirect('https://hotfuss-ops.github.io/kingdoms/'+new URL(request.url).search,302);
      else if(path==='/api/health'&&request.method==='GET')response=json({lobby:true,gameplay:env.GAMEPLAY_ENABLED==='true',engine:'v1',inviteCodes:true,minimumPlayers:1,version:57,syncVersion:1,mapVersion:2,economyVersion:57,cityGrowthVersion:1,waypointVersion:1,fogOfWarVersion:1,playerGarrisonIntelVersion:1,combatModelVersion:1,neutralWarfareStart:1,neutralWarfareIntervalHours:24,campaignDirectoryVersion:1,lobbyKickVersion:1,councilVersion:2,sabotageVersion:1,sabotageCommittedOrdersVersion:1,stableProjectionOrderIdsVersion:1,globalStatsVersion:1,warStatsVersion:1,warChroniclesVersion:1,kingdomSigilsVersion:1,mapGeneratorVersion:1,multipleArmyOrdersVersion:1,fortificationVersion:1,developmentWarfareVersion:1,warlordVersion:2,mapVersions:[2,9,10,11,12,13,14,15,16,17,18,19,...(env.NEXT_PREVIEW==='true'?[20,21,22,23,24,25,26,27,28,29,30,31,32]:[])],newMapVersions:env.NEXT_PREVIEW==='true'?[28,29,30,32,31]:[16,17,18,19],circleVictoryVersion:1,monsterStackVersion:1,kingdomBorderVersion:1,borderMidpointVersion:1,committedCombatVersion:1,logisticsRescheduleVersion:1,terrainTravelVersion:1,riverCrossingHours:globalThis.KingdomsV36.riverCrossingHours,movementRange:8,territorialPressureVersion:1,midPathCombatVersion:1,provisioningVersion:1,settlementTierVersion:7,maxCampaigns:MAX_CAMPAIGNS,privateAccounts:true,accountSyncVersion:1,patchNotesVersion:1,suggestionBoxVersion:1,suggestionManagementVersion:1,committedOrdersVersion:1,waypointForecastVersion:1});
      else if(path==='/api/capacity'&&request.method==='GET')response=json(await reconcileCapacity(env,resetHost(request)));
      else if(path==='/api/admin/settings'&&['GET','POST'].includes(request.method)){
        if(request.method==='POST'&&env.ADMIN_KEY&&request.headers.get('Authorization')!=='Bearer '+env.ADMIN_KEY)throw new LobbyError(403,'ADMIN_REQUIRED','Admin key required.');
        response=await registryRequest(env,request.method==='GET'?'get-settings':'save-settings',request.method==='POST'?await payload(request):{});
      }
      else if(path==='/api/account'&&['GET','POST'].includes(request.method)){
        const auth=request.headers.get('Authorization')||'';
        if(!/^Bearer [a-f0-9]{64}$/.test(auth))throw new LobbyError(401,'ACCOUNT_KEY','A private account key is required.');
        const accountId=await hashToken('kingdoms-account-v1:'+auth.slice(7));
        const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName('account:'+accountId));
        response=await stub.fetch(new Request('https://campaign.internal/account',{method:request.method,headers:{'Content-Type':'application/json'},body:request.method==='POST'?request.body:undefined}));
      }
      else if(path==='/api/games'&&request.method==='GET')response=json(await campaignDirectory(env));
      else if(path==='/api/games'&&request.method==='POST'){
        const body=await payload(request);
        // Reject malformed names or map selectors before reserving an invitation.
        if(body.victoryTarget!==undefined&&![1000,1500,2000].includes(body.victoryTarget))throw new LobbyError(400,'INVALID_VICTORY_TARGET','Choose Short, Medium or Long.');
        if(body.mapVersion>=20&&env.NEXT_PREVIEW!=='true')throw new LobbyError(400,'INVALID_MAP','Preview disabled.');
        if(body.mapVersion!==undefined&&!validMapVersion(body.mapVersion))throw new LobbyError(400,'INVALID_MAP','Choose an available campaign map.');
        if(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>32||/[\u0000-\u001f\u007f]/.test(body.name.trim()))throw new LobbyError(400,'INVALID_NAME','Use 1–32 printable characters.');
        const campaignName=validateCampaignName(body.campaignName);
        if(body.listed!==undefined&&typeof body.listed!=='boolean')throw new LobbyError(400,'INVALID_LISTING','Choose whether to list the game.');
        const id=crypto.randomUUID().replaceAll('-','');
        let reserved=await registryRequest(env,'reserve-code',{id});
        if(reserved.status===409){await reconcileCapacity(env,resetHost(request));reserved=await registryRequest(env,'reserve-code',{id});}
        if(!reserved.ok)response=reserved;
        else{
          const invitation=await reserved.json();
          const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id));
          response=await stub.fetch(new Request('https://campaign.internal/create/'+id,{method:'POST',body:JSON.stringify({name:body.name,...(campaignName?{campaignName,listed:body.listed===true}:{}),invitation,mapVersion:body.mapVersion??16,victoryTarget:body.victoryTarget??1500,temporary:body.temporary===true}),headers:{'Content-Type':'application/json'}}));
          if(!response.ok)await registryRequest(env,'release-campaign',{id,code:invitation.code}).catch(()=>{});
        }
      }else if(/^\/api\/join\/\d{5}$/.test(path)&&request.method==='POST'){
        const code=path.split('/').at(-1), body=await payload(request);
        if(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>32||/[\u0000-\u001f\u007f]/.test(body.name.trim()))throw new LobbyError(400,'INVALID_NAME','Use 1–32 printable characters.');
        const ipHash=await hashToken(request.headers.get('CF-Connecting-IP')||'unknown');
        const resolved=await registryRequest(env,'resolve-code',{code,ipHash});
        if(!resolved.ok)response=resolved;
        else{
          const {id}=await resolved.json();
          const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id));
          response=await stub.fetch(new Request('https://campaign.internal/join/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:body.name,code,joinToken:body.joinToken})}));
        }
      }else{
        const match=path.match(/^\/api\/games\/([a-f0-9]{32})(?:\/(join|claim|kick|start|view|actions|delete|suggestions))?$/i);
        if(!match)response=error(404,'NOT_FOUND','Unknown endpoint.');
        else{
          const [,id,action]=match;
          const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id.toLowerCase()));
          response=await stub.fetch(new Request('https://campaign.internal/'+(action||'lobby')+'/'+id.toLowerCase()+new URL(request.url).search,{method:request.method,headers:request.headers,body:request.method==='POST'?request.body:undefined}));
          if(action==='delete'&&response.ok){const result=await response.json();const released=await registryRequest(env,'release-campaign',{id:id.toLowerCase(),code:result.code});if(!released.ok)throw new LobbyError(503,'SLOT_RELEASE','Campaign deleted, but its slot could not be released. Retry deletion.');response=json({deleted:true});}
        }
      }
    }catch(e){response=respondError(e);}
    const h=new Headers(response.headers);
    for(const [k,v] of Object.entries(headers))if(v)h.set(k,v);
    return new Response(response.body,{status:response.status,headers:h});
  }
};
export class Campaign extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.ctx=ctx;this.env=env;this.storage=ctx.storage;this.worldCache=null;this.lobbyCache=null;this.alarmAt=null;
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS lobby (singleton INTEGER PRIMARY KEY CHECK(singleton=1), state TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS world (singleton INTEGER PRIMARY KEY CHECK(singleton=1), state TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS campaign_suggestions (member TEXT NOT NULL, id TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(member,id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS projection_ids (realm TEXT PRIMARY KEY, ids TEXT NOT NULL)');
    this.projections=this.newProjectionCache();
    this.sql.exec('CREATE TABLE IF NOT EXISTS commands (member TEXT NOT NULL, id TEXT NOT NULL, request TEXT NOT NULL, outcome TEXT NOT NULL, PRIMARY KEY(member,id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS campaign_tracking (singleton INTEGER PRIMARY KEY CHECK(singleton=1))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS deleted_campaign (singleton INTEGER PRIMARY KEY CHECK(singleton=1), host_hash TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS pending_cleanup (singleton INTEGER PRIMARY KEY CHECK(singleton=1), id TEXT NOT NULL)');
  }
  newProjectionCache(){
    return new ProjectionCache(undefined,{
      load:realm=>JSON.parse([...this.sql.exec('SELECT ids FROM projection_ids WHERE realm=?',realm)][0]?.ids??'[]'),
      save:(realm,ids)=>this.sql.exec('INSERT INTO projection_ids(realm,ids) VALUES(?,?) ON CONFLICT(realm) DO UPDATE SET ids=excluded.ids',realm,JSON.stringify(ids))
    });
  }
  async handleAccount(request){
    // Account credentials select a private Durable Object. Only encrypted campaign
    // records are stored; the encryption key never needs to be stored server-side.
    this.sql.exec('CREATE TABLE IF NOT EXISTS account_sessions (id TEXT PRIMARY KEY, ciphertext TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS account_meta (singleton INTEGER PRIMARY KEY CHECK(singleton=1))');
    const exists=()=>[...this.sql.exec('SELECT singleton FROM account_meta WHERE singleton=1')].length>0;
    // Account-local metadata; no changes to campaign sessions or world state.
    this.sql.exec('CREATE TABLE IF NOT EXISTS account_patch_notes (singleton INTEGER PRIMARY KEY CHECK(singleton=1), dismissed_through INTEGER NOT NULL)');
    if(request.method==='GET')return exists()?json({sessions:[...this.sql.exec('SELECT id,ciphertext FROM account_sessions')],dismissedPatchThrough:[...this.sql.exec('SELECT dismissed_through FROM account_patch_notes WHERE singleton=1')][0]?.dismissed_through??0}):error(404,'ACCOUNT_NOT_FOUND','Account not found. Check your private key.');
    if(request.method!=='POST')return error(405,'METHOD','Method not allowed.');
    const body=await payload(request);
    if(body.action==='create'){this.sql.exec('INSERT OR IGNORE INTO account_meta(singleton) VALUES(1)');return json({ok:true});}
    if(!exists())return error(404,'ACCOUNT_NOT_FOUND','Account not found. Check your private key.');
    if(body.action==='dismissPatchNotes'){
      if(!Number.isSafeInteger(body.version)||body.version<1||body.version>1000000)return error(400,'INVALID_PATCH_VERSION','Invalid patch note version.');
      // Monotonic, idempotent and safe if an older browser writes after a newer one.
      this.sql.exec('INSERT INTO account_patch_notes(singleton,dismissed_through) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET dismissed_through=MAX(dismissed_through,excluded.dismissed_through)',body.version);
      return json({ok:true});
    }
    if(typeof body.id!=='string'||! /^[a-f0-9]{32}$/.test(body.id))return error(400,'INVALID_ID','Invalid campaign ID.');
    if(body.action==='remove'){
      this.sql.exec('DELETE FROM account_sessions WHERE id=?',body.id);
    }else if(body.action==='save'||body.action==='link'){
      if(typeof body.ciphertext!=='string'||body.ciphertext.length>3000||! /^[A-Za-z0-9+/=]+$/.test(body.ciphertext))return error(400,'INVALID_RECORD','Invalid encrypted session.');
      const count=[...this.sql.exec('SELECT COUNT(*) AS n FROM account_sessions')][0].n;
      if(count>=100&&! [...this.sql.exec('SELECT id FROM account_sessions WHERE id=?',body.id)].length)return error(409,'ACCOUNT_FULL','Account campaign limit reached.');
      // Recovery is insert-only: an account row created by another device since
      // the client's GET must not be overwritten by a stale repair attempt.
      if(body.action==='link'){
        if([...this.sql.exec('SELECT id FROM account_sessions WHERE id=?',body.id)].length)return error(409,'ACCOUNT_LINK_EXISTS','Campaign already linked; Sync again to check the existing account record.');
        this.sql.exec('INSERT INTO account_sessions(id,ciphertext) VALUES(?,?)',body.id,body.ciphertext);
      }else this.sql.exec('INSERT INTO account_sessions(id,ciphertext) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET ciphertext=excluded.ciphertext',body.id,body.ciphertext);
    }else return error(400,'INVALID_ACTION','Invalid account action.');
    return json({ok:true});
  }
  async handleRegistry(action,request){
    const body=await payload(request),now=Date.now();
    // Only the Worker can route requests here; public endpoints cannot address this object.
    this.sql.exec('CREATE TABLE IF NOT EXISTS invite_codes (code TEXT PRIMARY KEY, game_id TEXT NOT NULL, expires INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS invite_attempts (ip TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS campaign_slots (id TEXT PRIMARY KEY)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS campaign_reservations (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS campaign_slot_meta (singleton INTEGER PRIMARY KEY CHECK(singleton=1))');
    return this.storage.transactionSync(()=>{
      // Import the still-known legacy invitations once, including expired codes
      // still present. Older running worlds register themselves at their next alarm.
      if(![...this.sql.exec('SELECT singleton FROM campaign_slot_meta WHERE singleton=1')].length){
        this.sql.exec('INSERT OR IGNORE INTO campaign_slots(id) SELECT DISTINCT game_id FROM invite_codes');
        this.sql.exec('INSERT INTO campaign_slot_meta(singleton) VALUES(1)');
      }
      if(action==='get-settings'||action==='save-settings'){
        this.sql.exec('CREATE TABLE IF NOT EXISTS campaign_settings (singleton INTEGER PRIMARY KEY CHECK(singleton=1), state TEXT NOT NULL)');
        const G=globalThis.KingdomsV36;
        if(action==='save-settings'){let settings;try{settings=G.validateCampaignSettings(body);}catch(e){return error(400,'INVALID_SETTINGS',e.message);}this.sql.exec('INSERT INTO campaign_settings(singleton,state) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET state=excluded.state',JSON.stringify({...settings,settingsVersion:57}));return json(settings);}
        const row=[...this.sql.exec('SELECT state FROM campaign_settings WHERE singleton=1')][0];const stored=row?JSON.parse(row.state):{};if(stored.settingsVersion!==57&&stored.neutralPopulation===1800)stored.neutralPopulation=1300;return json(G.validateCampaignSettings(stored));
      }
      if(action==='list-slots')return json({slots:[...this.sql.exec('SELECT s.id, COALESCE(r.created_at,0) AS reservedAt FROM campaign_slots s LEFT JOIN campaign_reservations r ON r.id=s.id')]});
      if(action==='track-campaign'){
        if(!/^[a-f0-9]{32}$/.test(body.id||''))return error(400,'INVALID_ID','Invalid campaign.');
        this.sql.exec('INSERT OR IGNORE INTO campaign_slots(id) VALUES(?)',body.id);
        return json({ok:true});
      }
      if(action==='release-campaign'){
        if(!/^[a-f0-9]{32}$/.test(body.id||''))return error(400,'INVALID_ID','Invalid campaign.');
        this.sql.exec('DELETE FROM campaign_slots WHERE id=?',body.id);
        this.sql.exec('DELETE FROM campaign_reservations WHERE id=?',body.id);
        this.sql.exec('DELETE FROM invite_codes WHERE game_id=?',body.id);
        return json({ok:true});
      }
      if(action==='reserve-code'){
        if(!/^[a-f0-9]{32}$/.test(body.id||''))return error(400,'INVALID_ID','Invalid campaign.');
        if([...this.sql.exec('SELECT COUNT(*) AS n FROM campaign_slots')][0].n>=MAX_CAMPAIGNS)return error(409,'CAMPAIGN_LIMIT','All four server-wide campaign slots are occupied. Continue lists only campaigns linked to your username. Switch to the host username to manage an existing campaign.');
        this.sql.exec('DELETE FROM invite_codes WHERE expires<=?',now);
        // Choose a random start and probe without ever overwriting another active lobby.
        const start=crypto.getRandomValues(new Uint32Array(1))[0]%100000;
        for(let i=0;i<100000;i++){
          const code=String((start+i)%100000).padStart(5,'0');
          if([...this.sql.exec('SELECT code FROM invite_codes WHERE code=?',code)].length)continue;
          const expiresAt=now+CODE_LIFETIME;
          this.sql.exec('INSERT INTO invite_codes(code,game_id,expires) VALUES(?,?,?)',code,body.id,expiresAt);
          this.sql.exec('INSERT INTO campaign_slots(id) VALUES(?)',body.id);
          this.sql.exec('INSERT INTO campaign_reservations(id,created_at) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET created_at=excluded.created_at',body.id,now);
          return json({code,expiresAt});
        }
        return error(503,'CODES_FULL','No invitation codes available. Try again later.');
      }
      if(action==='release-code'){
        this.sql.exec('DELETE FROM invite_codes WHERE code=? AND game_id=?',body.code,body.id);
        return json({ok:true});
      }
      if(action==='resolve-code'){
        if(!codePattern.test(body.code||'')||!/^([a-f0-9]{64})$/.test(body.ipHash||''))return error(400,'INVALID_CODE','Enter a five-digit invitation code.');
        this.sql.exec('DELETE FROM invite_attempts WHERE window_start<=?',now-3600000);
        const row=[...this.sql.exec('SELECT window_start,count FROM invite_attempts WHERE ip=?',body.ipHash)][0];
        if(row&&row.count>=30)return error(429,'TOO_MANY_ATTEMPTS','Too many join attempts. Try again later or use an invitation link.');
        this.sql.exec('INSERT INTO invite_attempts(ip,window_start,count) VALUES(?,?,?) ON CONFLICT(ip) DO UPDATE SET count=excluded.count',body.ipHash,row?.window_start??now,(row?.count??0)+1);
        const match=[...this.sql.exec('SELECT game_id,expires FROM invite_codes WHERE code=?',body.code)][0];
        if(!match||match.expires<=now)return error(404,'INVALID_CODE','Invitation code not found or expired. Ask the host for the invitation link.');
        return json({id:match.game_id});
      }
      return error(404,'NOT_FOUND','Unknown invitation action.');
    });
  }
  readLobby(){if(!this.lobbyCache){const row=[...this.sql.exec('SELECT state FROM lobby WHERE singleton=1')][0];if(row)this.lobbyCache=JSON.parse(row.state);}return this.lobbyCache;}
  load(){const lobby=this.readLobby();return lobby?JSON.parse(JSON.stringify(lobby)):null;}
  save(lobby){this.lobbyCache=null;this.sql.exec('INSERT INTO lobby(singleton,state) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET state=excluded.state',JSON.stringify(lobby));}
  readWorld(){
    if(!this.worldCache){const row=[...this.sql.exec('SELECT state FROM world WHERE singleton=1')][0];if(!row)return null;const world=globalThis.KingdomsV36.goldWorld(JSON.parse(row.state)),councilChanged=globalThis.KingdomsV36.migrateCouncilWorld(world);globalThis.KingdomsV36.foodWorld(world);globalThis.KingdomsV36.migrateSettlements(world,world.version===2?modern.campaignMap(world.mapVersion??2).sites:legacySites,true);const researchChanged=globalThis.KingdomsV36.migrateWorldInnovations(world),pressureChanged=(world.version===2?modern:legacy).migrateTerritory(world);if(researchChanged||pressureChanged||councilChanged){if(researchChanged||councilChanged)world.revision++;this.saveWorld(world);}this.worldCache={world,due:nextEvent(world)};}
    return this.worldCache;
  }
  loadWorld(){const cached=this.readWorld();return cached?JSON.parse(JSON.stringify(cached.world)):null;}
  saveWorld(w){
    // Invalidate before writing: an exception or rollback must never leave a dirty cache.
    this.worldCache=null;
    this.sql.exec('INSERT INTO world(singleton,state) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET state=excluded.state',JSON.stringify(w));
  }
  projection(w,k,now,modern,since){
    const chronicles=warChroniclesFor(this.readLobby());
    const project=(world,realm,at)=>world.ruleset==='next-1'?view(world,realm,at):({...view(world,realm,at),warChronicles:chronicles});
    if(modern)return this.projections.response(w,k,now,since,project);
    // Older clients can still play; never send global revision or sequential private IDs.
    const entry=this.projections.current(w,k,now,project);
    return {...entry.state,revision:now,serverNow:now};
  }
  async trackCampaign(){
    const lobby=this.readLobby();if(!lobby||[...this.sql.exec('SELECT singleton FROM campaign_tracking WHERE singleton=1')].length)return;
    const response=await registryRequest(this.env,'track-campaign',{id:lobby.id});
    if(!response.ok)throw new Error('Campaign registry unavailable');
    this.sql.exec('INSERT OR IGNORE INTO campaign_tracking(singleton) VALUES(1)');
  }
  async expireCampaign(lobby){
    const host=lobby.players.find(p=>p.id===lobby.hostId);
    this.storage.transactionSync(()=>{
      this.worldCache=null;this.lobbyCache=null;
      this.sql.exec('INSERT OR IGNORE INTO deleted_campaign(singleton,host_hash) VALUES(1,?)',host.tokenHash);
      this.sql.exec('INSERT OR REPLACE INTO pending_cleanup(singleton,id) VALUES(1,?)',lobby.id);
      this.sql.exec('DELETE FROM commands');this.sql.exec('DELETE FROM projection_ids');this.sql.exec('DELETE FROM campaign_suggestions');this.sql.exec('DELETE FROM world');this.sql.exec('DELETE FROM lobby');
    });
    this.projections=this.newProjectionCache();this.alarmAt=null;
    await this.finishCleanup();
  }
  async finishCleanup(){
    const row=[...this.sql.exec('SELECT id FROM pending_cleanup WHERE singleton=1')][0];if(!row)return;
    try{
      const response=await registryRequest(this.env,'release-campaign',{id:row.id});if(!response.ok)throw Error('Slot release failed');
      this.sql.exec('DELETE FROM pending_cleanup');
      await this.storage.deleteAlarm();
    }catch{await this.storage.setAlarm(Date.now()+60000);}
  }
  async schedule(){
    const cached=this.readWorld(),lobby=this.readLobby(),expiry=temporaryExpiry(lobby);
    if(!cached&&expiry===null)return;
    if(cached)await this.trackCampaign();
    const t=Math.max(Date.now()+1,Math.min(cached?.due??Infinity,expiry??Infinity));
    if(!Number.isFinite(t)){if(await this.storage.getAlarm()!==null)await this.storage.deleteAlarm();this.alarmAt=null;return;}
    if(this.alarmAt===t)return;
    const old=await this.storage.getAlarm();if(old===null||old!==t)await this.storage.setAlarm(t);this.alarmAt=t;
  }
  async alarm(){return this.ctx.blockConcurrencyWhile(async()=>{this.alarmAt=null;if([...this.sql.exec('SELECT id FROM pending_cleanup')].length){await this.finishCleanup();return;}const lobby=this.readLobby(),expiry=temporaryExpiry(lobby);if(lobby&&expiry!==null&&Date.now()>=expiry){await this.expireCampaign(lobby);return;}this.storage.transactionSync(()=>{const w=this.loadWorld();if(w){const a=advance(w,Math.max(Date.now(),w.processedThrough));if(a.steps)this.saveWorld(w);}});await this.schedule();});}
  async fetch(request){return this.ctx.blockConcurrencyWhile(()=>this.handle(request));}
  async handle(request){
    try{
      const url=new URL(request.url),[,action,id]=url.pathname.split('/');
      if(action==='account')return await this.handleAccount(request);
      if(request.method==='POST'&&['reserve-code','resolve-code','release-code','track-campaign','release-campaign','get-settings','save-settings','list-slots'].includes(action))return await this.handleRegistry(action,request);
      if(action==='reconcile-slot'&&request.method==='POST'){
        const {reservedAt,approvedReset}=await payload(request),lobby=this.readLobby();
        const hasWorld=[...this.sql.exec('SELECT singleton FROM world WHERE singleton=1')].length>0;
        // Internal only: require an old reservation and, if present, an old lobby. A fixed
         // cutoff makes retries idempotent and ensures future games cannot be reset.
         const reset=approvedReset===true&&Number.isFinite(reservedAt)&&reservedAt<=APPROVED_RESET_CUTOFF&&(lobby?Number.isFinite(lobby.createdAt)&&lobby.createdAt<=APPROVED_RESET_CUTOFF:true);
         const reason=reset?'approvedReset':cleanupReason(lobby,hasWorld,Number.isFinite(reservedAt)?reservedAt:Date.now(),Date.now());
         if(reset&&!lobby){
           this.storage.transactionSync(()=>{this.worldCache=null;this.lobbyCache=null;this.sql.exec('INSERT OR IGNORE INTO deleted_campaign(singleton,host_hash) VALUES(1,?)','owner-approved-reset');this.sql.exec('DELETE FROM commands');this.sql.exec('DELETE FROM projection_ids');this.sql.exec('DELETE FROM campaign_suggestions');this.sql.exec('DELETE FROM world');this.sql.exec('DELETE FROM lobby');});
           this.projections=this.newProjectionCache();this.alarmAt=null;await this.storage.deleteAlarm();
         }
        if(reason&&lobby)await this.expireCampaign(lobby);
        return json({reason,state:lobby?(lobby.status==='running'?(hasWorld?'running':'orphaned'):'lobby'):(hasWorld?'orphaned':'reservation')});
      }
      const existing=this.readLobby(),expiry=temporaryExpiry(existing);
      if(action==='directory'&&request.method==='GET'){
        // Unlike capacity maintenance this must never delete or advance campaigns.
        const expired=expiry!==null&&Date.now()>=expiry;
        const unused=existing?.status==='lobby'&&cleanupReason(existing,false,Date.now(),Date.now())==='unusedLobby';
        return json({campaign:!expired&&!unused?publicLobbySummary(existing):null});
      }
      if(existing&&expiry!==null&&Date.now()>=expiry){await this.expireCampaign(existing);return error(404,'NOT_FOUND','Temporary campaign expired and was deleted.');}
      if(action==='suggestions'&&['GET','POST'].includes(request.method)){
        const hash=await authHash(request),lobby=this.readLobby();
        if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
        const player=member(lobby,hash);
        const body=request.method==='POST'?await payload(request):null;
        return json(this.storage.transactionSync(()=>suggestionBox(this.sql,player,body)));
      }
      if((action==='lobby'||action==='view')&&request.method==='GET'){
        const hash=await authHash(request);
        const lobby=this.readLobby();
        if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
        if(action==='lobby'){const result=lobbyView(lobby,hash);await this.trackCampaign();return json(result);}
        const p=member(lobby,hash);if(lobby.status!=='running'||!p.kingdom)throw new LobbyError(409,'NOT_STARTED','Campaign has not started.');
        const cached=this.readWorld();if(!cached)throw new LobbyError(503,'WORLD_MISSING','Campaign world unavailable.');
        const now=Math.max(Date.now(),cached.world.processedThrough);
        let world=cached.world;if(url.searchParams.get('economyVersion')!=='57')return error(426,'CLIENT_UPDATE','Refresh the website for the V57 economy and combat rules.');if(world.version===2&&url.searchParams.get('mapVersion')!==String(world.mapVersion??2))return error(426,'CLIENT_UPDATE','Refresh the website to load the correct campaign map before entering.');
        // Quiet polls do not traverse the map, advance orders, or read/write SQLite.
        if(cached.due<=now){
          world=this.storage.transactionSync(()=>{const w=this.loadWorld(),a=advance(w,now);if(a.steps)this.saveWorld(w);return a.caughtUp?w:null;});
        }
        await this.schedule();
        return world?json(this.projection(world,p.kingdom,now,url.searchParams.get('sync')==='1',url.searchParams.get('since'))):error(503,'CATCHING_UP','Campaign is catching up. Retry shortly.');
      }
      if(request.method!=='POST'||!['create','join','claim','kick','start','actions','delete'].includes(action))return error(405,'METHOD','Method not allowed.');
      const body=await payload(request);
      if(action==='create'||action==='join'){
        const supplied=action==='join'?body.joinToken:undefined;
        if(supplied!==undefined&&(typeof supplied!=='string'||!/^[0-9a-f-]{72}$/i.test(supplied)))throw new LobbyError(400,'INVALID_SESSION','Invalid join session.');
        const token=supplied||newToken(),hash=await hashToken(token),playerId=crypto.randomUUID();
        const view=this.storage.transactionSync(()=>{
          let lobby=this.load();
          if(action==='create'){
            if(lobby||[...this.sql.exec('SELECT singleton FROM deleted_campaign WHERE singleton=1')].length)throw new LobbyError(409,'EXISTS','Game already exists or was deleted.');
            lobby=createLobby(id,playerId,body.name,hash,Date.now(),body.invitation??null,body.mapVersion??16,body.victoryTarget??1500,body.campaignName,body.listed);
            if(body.mapVersion>=20&&this.env.NEXT_PREVIEW==='true')lobby.ruleset='next-1';
            if(body.temporary===true){const override=Number(this.env.TEST_CAMPAIGN_TTL_MS);lobby.temporaryExpiresAt=Date.now()+(Number.isFinite(override)&&override>=1000?Math.min(TEST_TTL,override):TEST_TTL);}
          }else{
            if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
            if(body.code!==undefined&&(!lobby.invitation||lobby.invitation.code!==body.code||lobby.invitation.expiresAt<=Date.now()))throw new LobbyError(404,'INVALID_CODE','Invitation code not found or expired.');
            // A retry after a lost response must return the original seat, not consume another.
            if(supplied&&lobby.players.some(p=>p.tokenHash===hash))return lobbyView(lobby,hash);
            joinLobby(lobby,playerId,body.name,hash);
          }
          this.save(lobby);
          if(action==='create')this.sql.exec('INSERT OR IGNORE INTO campaign_tracking(singleton) VALUES(1)');
          return lobbyView(lobby,hash);
        });
        if(action==='create'&&view.temporaryExpiresAt)await this.schedule();
        return json({sessionToken:token,lobby:view},201);
      }
      const hash=await authHash(request);
      if(action==='delete'){
        const lobby=this.load();
        if(!lobby){const prior=[...this.sql.exec('SELECT host_hash FROM deleted_campaign WHERE singleton=1')][0];if(prior?.host_hash===hash&&body.confirm===id)return json({deleted:true});throw new LobbyError(404,'NOT_FOUND','Game not found.');}
        if(member(lobby,hash).id!==lobby.hostId)throw new LobbyError(403,'HOST_ONLY','Only the host can permanently delete the campaign.');
        if(body.confirm!==id)throw new LobbyError(400,'CONFIRM_REQUIRED','Confirm the campaign identifier.');
        // Clear persisted simulation and command history before cancelling the alarm.
        // If alarm cancellation fails, its next invocation sees no world and cannot reschedule.
        this.storage.transactionSync(()=>{
          this.worldCache=null;this.lobbyCache=null;
          this.sql.exec('INSERT OR IGNORE INTO deleted_campaign(singleton,host_hash) VALUES(1,?)',hash);
          this.sql.exec('DELETE FROM commands');this.sql.exec('DELETE FROM projection_ids');this.sql.exec('DELETE FROM campaign_suggestions');
          this.sql.exec('DELETE FROM world');
          this.sql.exec('DELETE FROM lobby');
        });
        this.projections=this.newProjectionCache();this.alarmAt=null;
        await this.storage.deleteAlarm().catch(()=>{});
        return json({deleted:true,code:lobby.invitation?.code??null});
      }
      if(action==='actions'){
        if(this.env.GAMEPLAY_ENABLED!=='true')throw new LobbyError(503,'ENGINE_PENDING','Gameplay is disabled.');
        if(typeof body.commandId!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(body.commandId)||typeof body.kind!=='string')throw new LobbyError(400,'INVALID_COMMAND','Invalid command identifier or kind.');
        const requestKey=JSON.stringify([body.kind,body.payload]);
        const result=this.storage.transactionSync(()=>{const lobby=this.load();if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');const p=member(lobby,hash);if(lobby.status!=='running'||!p.kingdom)throw new LobbyError(409,'NOT_STARTED','Campaign has not started.');let w=this.loadWorld();if(!w)throw new LobbyError(503,'WORLD_MISSING','Campaign world unavailable.');if(body.economyVersion!==57)throw new LobbyError(426,'CLIENT_UPDATE','Refresh the website for the V57 economy and combat rules.');if(w.version===2&&body.mapVersion!==(w.mapVersion??2))throw new LobbyError(426,'CLIENT_UPDATE','Refresh the website to load the correct campaign map.');const now=Math.max(Date.now(),w.processedThrough),a=advance(w,now);if(!a.caughtUp){this.saveWorld(w);return {catchingUp:true};}const prior=[...this.sql.exec('SELECT request,outcome FROM commands WHERE member=? AND id=?',p.id,body.commandId)][0];if(prior&&prior.request!==requestKey)throw new LobbyError(409,'COMMAND_CONFLICT','Command identifier already used.');let outcome;if(prior){const stored=JSON.parse(prior.outcome);outcome={ok:stored.ok,...(stored.message?{message:stored.message}:{})};}else{const draft=JSON.parse(JSON.stringify(w));try{const payload=['WAYPOINT','SABOTAGE','CANCEL_MARCH','CANCEL_WAYPOINT'].includes(body.kind)?{...body.payload,orderId:this.projections.resolveOrder(p.kingdom,body.payload?.orderId)}:body.payload;if(['WAYPOINT','SABOTAGE','CANCEL_MARCH','CANCEL_WAYPOINT'].includes(body.kind)&&payload.orderId===null)throw Error('Army reference expired. Your army list has been refreshed; review it and try again.');outcome={ok:true,...apply(draft,p.kingdom,body.kind,payload,now)};w=draft;}catch(e){outcome={ok:false,message:e.message};}this.sql.exec('INSERT INTO commands(member,id,request,outcome) VALUES(?,?,?,?)',p.id,body.commandId,requestKey,JSON.stringify(outcome));}if(a.steps||!prior&&outcome.ok)this.saveWorld(w);return {outcome,world:w,k:p.kingdom,now};});await this.schedule();return result.catchingUp?error(503,'CATCHING_UP','Campaign is catching up. Retry shortly.'):json({outcome:result.outcome,state:this.projection(result.world,result.k,result.now,body.syncVersion===1,typeof body.syncToken==='string'?body.syncToken:null)});
      }
      let seedSettings;
      if(action==='start'&&this.env.GAMEPLAY_ENABLED==='true'){const lobby=this.load();if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');validateStart(lobby,hash);const config=await registryRequest(this.env,'get-settings',{});if(!config.ok)throw new LobbyError(503,'SETTINGS_UNAVAILABLE','Campaign settings unavailable. Retry starting.');seedSettings=await config.json();await this.storage.setAlarm(Date.now()+1000);this.alarmAt=null;}
      const lobbyResult=this.storage.transactionSync(()=>{
        const lobby=this.load();
        if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
        if(action==='start'){
          validateStart(lobby,hash);
          if(this.env.GAMEPLAY_ENABLED!=='true')throw new LobbyError(503,'ENGINE_PENDING','The multiplayer simulation is not enabled yet.');
          const now=Date.now(),seed=crypto.getRandomValues(new Uint32Array(1))[0];const w=createWorld(now,seed,seedSettings,lobby.mapVersion??2,lobby.victoryTarget??1500,lobby.ruleset??'classic');lobby.status='running';lobby.startedAt=now;lobby.revision++;this.saveWorld(w);this.save(lobby);return lobbyView(lobby,hash);
        }
        if(action==='kick')kickPlayer(lobby,hash,body.playerId);
        else claimKingdom(lobby,hash,body.kingdom);
        this.save(lobby);
        return lobbyView(lobby,hash);
      });
      if(action==='start')await this.schedule();return json(lobbyResult);
    }catch(e){return respondError(e);}
  }
}

