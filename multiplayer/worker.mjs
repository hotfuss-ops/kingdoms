import {DurableObject} from 'cloudflare:workers';
import {LobbyError,createLobby,joinLobby,claimKingdom,validateStart,lobbyView} from './lobby.mjs';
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
    if(origin&&origin!==allowed)return error(403,'ORIGIN_DENIED','Origin not allowed.');
    const headers={'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Max-Age':'600','Vary':'Origin'};
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    let response;
    try{
      const path=new URL(request.url).pathname;
      if(path==='/api/health'&&request.method==='GET')response=json({lobby:true,gameplay:false,engine:'pending'});
      else if(path==='/api/games'&&request.method==='POST'){
        const id=crypto.randomUUID().replaceAll('-','');
        const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id));
        response=await stub.fetch(new Request('https://campaign.internal/create/'+id,{method:'POST',body:request.body,headers:request.headers}));
      }else{
        const match=path.match(/^\/api\/games\/([a-f0-9]{32})(?:\/(join|claim|start))?$/i);
        if(!match)response=error(404,'NOT_FOUND','Unknown endpoint.');
        else{
          const [,id,action]=match;
          const stub=env.CAMPAIGNS.get(env.CAMPAIGNS.idFromName(id.toLowerCase()));
          response=await stub.fetch(new Request('https://campaign.internal/'+(action||'view')+'/'+id.toLowerCase(),{method:request.method,headers:request.headers,body:request.method==='POST'?request.body:undefined}));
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
    this.storage=ctx.storage;
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS lobby (singleton INTEGER PRIMARY KEY CHECK(singleton=1), state TEXT NOT NULL)');
  }
  load(){const row=[...this.sql.exec('SELECT state FROM lobby WHERE singleton=1')][0];return row?JSON.parse(row.state):null;}
  save(lobby){this.sql.exec('INSERT INTO lobby(singleton,state) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET state=excluded.state',JSON.stringify(lobby));}
  async fetch(request){
    try{
      const [,action,id]=new URL(request.url).pathname.split('/');
      if(action==='view'&&request.method==='GET'){
        const hash=await authHash(request);
        const lobby=this.load();
        if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
        return json(lobbyView(lobby,hash));
      }
      if(request.method!=='POST'||!['create','join','claim','start'].includes(action))return error(405,'METHOD','Method not allowed.');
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
      const view=this.storage.transactionSync(()=>{
        const lobby=this.load();
        if(!lobby)throw new LobbyError(404,'NOT_FOUND','Game not found.');
        if(action==='start'){
          validateStart(lobby,hash);
          // Fail closed until the realm-aware engine initializes the entire world
          // atomically and schedules the first event. Never create a partial campaign.
          throw new LobbyError(503,'ENGINE_PENDING','The multiplayer simulation is not connected yet.');
        }
        claimKingdom(lobby,hash,body.kingdom);
        this.save(lobby);
        return lobbyView(lobby,hash);
      });
      return json(view);
    }catch(e){return respondError(e);}
  }
}
