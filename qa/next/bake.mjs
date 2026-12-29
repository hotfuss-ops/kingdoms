import fs from 'node:fs';
const path='next-maps.js',source=fs.readFileSync(path,'utf8');
const plans=JSON.parse(fs.readFileSync('/tmp/plans','utf8'));
if(Object.keys(plans).length!==4)throw Error('Generate all four maps before freezing them.');
fs.writeFileSync(path,source.replace(/^\{"20".*$/m,JSON.stringify(plans)+' ;'));
