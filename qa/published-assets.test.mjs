import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
test('every frontend script and stylesheet is explicitly published by the Worker',()=>{
 const html=readFileSync('index.html','utf8'),allow=new Set(readFileSync('.assetsignore','utf8').split(/\r?\n/));
 for(const m of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))(?:\?[^"]*)?"/g)){
  assert.ok(existsSync(m[1]),m[1]);assert.ok(allow.has('!/'+m[1]),'Missing Worker allowlist entry: '+m[1]);
 }
 assert.ok(allow.has('!/assets/*.jpg'));assert.ok(existsSync('assets/map-six.jpg'));
});
