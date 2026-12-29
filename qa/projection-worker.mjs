import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import * as E from '../multiplayer/engine-v36.mjs';

const dir=await mkdtemp(join(tmpdir(),'kingdoms-v81-')),base='http://127.0.0.1:8788';
let proc,token,path,gid,logs='';
async function start(){
 logs='';
 proc=spawn('node_modules/.bin/wrangler',['dev','--config','multiplayer/wrangler.jsonc','--local','--ip','127.0.0.1','--port','8788','--persist-to',dir],{detached:true,stdio:['ignore','pipe','pipe']});
 proc.stdout.on('data',d=>logs+=d);proc.stderr.on('data',d=>logs+=d);
 for(let i=0;i<80;i++){try{const r=await fetch(base+'/api/health');if(r.ok){assert.equal((await r.json()).stableProjectionOrderIdsVersion,1);return;}}catch{}if(proc.exitCode!==null)break;await delay(1000);}
 throw Error('Local Worker failed to start: '+logs.slice(-4000));
}
async function stop(){
 if(!proc)return;const p=proc;proc=null;
 if(p.exitCode!==null)return;
 const done=once(p,'exit');try{process.kill(-p.pid,'SIGTERM');}catch{}
 await Promise.race([done,delay(5000)]);try{process.kill(-p.pid,'SIGKILL');}catch{}
}
async function request(url,body,auth=token){
 const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 assert.ok(r.ok,url+' '+r.status);return r.json();
}
const command=(kind,payload,commandId=crypto.randomUUID())=>request(path+'/actions',{commandId,kind,payload,economyVersion:57,mapVersion:16});
try{
 await start();
 const created=await request('/api/games',{name:'Cold cache QA',campaignName:'Cold cache QA',mapVersion:16,temporary:true,listed:false});
 gid=created.lobby.id;token=created.sessionToken;path='/api/games/'+gid;
 await request(path+'/claim',{kingdom:'sol'});await request(path+'/start',{});
 // Use a nearby friendly destination from the real map and a confirmed transfer.
 const state=await request(path+'/view?mapVersion=16&economyVersion=57');
 const map=E.campaignMap(16),byHex=new Map(map.hexes.map(h=>[h.id,h]));
 const sites=map.sites.map(s=>({...s,...state.layout?.[s.id]})).filter(s=>s.type!=='land'&&state.site[s.id]?.owner==='sol');
 const origin=sites.find(s=>state.site[s.id].troops>=10),hex=byHex.get(origin.hex);
 const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
 const destinations=sites.filter(s=>s.id!==origin.id).sort((a,b)=>distance(hex,byHex.get(a.hex))-distance(hex,byHex.get(b.hex)));
 let accepted,dest;
 for(const s of destinations){const r=await command('TRANSFER',{from:origin.id,to:s.id,n:10});if(r.outcome.ok){accepted=r;dest=s;break;}}
 assert.ok(accepted,'Could not create a local transfer');
 const march=accepted.state.orders.find(o=>o.type==='transfer'&&o.to===dest.id);
 assert.ok(march?.id);
 // Kill the entire local Worker and restart using the same persisted Durable Object SQLite.
 await stop();await start();
 // First request after restart is the action, not a view (which would mask the defect).
 const id=crypto.randomUUID(),payload={orderId:march.id,to:origin.id};
 const queued=await command('WAYPOINT',payload,id);
 assert.equal(queued.outcome.ok,true,queued.outcome.message);
 assert.equal(queued.state.orders.find(o=>o.id===march.id)?.waypoint,origin.id);
 const replay=await command('WAYPOINT',payload,id);
 assert.equal(replay.outcome.ok,true);assert.equal(replay.state.orders.find(o=>o.id===march.id)?.waypoint,origin.id);
 const rejected=await command('SABOTAGE',{orderId:'forged-foreign-order',expectedCost:1});
 assert.equal(rejected.outcome.ok,false);assert.match(rejected.outcome.message,/reference expired/);
 assert.equal(rejected.state.resources.gold,replay.state.resources.gold);
 console.log('Local Worker restart preserved opaque army ID; real action, idempotent retry, forged-ID rejection and state refresh passed.');
}finally{
 try{if(gid){if(!proc)await start();await request(path+'/delete',{confirm:gid});}}finally{await stop();await rm(dir,{recursive:true,force:true});}
}
