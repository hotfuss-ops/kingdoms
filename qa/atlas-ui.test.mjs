import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('illustrated panel styles and WebP sheets are published together',()=>{
 const read=p=>readFileSync(p,'utf8');
 const rules=read('.assetsignore').split(/\r?\n/);
 assert.ok(rules.includes('!/atlas.css'));
 assert.ok(rules.includes('!/assets/*.webp'));
 assert.match(read('index.html'),/href="atlas\.css\?/);
 const art=new Set(Array.from(read('atlas.css').matchAll(/url\((assets\/[^)]+)\)/g),m=>m[1]));
 assert.ok(art.size>=4);
 for(const path of art)assert.equal(readFileSync(path).toString('ascii',8,12),'WEBP',path);
});
