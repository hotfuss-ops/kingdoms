import * as E from '../../multiplayer/engine-v36.mjs';
let out=[];
for(let v=28;v<=31;v++){
 const m=E.campaignMap(v);
 out.push({v,P:m.clockwise,r:m.geometry.hexRadius,hexes:m.hexes,sites:m.sites.filter(s=>s.type!=='land'),art:m.art});
}
console.log(JSON.stringify(out));
