import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {suggestionBox} from './suggestions.mjs';
const db=()=>{const d=new DatabaseSync(':memory:');d.exec('CREATE TABLE campaign_suggestions(member TEXT NOT NULL,id TEXT NOT NULL,author TEXT NOT NULL,text TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(member,id))');return {exec(q,...args){return d.prepare(q).all(...args).map(row=>({...row}));}};};
const alice={id:'a',name:'Alice'},bob={id:'b',name:'Bob'};
test('shared list, authenticated authors, multiple suggestions, retry and isolation',()=>{
 const sql=db(),other=db(),a={id:randomUUID(),text:'  First idea  ',author:'Bob'},b={id:randomUUID(),text:'<script>plain text</script>'};
 assert.deepEqual(suggestionBox(sql,alice).entries,[]);
 suggestionBox(sql,alice,a,1);suggestionBox(sql,bob,b,2);suggestionBox(sql,alice,a,3);
 suggestionBox(sql,alice,{id:randomUUID(),text:'Another idea'},4);
 const entries=suggestionBox(sql,bob).entries;
 assert.deepEqual(entries,[{author:'Alice',text:'Another idea',createdAt:4},{author:'Bob',text:b.text,createdAt:2},{author:'Alice',text:'First idea',createdAt:1}]);
 assert.deepEqual(suggestionBox(sql,alice).entries,entries);assert.deepEqual(suggestionBox(other,alice).entries,[]);
 assert.throws(()=>suggestionBox(sql,alice,{...a,text:'Changed'}),{status:409});
 for(const body of [{id:'bad',text:'x'},{id:randomUUID(),text:' '},{id:randomUUID(),text:'x'.repeat(2001)}])assert.throws(()=>suggestionBox(sql,alice,body),{status:400});
 assert.equal(suggestionBox(sql,alice).entries.length,3);
});
