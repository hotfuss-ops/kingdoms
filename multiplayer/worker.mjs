import {DurableObject} from 'cloudflare:workers';
import {LobbyError,createLobby,joinLobby,claimKingdom,validateStart,lobbyView,member} from './lobby.mjs';
import {createWorld,advance,apply,view,nextEvent} from './engine.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const error=(status,code,message)=>json({error:{code,message}},status);
const newToken=()=>crypto.randomUUID()+crypto.randomUUID();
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
      else if(path==='/api/health'&&request.method==='GET')response=json({lobby:true,gameplay:env.GAMEPLAY_ENABLED==='true',engine:'v1'});
      else if(path==='/api/games'&&request.method==='POST'){
        const id=crypto.randomUUID().replaceAll('-','');
        const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id));
        response=await stub.fetch(new Request('https://campaign.internal/create/'+id,{method:'POST',body:request.body,headers:request.headers}));
      }else{
        const match=path.match(/^\/api\/games\/([a-f0-9]{32})(?:\/(join|claim|start|view|actions))?$/i);
        if(!match)response=error(404,'NOT_FOUND','Unknown endpoint.');
        else{
          const [,id,action]=match;
          const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id.toLowerCase()));
          response=await stub.fetch(new Request('https://campaign.internal/'+(action||'lobby')+'/'+id.toLowerCase(),{method:request.method,headers:request.headers,body:request.method==='POST'?request.body:undefined}));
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
    this.ctx=ctx;this.env=env;this.storage=ctx.storage;
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS lobby (singleton INTEGER PRIMARY KEY CHECK(singleton=1), state TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS world (singleton INTEGER PRIMARY KEY CHECK(singleton=1), state TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS commands (member TEXT NOT NULL, id TEXT NOT NULL, request TEXT NOT NULL, outcome TEXT NOT NULL, PRIMARY KEY(member,id))');
  }
  load(){const row=[...this.sql.exec('SELECT state FROM lobby WHERE singleton=1')][0];return row?JSON.parse(row.state):null;}
  save(lobby){this.sql.exec('INSERT INTO lobby(singleton,state) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET state=excluded.state',JSON.stringify(lobby));}
  loadWorld(){const row=[...this.sql.exec('SELECT state FROM world WHERE singleton=1')][0];return row?JSON.parse(row.state):null;}
  saveWorld(w){this.sql.exec('INSERT INTO world(singleton,state) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET state=excluded.state',JSON.stringify(w));}
  async schedule(){const w=this.loadWorld();if(w){const t=Math.max(Date.now()+1,nextEvent(w)),old=await this.storage.getAlarm();if(old===null||old!==t)await this.storage.setAlarm(t);}}
  async alarm(){return this.ctx.blockConcurrencyWhile(async()=>{this.storage.transactionSync(()=>{const w=this.loadWorld();if(w){advance(w,Math.max(Date.now(),w.processedThrough));this.saveWorld(w);}});await this.schedule();});}
  async fetch(request){return this.ctx.blockConcurrencyWhile(()=>this.handle(request));}
  async handle(request){
    try{
      const [,action,id]=new URL(request.url).pathname.split('/');
      if((action==='lobby'||action==='view')&&request.method==='GET'){
        const hash=await authHash(request);
        const lobby=this.load();
        if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
        if(action==='lobby')return json(lobbyView(lobby,hash));
        const p=member(lobby,hash);if(lobby.status!=='running'||!p.kingdom)throw new LobbyError(409,'NOT_STARTED','Campaign has not started.');
        const result=this.storage.transactionSync(()=>{const w=this.loadWorld();if(!w)throw new LobbyError(503,'WORLD_MISSING','Campaign world unavailable.');const now=Math.max(Date.now(),w.processedThrough),a=advance(w,now);if(a.steps)this.saveWorld(w);return a.caughtUp?view(w,p.kingdom,now):null;});
        await this.schedule();return result?json(result):error(503,'CATCHING_UP','Campaign is catching up. Retry shortly.');
      }
      if(request.method!=='POST'||!['create','join','claim','start','actions'].includes(action))return error(405,'METHOD','Method not allowed.');
      const body=await payload(request);
      if(action==='create'||action==='join'){
        const token=newToken(),hash=await hashToken(token),playerId=crypto.randomUUID();
        const view=this.storage.transactionSync(()=>{
          let lobby=this.load();
          if(action==='create'){
            if(lobby)throw new LobbyError(409,'EXISTS','Game already exists.');
            lobby=createLobby(id,playerId,body.name,hash,Date.now());
          }else{
            if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
            joinLobby(lobby,playerId,body.name,hash);
          }
          this.save(lobby);
          return lobbyView(lobby,hash);
        });
        return json({sessionToken:token,lobby:view},201);
      }
      const hash=await authHash(request);
      if(action==='actions'){
        if(this.env.GAMEPLAY_ENABLED!=='true')throw new LobbyError(503,'ENGINE_PENDING','Gameplay is disabled.');
        if(typeof body.commandId!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(body.commandId)||typeof body.kind!=='string')throw new LobbyError(400,'INVALID_COMMAND','Invalid command identifier or kind.');
        const requestKey=JSON.stringify([body.kind,body.payload]);
        const result=this.storage.transactionSync(()=>{const lobby=this.load();if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');const p=member(lobby,hash);if(lobby.status!=='running'||!p.kingdom)throw new LobbyError(409,'NOT_STARTED','Campaign has not started.');let w=this.loadWorld();if(!w)throw new LobbyError(503,'WORLD_MISSING','Campaign world unavailable.');const now=Math.max(Date.now(),w.processedThrough),a=advance(w,now);if(!a.caughtUp){this.saveWorld(w);return {catchingUp:true};}const prior=[...this.sql.exec('SELECT request,outcome FROM commands WHERE member=? AND id=?',p.id,body.commandId)][0];if(prior&&prior.request!==requestKey)throw new LobbyError(409,'COMMAND_CONFLICT','Command identifier already used.');let outcome;if(prior)outcome=JSON.parse(prior.outcome);else{const draft=JSON.parse(JSON.stringify(w));try{outcome={ok:true,...apply(draft,p.kingdom,body.kind,body.payload,now)};w=draft;}catch(e){outcome={ok:false,message:e.message};}this.sql.exec('INSERT INTO commands(member,id,request,outcome) VALUES(?,?,?,?)',p.id,body.commandId,requestKey,JSON.stringify(outcome));}this.saveWorld(w);return {outcome,state:view(w,p.kingdom,now)};});await this.schedule();return result.catchingUp?error(503,'CATCHING_UP','Campaign is catching up. Retry shortly.'):json(result);
      }
      if(action==='start'&&this.env.GAMEPLAY_ENABLED==='true'){const lobby=this.load();if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');validateStart(lobby,hash);await this.storage.setAlarm(Date.now()+1000);}
      const lobbyResult=this.storage.transactionSync(()=>{
        const lobby=this.load();
        if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
        if(action==='start'){
          validateStart(lobby,hash);
          if(this.env.GAMEPLAY_ENABLED!=='true')throw new LobbyError(503,'ENGINE_PENDING','The multiplayer simulation is not enabled yet.');
          const now=Date.now(),seed=crypto.getRandomValues(new Uint32Array(1))[0];const w=createWorld(now,seed);lobby.status='running';lobby.startedAt=now;lobby.revision++;this.saveWorld(w);this.save(lobby);return lobbyView(lobby,hash);
        }
        claimKingdom(lobby,hash,body.kingdom);
        this.save(lobby);
        return lobbyView(lobby,hash);
      });
      if(action==='start')await this.schedule();return json(lobbyResult);
    }catch(e){return respondError(e);}
  }
}
