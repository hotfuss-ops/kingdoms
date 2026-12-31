import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});vm.runInContext(readFileSync('savegames.js','utf8'),context);
const S=vm.runInContext('TestSaves',context);
function storage(){const m=new Map();return {get length(){return m.size},key(i){return [...m.keys()][i]},getItem(k){return m.get(k)??null},setItem(k,v){m.set(k,v)},removeItem(k){m.delete(k)}};}
test('48-hour test-save expiry, including legacy saves and idle autosaves; multiplayer untouched',()=>{
 const db=storage(),now=Date.now(),old=now-S.ttl,base={format:'kingdoms-test-save',version:1,state:{},rules:{},formulas:{},worldAt:now};
 for(const v of [{...base,id:'old-12345',savedAt:now,lastActiveAt:old},{...base,id:'old-23456',savedAt:old},{...base,id:'new-12345',savedAt:old,lastActiveAt:now},{...base,id:'new-23456',savedAt:now}] )S.put(db,v);
 db.setItem('kingdoms-multiplayer-sessions-v1','untouched');
 S.prune(db,now);assert.equal(S.get(db,'old-12345'),null);assert.equal(S.get(db,'old-23456'),null);
 assert.equal(S.list(db).length,2);assert.equal(db.getItem('kingdoms-multiplayer-sessions-v1'),'untouched');
 const updated=S.create('Idle',{}, {},{},now,'old-34567',old);assert.equal(updated.lastActiveAt,old);assert(S.expired(updated,now));S.put(db,updated);assert.equal(S.get(db,'old-34567'),null);
});
