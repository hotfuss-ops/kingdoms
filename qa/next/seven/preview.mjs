// Run from the repository root with node qa/next/seven/preview.mjs <empty-directory>.
// Build an isolated development copy. Never register the draft in the running app.
import {readFileSync as read, writeFileSync as write, cpSync, mkdirSync, existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url));
const root=process.cwd(), dest=resolve(process.argv[2]||'seven-review');
if(existsSync(dest))throw Error('Use a new preview directory');
mkdirSync(dest,{recursive:true});
import {readdirSync} from 'node:fs';
for(const e of readdirSync(root))if(/\.(css|js|html)$/.test(e)||['multiplayer','assets'].includes(e))cpSync(e,join(dest,e),{recursive:true});
mkdirSync(join(dest,'qa/next'),{recursive:true});
for(const f of ['grid.mjs','package10.test.mjs','package11.test.mjs'])cpSync('qa/next/'+f,join(dest,'qa/next',f));
for(const file of ['seven.webp','city.webp'])if(existsSync(join(here,file)))cpSync(join(here,file),join(dest,'assets',file));
function edit(f,a,b){const file=join(dest,f),s=read(file,'utf8');if(!s.includes(a))throw Error('Source changed: '+f+' '+a);write(file,s.replace(a,()=>b))}
const grid=JSON.parse(read('docs/map-drafts/seven-player-2026-12-30.json','utf8'));
if(grid.geometryChecksum!=='94585e815e8b0a8f7a032ee3a2c9881bf16cfea05adab00249c9b4df88b87a37')throw Error('Unexpected base');
const moves={'h-1_-11':'h0_-11','h0_9':'h0_8','h6_12':'h6_11'};
for(const site of grid.namedSites)if(moves[site.hex]){
 const to=moves[site.hex];if(grid.namedSites.some(s=>s.hex===to))throw Error(to);
 site.id=site.hex=to;
}
for(const ids of Object.values(grid.plans))for(let i=0;i<ids.length;i++)ids[i]=moves[ids[i]]||ids[i];
const {rows,regionKeys,terrainKeys,biomeKeys,namedSites,regions,plans,clockwise,colors}=grid;
const data={rows,regionKeys,terrainKeys,biomeKeys,namedSites,regions,plans,clockwise,colors};
write(join(dest,'next-maps.js'),'\n;('+register.toString()+')('+JSON.stringify(data)+');\n',{flag:'a'});
function register({rows,regionKeys,terrainKeys,biomeKeys,namedSites,regions,plans,clockwise,colors}){
 const atlas=globalThis.KingdomsRealmAtlas, base=atlas[31];
 const playerKeys=base.playerKeys.filter(k=>clockwise.includes(k));
 const radius=35*1800/3072, id=(q,r)=>'h'+q+'_'+r;
 const named=new Map(namedSites.map(s=>[s.hex,s])),ids=new Set(rows.map(([q,r])=>id(q,r)));
 const hexes=rows.map(([q,r,t,k,b])=>{
  const hex=id(q,r);
  return {id:hex,site:named.get(hex)?.id||hex,q,r,x:(416+1605.75)*1800/3072+1.5*radius*q,y:1505.6891108675445*1800/3072+Math.sqrt(3)*radius*(r+q/2),region:regionKeys[k],terrain:hex==='h-21_16'?'grassland':terrainKeys[t],biome:biomeKeys[b],nextGrid:true,nextMapVersion:32,road:false,travelModifiers:[],neighbors:[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]].map(([a,b])=>id(q+a,r+b)).filter(n=>ids.has(n))};
 });
 const sites=hexes.map(h=>({type:'land',name:'Open land',pop:0,def:0,...named.get(h.id),id:h.site,r:h.region,hex:h.id,x:h.x,y:h.y}));
 for(const [k,r] of Object.entries(regions)){
  const group=hexes.filter(h=>h.region===k);r.hub=['x','y'].map(t=>group.reduce((a,h)=>a+h[t],0)/group.length);
  r.theme=playerKeys.includes(k)?group[0].biome:'Neutral region';colors[k]??='#9a9a96';
 }
 atlas[32]={...base,baseVersion:32,regions,playerKeys,colors,hexes,sites,plans,clockwise,geometry:{width:2400,height:1800,hexRadius:radius},art:'assets/seven.webp',ancientCityArt:'assets/city.webp'};
}
edit('multiplayer/engine-v36.mjs','30,31].map','30,31,32].map');
edit('multiplayer/lobby.mjs',"31:Object.freeze(","32:Object.freeze(['sol','alder','frost','azure','gild','mire','iron']),31:Object.freeze(");
edit('game.js','30:6,31:8','30:6,31:8,32:7');
edit('game.js','v<=31?','v<=32?');
const game=read(join(dest,'game.js'),'utf8'),start=game.indexOf('if(s.ancient&&mapForVersion',game.indexOf('function siteYield('));
if(start<0||start>game.indexOf("if(s.ancient)return '2 victory"))throw Error('Ancient yield markup changed');
edit('game.js',game.slice(start,game.indexOf('\n',start)),'');
edit('index.html','<button class="menu-button" onclick="startTest(31)">','<button class="menu-button" onclick="startTest(32)">7-player review <span>18 neutral regions · 1,924 hexes</span></button><button class="menu-button" onclick="startTest(31)">');
edit('qa/next/grid.mjs','[16,17,18,19,28,29,30,31]','[32]');
edit('qa/next/grid.mjs','assert(stageCircle<=','assert(staged.every(d=>d[m.centerHex]===52.5));assert(stageCircle<=');
edit('qa/next/grid.mjs','assert.equal(delta(circle),0);','assert.equal(D[i][caps[j]],45);assert.equal(D[i][m.centerHex],52.5);assert.equal(delta(circle),0);');
edit('circle-rules.js','Number(v)<=31','Number(v)<=32');
// Updated seven-seat editor profile. Swamp and open ground cost the same.
// A dry buildable clearing under the existing capital leaves its biome intact.
edit('map-editor-core.js','raw.sourceVersion,16,31','raw.sourceVersion,16,32');
edit('map-editor-core.js','g.length>8))add(TERRAIN','g.length>(m.sourceVersion===32?15:8)))add(TERRAIN');
edit('map-editor-core.js',"hi=k==='darklands'?40:100","hi=k==='darklands'?40:m.sourceVersion===32?200:100");
edit('circle-rules.js',"if(h.terrain==='forest')return ['forest','mine'];","if(h.nextMapVersion===32&&['swamp','darklands'].includes(h.terrain))return ['mine'];if(h.terrain==='forest')return ['forest','mine'];");
edit('multiplayer-client.js',"31:'8-player'","31:'8-player',32:'7-player'");
edit('multiplayer-client.js','if(Number(version)>=28)',"if(Number(version)===32){preview.src='assets/seven.webp';return;}if(Number(version)>=28)");
edit('multiplayer-client.js','[28,29,30,31]','[28,29,30,32,31]');
edit('multiplayer/worker.mjs','26,27,28,29,30,31]','26,27,28,29,30,31,32]');
edit('multiplayer/worker.mjs','[28,29,30,31]','[28,29,30,32,31]');
cpSync(join(here,'seven.test.mjs'),join(dest,'qa/next/seven.test.mjs'));
