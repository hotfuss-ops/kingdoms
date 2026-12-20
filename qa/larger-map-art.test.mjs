import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as E from '../multiplayer/engine-v36.mjs';
function dimensions(b){
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
 for(let i=12;i+8<=b.length;){const k=b.toString('ascii',i,i+4),size=b.readUInt32LE(i+4),o=i+8;if(k==='VP8X')return [1+b.readUIntLE(o+4,3),1+b.readUIntLE(o+7,3)];if(k==='VP8 ')return [b.readUInt16LE(o+6)&0x3fff,b.readUInt16LE(o+8)&0x3fff];if(k==='VP8L'){const n=b.readUInt32LE(o+1);return [1+(n&0x3fff),1+((n>>>14)&0x3fff)];}i=o+size+(size%2);}
 throw Error('Missing WebP dimensions');
}
const maps=JSON.parse(readFileSync('map-realm.js','utf8').match(/const packed=(.*);\nconst id=/s)[1]);
for(const [n,v,count,hash] of [
 [6,10,1688,'3c84d055b4ab2cd899bc80915216ffd1e73f0f119e6a119d2dd0466bd3b926b4'],
 [8,11,2160,'500817d96a572914f719cc0f4f37c47e5b28189cc303f6da6ed91f4b3d06eae0']
]){
 test(n+'-player ink atlas retains the identical grid/locations and native visual scale',()=>{
  const plan=JSON.parse(readFileSync('docs/atlas-plans/realm-'+n+'-v4.json','utf8')),m=E.campaignMap(v);
  assert.deepEqual(maps[String(v)].rows,plan.rows);
  assert.equal(createHash('sha256').update(JSON.stringify([plan.rows,plan.water])).digest('hex'),hash);
  assert.equal(m.hexes.length,count);assert.equal(m.art,'assets/map-realm-'+n+'-ink.webp');
  assert.ok(existsSync('assets/map-realm-'+n+'.webp'),'original art retained');
  const [width,height]=dimensions(readFileSync(m.art));
  assert.equal(width,4416);assert.equal(height,3312);
  assert.ok(width*plan.rad*2/2400>=70);assert.ok(height*plan.rad*2/1800>=70);
 });
}
