import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as E from '../multiplayer/engine-v36.mjs';
test('five-player repaint preserves the exact locked terrain/site plan and other map art',()=>{
 const source=readFileSync('map-realm.js','utf8');
 const maps=JSON.parse(source.match(/const packed=(.*);\nconst id=/s)[1]);
 const plan=JSON.parse(readFileSync('docs/atlas-plans/realm-5-v4.json','utf8'));
 assert.deepEqual(maps['9'].rows,plan.rows);
 assert.equal(createHash('sha256').update(JSON.stringify([plan.rows,plan.water])).digest('hex'),'97d32b12bfd671921e419413781fbce02673129a164a1648717f97e880531e8c');
 assert.equal(E.campaignMap(9).art,'assets/map-realm-5-ink.webp');
 assert.equal(E.campaignMap(10).art,'assets/map-realm-6-ink.webp');
 assert.equal(E.campaignMap(11).art,'assets/map-realm-8-ink.webp');
 assert.equal(E.campaignMap(9).hexes.length,1520);
 const b=readFileSync(E.campaignMap(9).art);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
 // Decode the WebP VP8 / VP8X structure without a browser dependency.
 let width,height;
 for(let i=12;i+8<=b.length;){const k=b.toString('ascii',i,i+4),size=b.readUInt32LE(i+4),o=i+8;if(k==='VP8X'){width=1+b.readUIntLE(o+4,3);height=1+b.readUIntLE(o+7,3);break;}if(k==='VP8 '){width=b.readUInt16LE(o+6)&0x3fff;height=b.readUInt16LE(o+8)&0x3fff;break;}if(k==='VP8L'){const n=b.readUInt32LE(o+1);width=1+(n&0x3fff);height=1+((n>>>14)&0x3fff);break;}i=o+size+(size%2);}
 assert.equal(width,3840);assert.equal(height,2880);assert.ok(width*plan.rad*2/2400>=70);
});
