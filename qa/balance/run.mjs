#!/usr/bin/env node
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {writeFileSync,mkdirSync,appendFileSync,unlinkSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {availableParallelism} from 'node:os';
import {makeSchedule,runCampaign,POLICY_NAMES,MAPS} from './simulator.mjs';
function mean(a){return a.length?a.reduce((n,x)=>n+x,0)/a.length:null;}
function median(a){a=[...a].sort((a,b)=>a-b);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null;}
function round(x){return x===null||!Number.isFinite(x)?null:Math.round(x*100)/100;}
function winShare(r,k){return r.winners.includes(k)?1/r.winners.length:0;}
export function summarize(results){
 const mixed=results.filter(r=>r.mode==='mixed'),mirror=results.filter(r=>r.mode==='mirror');
 const strategyByMap=[],strategy=[],mapResults=[],seatResults=[],mirrorByPolicy=[];
 const fields=['vp','circles','population','troops','goldPerHour','knowledgePerHour','recruitsPerHour','researchLevels','foodBalance','losses','land','towns'];
 function strategyStats(rows,p){
  const seats=rows.flatMap(r=>Object.entries(r.realms).filter(([,v])=>v.policy===p).map(([k,v])=>({r,k,v})));
  const d7=seats.flatMap(({r,k})=>{const c=r.checkpoints.find(x=>x.milestone===168);return c?[c.realms[k]]:[];});
  const first=seats.map(x=>x.v.firstCircle).filter(x=>x!==null),completed=seats.filter(x=>x.r.completed);
  const wins=seats.reduce((n,{r,k})=>n+winShare(r,k),0);
  const metrics={};for(const f of fields)metrics[f]=round(median(d7.map(v=>v[f])));
  return {policy:p,appearances:seats.length,completedAppearances:completed.length,wins:round(wins),winRate:round(100*wins/seats.length),expectedWins:round(seats.reduce((n,{r})=>n+(r.completed?1/r.players:0),0)),medianFirstCircleHours:round(median(first)),neverCaptured:seats.length-first.length,medianFinalVP:round(median(seats.map(x=>x.v.vp))),day7Sample:d7.length,day7Median:metrics};
 }
 for(const p of POLICY_NAMES)strategy.push(strategyStats(mixed,p));
 for(const players of Object.keys(MAPS).map(Number)){
  const rows=results.filter(r=>r.players===players);if(!rows.length)continue;
  const m=rows.filter(r=>r.mode==='mixed'),c=rows.filter(r=>r.mode==='mirror'),complete=rows.filter(r=>r.completed);
  for(const p of POLICY_NAMES)if(m.length)strategyByMap.push({players,...strategyStats(m,p)});
  const firstBonus=complete.filter(r=>Object.values(r.realms).some(v=>v.firstCircle!==null));
  const topAt=(r,milestone)=>{const cp=r.checkpoints.find(x=>x.milestone===milestone);if(!cp)return null;const top=Math.max(...Object.values(cp.realms).map(v=>v.vp));if(!top)return null;return Object.keys(cp.realms).filter(k=>cp.realms[k].vp===top);};
  const day3=complete.map(r=>({r,top:topAt(r,72)})).filter(x=>x.top);
  const uniqueFirst=firstBonus.filter(r=>{const f=Math.min(...Object.values(r.realms).filter(v=>v.firstCircle!==null).map(v=>v.firstCircle));return Object.values(r.realms).filter(v=>v.firstCircle===f).length===1;});
  mapResults.push({players,games:rows.length,mixed:m.length,mirror:c.length,completed:complete.length,timeouts:rows.length-complete.length,medianHours:round(median(complete.map(r=>r.hours))),meanHours:round(mean(complete.map(r=>r.hours))),minHours:complete.length?Math.min(...complete.map(r=>r.hours)):null,maxHours:complete.length?Math.max(...complete.map(r=>r.hours)):null,medianFirstCircleHours:round(median(rows.flatMap(r=>Object.values(r.realms).map(v=>v.firstCircle).filter(x=>x!==null)))),firstCaptureWon:uniqueFirst.filter(r=>{const f=Math.min(...Object.values(r.realms).filter(v=>v.firstCircle!==null).map(v=>v.firstCircle));return r.winners.some(k=>r.realms[k].firstCircle===f);}).length,firstCaptureSample:uniqueFirst.length,day3LeaderWon:day3.filter(({r,top})=>r.winners.some(k=>top.includes(k))).length,day3LeaderSample:day3.length});
  for(const p of POLICY_NAMES){const same=c.filter(r=>Object.values(r.realms).every(v=>v.policy===p));if(!same.length)continue;for(const k of Object.keys(same[0].realms))mirrorByPolicy.push({players,policy:p,realm:k,appearances:same.length,wins:round(same.reduce((n,r)=>n+winShare(r,k),0)),meanFinalVP:round(mean(same.map(r=>r.realms[k].vp)))});}
  for(const [mode,group] of [['mixed',m],['mirror',c]])if(group.length){
   for(const k of Object.keys(group[0].realms)){
    const wins=group.reduce((n,r)=>n+winShare(r,k),0),first=group.map(r=>r.realms[k].firstCircle).filter(x=>x!==null);
    seatResults.push({players,mode,realm:k,appearances:group.length,wins:round(wins),winRate:round(100*wins/group.length),expectedRate:round(100/players),medianFirstCircleHours:round(median(first)),meanFinalVP:round(mean(group.map(r=>r.realms[k].vp)))});
   }
  }
 }
 return {games:results.length,completed:results.filter(r=>r.completed).length,timedOut:results.filter(r=>!r.completed).length,mixed:mixed.length,mirror:mirror.length,strategy,strategyByMap,mapResults,seatResults,mirrorByPolicy};
}
export function csv(results){
 const cols=['players','mapVersion','mode','seed','victoryTarget','interval','hours','completed','realm','policy','winnerShare','vp','circles','firstCircle','land','towns','population','troops','goldPerHour','knowledgePerHour','recruitsPerHour','researchLevels','foodBalance','treasury','losses','orders','builds','researches','attacks','transfers'];
 const rows=results.flatMap(r=>Object.entries(r.realms).map(([realm,v])=>({...r,...v,realm,winnerShare:winShare(r,realm),orders:v.actions.total,builds:v.actions.BUILD??0,researches:v.actions.RESEARCH??0,attacks:v.actions.ATTACK??0,transfers:v.actions.TRANSFER??0})));
 return [cols.join(','),...rows.map(r=>cols.map(c=>r[c]??'').join(','))].join('\n')+'\n';
}
if(!isMainThread&&workerData?.balanceWorker){
 parentPort.on('message',({job,index})=>{try{parentPort.postMessage({index,result:runCampaign(job)});}catch(e){parentPort.postMessage({index,error:e.stack??String(e)});}});
}else if(isMainThread&&process.argv[1]&&resolve(process.argv[1])===new URL(import.meta.url).pathname){
 const defaults={maps:'3,5,6,8',blocks:4,controls:8,'mirror-policy':'balanced','trade-ties':'alphabetical',seed:6202601,target:1500,interval:6,'max-hours':720,workers:Math.min(8,availableParallelism()),out:'qa/balance/results'};
 const args={...defaults};
 if(process.argv.includes('--help')){console.log('node qa/balance/run.mjs --maps 3,5,6,8 --blocks 4 --controls 8 --mirror-policy balanced --trade-ties alphabetical --seed 6202601 --target 1500 --interval 6 --max-hours 720 --workers 8 --out qa/balance/results');process.exit(0);}
 for(let i=2;i<process.argv.length;i+=2){const flag=process.argv[i];if(!flag.startsWith('--')||!Object.hasOwn(defaults,flag.slice(2))||process.argv[i+1]===undefined)throw Error('Unknown or incomplete option: '+flag);const key=flag.slice(2);args[key]=typeof defaults[key]==='number'?Number(process.argv[i+1]):process.argv[i+1];}
 const maps=args.maps.split(',').map(Number);
 if(!maps.length||new Set(maps).size!==maps.length||maps.some(m=>!MAPS[m])||!Number.isInteger(args.blocks)||args.blocks<0||!Number.isInteger(args.controls)||args.controls<0||args.blocks+args.controls===0||!Number.isInteger(args.workers)||args.workers<1||args.workers>32||!Number.isInteger(args.seed)||!['alphabetical','random'].includes(args['trade-ties'])||!['all',...POLICY_NAMES].includes(args['mirror-policy']))throw Error('Invalid run settings');
 const schedule=makeSchedule({maps,blocks:args.blocks,controls:args.controls,seed:args.seed,mirrorPolicy:args['mirror-policy'],randomizeTradeTies:args['trade-ties']==='random',victoryTarget:args.target,interval:args.interval,maxHours:args['max-hours']});
 const results=Array(schedule.length);let next=0,done=0,failed=false;
 const prefix=resolve(args.out),partial=prefix+'.partial.jsonl';mkdirSync(dirname(prefix),{recursive:true});writeFileSync(partial,'');
 const pool=[];const start=Date.now();console.error('Starting '+schedule.length+' offline campaigns with '+Math.min(args.workers,schedule.length)+' workers');
 await new Promise((ok,bad)=>{
  const abort=e=>{if(failed)return;failed=true;for(const w of pool)w.terminate();bad(e);};
  const assign=w=>{if(next>=schedule.length)return;const index=next++;w.postMessage({index,job:schedule[index]});};
  for(let i=0;i<Math.min(args.workers,schedule.length);i++){
   const w=new Worker(new URL(import.meta.url),{workerData:{balanceWorker:true}});pool.push(w);
   w.on('error',abort);w.on('exit',code=>{if(!failed&&done<schedule.length)abort(Error('Balance worker exited '+code));});
   w.on('message',({index,result,error})=>{
    if(error){abort(Error(error));return;}
    results[index]=result;appendFileSync(partial,JSON.stringify({index,result})+'\n');done++;if(done%4===0||done===schedule.length)console.error(done+'/'+schedule.length+' campaigns; '+Math.round((Date.now()-start)/1000)+'s elapsed');
    if(done===schedule.length){failed=true;Promise.all(pool.map(x=>x.terminate())).then(ok,bad);}else assign(w);
   });assign(w);
  }
 });
 const summary=summarize(results),metadata={engine:'authoritative multiplayer/engine-v36.mjs',args,policyNames:POLICY_NAMES,wallSeconds:round((Date.now()-start)/1000)};
 mkdirSync(dirname(prefix),{recursive:true});writeFileSync(prefix+'.json',JSON.stringify({metadata,summary,results},null,2)+'\n');writeFileSync(prefix+'.summary.json',JSON.stringify({metadata,summary},null,2)+'\n');writeFileSync(prefix+'.csv',csv(results));unlinkSync(partial);console.log(JSON.stringify({metadata,summary},null,2));
}
