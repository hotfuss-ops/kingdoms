import {campaignMap} from '../../multiplayer/engine-v36.mjs';
import fs from 'node:fs';
for(let v=16;v<=19;v++)fs.writeFileSync('/tmp/m'+v,JSON.stringify(campaignMap(v)));
