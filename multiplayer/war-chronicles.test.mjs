import test from 'node:test';
import assert from 'node:assert/strict';
import {warChroniclesFor} from './war-chronicles.mjs';
import {diffProjection,mergeProjection} from './sync.mjs';
const original={status:'running',campaignName:'FEMBOY 5P INVITATIONAL',mapVersion:17,players:Array(5),startedAt:Date.parse('2026-12-22T10:00:00Z')};
test('original campaign has five dated verified entries, ordered chronologically',()=>{
 const entries=warChroniclesFor(original);
 assert.deepEqual(entries.map(e=>e.date),['2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29']);
 assert.equal(entries.at(-1).title,'The Blackwater Massacre');assert.match(entries.at(-1).paragraphs.join(' '),/727 warriors/);
});
test('other campaigns and lobby copies do not inherit historical entries',()=>{
 for(const patch of [{campaignName:'Another game'},{startedAt:Date.parse('2026-12-29')},{mapVersion:18},{status:'lobby'},{players:[]}])assert.deepEqual(warChroniclesFor({...original,...patch}),[]);
 assert.deepEqual(warChroniclesFor(null),[]);
});
test('chronicle field synchronizes through normal projection deltas',()=>{
 const a={site:{},warChronicles:[]},b={site:{},warChronicles:warChroniclesFor(original)};
 assert.deepEqual(mergeProjection(a,diffProjection(a,b)),b);
});
