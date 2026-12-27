import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {suggestionBox} from './suggestions.mjs';
const db=()=>{const d=new DatabaseSync(':memory:');d.exec('CREATE TABLE campaign_suggestions(member TEXT NOT NULL,id TEXT NOT NULL,author TEXT NOT NULL,text TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(member,id))');return {exec(q,...args){return d.prepare(q).all(...args).map(row=>({...row}));}};};
const alice={id:randomUUID(),name:'Alice'},bob={id:randomUUID(),name:'Bob'};
test('V72 entries remain readable; authenticated authors, retry and isolation',()=>{
 const sql=db(),other=db(),a={id:randomUUID(),text:'  First idea  ',author:'Bob'},b={id:randomUUID(),text:'<script>plain text</script>'},c={id:randomUUID(),text:'Another idea'};
 // A previously stored V72 row has the same schema; no migration is required.
 sql.exec('INSERT INTO campaign_suggestions(member,id,author,text,created_at) VALUES(?,?,?,?,?)',alice.id,a.id,alice.name,a.text.trim(),1);
 suggestionBox(sql,bob,b,2);suggestionBox(sql,alice,a,3);suggestionBox(sql,alice,c,4);
 const entries=suggestionBox(sql,bob).entries;
 assert.deepEqual(entries,[{member:alice.id,id:c.id,author:'Alice',text:'Another idea',createdAt:4},{member:bob.id,id:b.id,author:'Bob',text:b.text,createdAt:2},{member:alice.id,id:a.id,author:'Alice',text:'First idea',createdAt:1}]);
 assert.deepEqual(suggestionBox(sql,alice).entries,entries);assert.deepEqual(suggestionBox(other,alice).entries,[]);
 assert.throws(()=>suggestionBox(sql,alice,{...a,text:'Changed'}),{status:409});
 for(const body of [{id:'bad',text:'x'},{id:randomUUID(),text:' '},{id:randomUUID(),text:'x'.repeat(2001)}])assert.throws(()=>suggestionBox(sql,alice,body),{status:400});
 assert.equal(suggestionBox(sql,alice).entries.length,3);
});
test('any campaign member can delete any suggestion and retries cannot resurrect it',()=>{
 const sql=db(),a={id:randomUUID(),text:'First idea'},b={id:randomUUID(),text:'Second idea'};
 suggestionBox(sql,alice,a);suggestionBox(sql,bob,b);
 const remove={action:'delete',member:alice.id,id:a.id};
 assert.deepEqual(suggestionBox(sql,bob,remove).entries.map(e=>e.id),[b.id]);
 assert.deepEqual(suggestionBox(sql,alice).entries.map(e=>e.id),[b.id]);
 suggestionBox(sql,bob,remove);suggestionBox(sql,alice,a);
 assert.deepEqual(suggestionBox(sql,alice).entries.map(e=>e.id),[b.id]);
 assert.equal(sql.exec('SELECT text FROM campaign_suggestions WHERE member=? AND id=?',alice.id,a.id)[0].text,'');
 assert.deepEqual(suggestionBox(sql,alice,{action:'delete',member:bob.id,id:b.id}).entries,[]);
 assert.throws(()=>suggestionBox(sql,bob,{action:'delete',id:a.id,member:'bad'}),{status:400});
});
