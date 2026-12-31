import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const c=vm.createContext({});for(const f of ['map-v36.js','next-rules.js','combat-calculator.js'])vm.runInContext(readFileSync(f,'utf8'),c);
const calc=c.KingdomsCombatCalculator.calculate,G=c.KingdomsV36,N=c.KingdomsNext;
test('calculator uses the same combat and food modifiers as either ruleset',()=>{
 for(const experimental of [false,true])for(const a of [100,180,200,500,700])for(const d of [100,300])for(let ap=0;ap<4;ap++)for(let dp=0;dp<4;dp++){
  const attacker={troops:a,warfare:0,provisioning:ap},defender={troops:d,warfare:2,provisioning:dp,warmaster:true};
  const r=calc({experimental,attacker,defender,fortification:1,tower:true});
  const expected=G.deterministicBattle(a,d,(experimental?0:1)+ap-1,2+1+dp-1,1,true,experimental);
  for(const field of ['won','al','dl','as','ds','rounds'])assert.equal(r[field],expected[field]);
  assert.equal(r.al+r.as,a);assert.equal(r.dl+r.ds,d);
 }
 const r=calc({experimental:true,attacker:{troops:180},defender:{troops:100}});assert(Math.abs(r.armySizeA-.8)<1e-10);assert.equal(r.armySizeD,0);
 assert.throws(()=>calc({experimental:true,attacker:{troops:0},defender:{troops:100}}),/at least one/);
});
