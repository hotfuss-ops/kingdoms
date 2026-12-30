import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../multiplayer/engine-v36.mjs';
const N=globalThis.KingdomsNext,H=E.H,day=24*H;
const world=()=>({ruleset:'next-1'});
const event=(al,dl,site='a')=>({site,attacker:'Solgard',defender:'Mirefen',a:100,d:100,al,dl,victorSide:'attacker',oldOwner:'mire',newOwner:'sol'});
test('Completed UTC days: only three largest contests, every capture, recaptures and quiet days',()=>{
 const w=world(),names=k=>({sol:'Solgard',mire:'Mirefen'})[k];N.chronicleInit(w,2*H);
 for(let i=1;i<=5;i++)N.chronicleRecord(w,(i+2)*H,event(i,10*i,'s'+i),'Site '+i,names);
 N.chronicleRecord(w,12*H,{...event(0,0,'s1'),a:10,d:0,oldOwner:'sol',newOwner:'mire'},'Site 1',names);
 assert.equal(w.warChronicles.length,0);
 N.chronicleAdvance(w,day);
 const first=w.warChronicles[0];assert.equal(first.date,'1970-01-01');assert.match(first.paragraphs[0],/02:00 UTC/);
 assert.match(first.paragraphs[1],/Site 5.*5 for Solgard and 50 for Mirefen/);
 assert.match(first.paragraphs.join(' '),/2 further battles/);
 assert.match(first.paragraphs.join(' '),/Site 1 changed hands 2 times/);
 assert.match(first.paragraphs.join(' '),/Site 2 passed from Mirefen to Solgard/);
 N.chronicleAdvance(w,day);assert.equal(w.warChronicles.length,1);
 N.chronicleRecord(w,day,event(2,30,'boundary'),'Midnight Fort',names);
 N.chronicleAdvance(w,3*day);
 assert.deepEqual(w.warChronicles.map(r=>r.date),['1970-01-03','1970-01-02','1970-01-01']);
 assert.match(w.warChronicles[0].paragraphs.join(' '),/No battles/);
 assert.match(w.warChronicles[1].paragraphs.join(' '),/Midnight Fort/);
});
test('Authoritative capture recorded once despite two private reports; reload and projection preserve completed days',()=>{
 let w=E.createWorld(0,1234,{},21,2000,'next-1');w.raids={};
 E.apply(w,'sol','TRANSFER',{from:'sol0',to:'sol1',n:100},0);
 const o=w.orders.at(-1),end=o.end;w.site.sol1.owner='mire';w.site.sol1.troops=20;
 E.advance(w,end);
 const b=w.realms.sol.reports.find(r=>r.battle).battle;assert.ok(b);
 assert.equal(w.realms.mire.reports.filter(r=>r.battle).length,1);assert.equal(w.chronicleDay.count,1);
 w=JSON.parse(JSON.stringify(w));E.advance(w,day);
 const entry=E.view(w,'sol',day).warChronicles[0];
 assert.match(entry.paragraphs.join(' '),new RegExp('recorded losses were '+b.al+' for Solgard and '+b.dl+' for Mirefen'));
 assert.deepEqual(E.view(w,'mire',day).warChronicles,[entry]);assert.equal(w.chronicleDay.count,0);
 assert.equal(E.view(w,'sol',day).chronicleDay,undefined);
 E.advance(w,2*day);assert.equal(w.warChronicles.length,2);
});
test('Migration starts at the known clock, no historical reconstruction; classic is unchanged',()=>{
 const w=E.createWorld(5*day+3*H,1,{},21,2000,'next-1');w.raids={};delete w.chronicleDay;delete w.warChronicles;
 E.advance(w,6*day);assert.equal(w.warChronicles.length,1);assert.match(w.warChronicles[0].paragraphs[0],/03:00 UTC/);
 const legacy=E.createWorld(0,1,{},17,2000,'classic');legacy.raids={};E.advance(legacy,day);
 assert.equal(legacy.warChronicles,undefined);assert.equal(E.view(legacy,'sol',day).warChronicles,undefined);
});
test('Missing samples are not zero, time retention is exact and latest sample replaces duplicate time',()=>{
 const w=world(),stats={kills:{sol:{sol:0,mire:4}}};
 const data=N.militaryData(['sol','mire'],stats,k=>k==='sol'?0:undefined);
 assert.deepEqual(data,{sol:[0,4,null],mire:[null,null,null]});
 for(let t=0;t<=80*H;t+=4*H)N.sample(w,t,['sol','mire'],stats,k=>k==='sol'?t/H:undefined);
 assert.equal(w.militaryHistory.length,19);
 const rows=N.historyRows(w,81*H,data);assert.equal(rows[0].at,12*H);assert.equal(rows.at(-1).at,81*H);
 assert.deepEqual(N.historyRows(w,80*H,data).at(-1).data,data);
});
test('Final record closes the campaign and is never extended into future days',()=>{
 const w=world();N.chronicleInit(w,0);N.chronicleAdvance(w,4*H,true);N.chronicleAdvance(w,4*day);
 assert.equal(w.warChronicles.length,1);assert.match(w.warChronicles[0].paragraphs[0],/04:00 UTC/);
});
