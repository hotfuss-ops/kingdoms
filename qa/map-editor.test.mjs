import test from 'node:test';
import assert from 'node:assert/strict';
for(const file of ['map-v36','map-six','map-expanded','map-atlas','map-realm','map-symmetric','circle-rules','map-editor-core'])await import('../'+file+'.js');
const C=globalThis.KingdomsMapEditorCore;
const terrainSignature=m=>JSON.stringify(Object.entries(m.tiles).map(([k,t])=>[k,t.terrain,t.region]));
const siteSignature=m=>C.land(m).filter(t=>t.site).map(t=>[t.region,t.site.type,t.site.name].join('|')).sort();
test('new terrain costs, blockers and exact weighted routes',()=>{
 const m=C.create({players:3,neutrals:9,width:20,height:20});
 for(const [q,type] of ['plains','forest','hills','river','plains'].entries())C.paint(m,q,0,type);
 let route=C.route(m,'0,0','4,0');assert.equal(route.hours,12);assert.equal(route.steps,4);assert.equal(route.shortestHexes,4);
 C.paint(m,2,0,'mountain');assert.equal(C.route(m,'0,0','4,0'),null);
 m.profile='legacy';assert.equal(C.route(m,'0,0','4,0').hours,10.5);
 C.paint(m,2,0,'water');assert.equal(C.route(m,'0,0','4,0'),null);
});
test('terrain brush preserves assignments and protects occupied water tiles',()=>{
 const m=C.create({players:3,neutrals:9,width:20,height:20});
 C.paint(m,0,0,'plains','sol');m.tiles['0,0'].site={type:'capital',name:'Test'};
 C.paint(m,0,0,'forest','alder');assert.equal(m.tiles['0,0'].region,'sol');assert.equal(m.tiles['0,0'].site.name,'Test');assert.equal(C.paint(m,0,0,'water'),false);
});
test('official current templates import correct counts and fresh immutable copies',()=>{
 for(const [v,count,players,n] of [[16,912,3,9],[17,1520,5,15],[18,1688,6,16],[19,2160,8,20]]){
  const atlas=globalThis.KingdomsRealmAtlas[v],before=JSON.stringify(atlas),m=C.fromAtlas(atlas,v);
  assert.equal(C.land(m).length,count);assert.equal(C.regions(m).filter(x=>x.kind==='player').length,players);assert.equal(C.regions(m).filter(x=>x.kind==='neutral').length,n);
  assert.equal(C.land(m).filter(t=>t.site?.type==='capital').length,players);assert.equal(C.land(m).filter(t=>t.site?.type==='circle').length,n);assert.equal(m.profile,'new');assert.ok(m.center);
  assert.equal(JSON.stringify(atlas),before);assert.equal(C.validate(m).budget,count);
 }
});
test('balance preserves classic geography and names/types; impossible new-rule placement is explicitly warned',()=>{
 const m=C.fromAtlas(globalThis.KingdomsRealmAtlas[17],17),before=terrainSignature(m),sites=siteSignature(m),center=m.center,radial=()=>C.validate(m).radial.map(x=>x.hours);
 const spread=a=>Math.max(...a)-Math.min(...a),initial=spread(radial()),result=C.balance(m);
 assert.equal(terrainSignature(m),before);assert.deepEqual(siteSignature(m),sites);assert.equal(m.center,center);assert.ok(result.moved.length>0);assert.ok(spread(radial())<=initial);assert.ok(result.warnings.some(w=>w.includes("no compatible Circle placement")));
 const d=C.validate(m);assert.equal(d.pairs.length,10);assert.equal(d.neighbors.length,5);assert.equal(d.centerRoutes.length,5);assert.equal(d.neighborRoutes.length,5);assert.ok(d.pairs.every(p=>Number.isFinite(p.hours)&&Number.isFinite(p.frontierGap)));
});
test('auto divide and standard placement preserve land, create connected regions and correct site count',()=>{
 const m=C.create({players:3,neutrals:9,width:40,height:35});for(let q=1;q<39;q++)for(let row=1;row<34;row++)if(((q-20)/18)**2+((row-17)/16)**2<1)C.paint(m,q,row-Math.floor(q/2),'plains');
 const terrain=JSON.stringify(Object.entries(m.tiles).map(([k,t])=>[k,t.terrain]));const result=C.autoRegions(m);assert.equal(result.unassigned,0);assert.equal(JSON.stringify(Object.entries(m.tiles).map(([k,t])=>[k,t.terrain])),terrain);
 const d=C.validate(m);assert.ok(!d.issues.some(x=>x.includes('disconnected region')));assert.ok(Object.values(d.counts).every(x=>x>0));
 const geo=terrainSignature(m);C.balance(m,{generate:true});assert.equal(terrainSignature(m),geo);assert.ok(C.land(m).some(t=>t.site?.type==='capital'));assert.ok(C.land(m).some(t=>t.site?.type==='circle'));
});
test('draft round trip and invalid data checks',()=>{
 const m=C.create({players:7,neutrals:18,width:25,height:25});C.paint(m,0,0,'forest');m.override='Use extra woods';m.name='Test <&> map';let d=C.normalized(JSON.parse(JSON.stringify(m)));assert.equal(d.name,m.name);assert.equal(d.override,m.override);assert.equal(d.tiles['0,0'].terrain,'forest');assert.equal(C.regions(d).length,25);
 m.tiles['0,0'].terrain='invalid';assert.throws(()=>C.normalized(m),/Invalid hex/);
});
