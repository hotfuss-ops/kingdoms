// Owner-approved historical entries from resolved battles and public conquest logs. Dates UTC.
const entries=Object.freeze([
  {
    "date": "2026-12-25",
    "title": "The Age of Conquest",
    "paragraphs": [
      "The five kingdoms began to lay claim to the ancient seats of power. Solgard secured Briar Glen, whilst Alderhold conquered Blackwater Settlement and the Circles of Thornwood and Ironvale.",
      "In Silver Hills, Mirefen wrested the Circle of Power from the Gilded League, deepening the strife between the two crowns.",
      "As night fell, 326 warriors of Solgard descended upon the Red Tusk Marches. Against 181 defenders they prevailed, though 147 of their company would never return."
    ]
  },
  {
    "date": "2026-12-26",
    "title": "The Breaking of the Frontiers",
    "paragraphs": [
      "Frostmere claimed the Circles of Greyfen and Raven Coast, whilst Alderhold extended its dominion into Stonemarket.",
      "The war between Mirefen and the Gilded League grew bitter. Northpass and Silver Hills became lands of contention, their settlements passing beneath rival banners.",
      "Meanwhile, Solgard expanded its holdings into Blackwater and secured the village of Briar Glen, avenging the defeat suffered there upon the previous day."
    ]
  },
  {
    "date": "2026-12-27",
    "title": "The Realm Divided",
    "paragraphs": [
      "Mirefen claimed the coveted Circle of Northpass, but the Gilded League struck back, seizing the settlements of Silver Hills and briefly reclaiming Westwatch.",
      "Elsewhere, blood was shed between Frostmere and Alderhold over the lands of Greenreach and Stonemarket.",
      "Solgard continued its conquests, sending 310 warriors against the village of the Red Tusk Marches. Victory followed, and its dominion extended into Ashen Downs and Karag-Dur."
    ]
  },
  {
    "date": "2026-12-28",
    "title": "The Battle for the Ancient Circles",
    "paragraphs": [
      "The Circle of Greenreach changed hands three times as Frostmere and Alderhold fought for supremacy. Their struggle spread to Raven Coast, where settlements fell and were reclaimed within a single day.",
      "The Gilded League dealt a grievous blow to Mirefen, taking the Circle of Northpass and extending its dominion across the surrounding lands.",
      "Even the ancient creatures of the realm stirred, reclaiming the Circle of Ashen Downs from Frostmere."
    ]
  },
  {
    "date": "2026-12-29",
    "title": "The Blackwater Massacre",
    "paragraphs": [
      "Before dawn, 512 warriors of Solgard confronted the 343 guardians of Blackwater. They prevailed, but only 164 remained standing.",
      "Their victory endured scarcely two hours before a host of 400 men from Frostmere descended upon the Circle, destroying the remnants of Solgard's army.",
      "Three further companies marched to reclaim the sacred ground. All were lost. By the battle's end, 727 warriors of Solgard had fallen, and only 66 of Frostmere's original host remained.",
      "Elsewhere, Frostmere reclaimed the Circle of Raven Coast from Alderhold, whilst the Gilded League seized Westwatch from Mirefen.",
      "And so the eighth day of the campaign dawned upon a realm consumed by war."
    ]
  },
  {
    "date": "2026-12-30",
    "title": "The War of the Shifting Banners",
    "paragraphs": [
      "Upon the ninth day of war, Thornwood knew no peace. Six times its Circle of Power passed between the banners of Solgard and Alderhold. By evening the men of Solgard had won back the sacred ground, though Alderhold held the logging camp against repeated assaults.",
      "At Blackwater, the field of the previous day's slaughter, Solgard met an equal host of 250 warriors of Alderhold. The Circle was won, yet of the victorious company only sixteen remained. Later that day Solgard repelled another assault and wrested Blackwater's logging camp from Frostmere.",
      "Farther afield, Frostmere reclaimed the Circle of Greenreach from Alderhold. The Gilded League and Frostmere contended four times for Greyfen's Circle, which returned to Frostmere as night drew on. The League also took the Circle of Silver Hills and a camp at Westwatch from Mirefen.",
      "Mirefen and Solgard fought over the mines of Mirefen and the settlements of the borderlands. Solgard recovered the disputed mine, seized a watchtower at Briar Glen, and reclaimed Ashen Downs Settlement from Frostmere. Thus the crowns waged war on every side, and the ancient Circles remained the prizes for which the realm bled."
    ]
  }
,
  {
    "date": "2026-12-31",
    "title": "The Last Day of the Year",
    "paragraphs": [
      "Thrice did the lordship of Thornwood's Circle change upon the last day of the year. Solgard recovered the sacred stones at dawn, only for Alderhold to wrest them away once more. Even the logging camp passed beneath both banners, until Alderhold held it again.",
      "The Gilded League took the Circle of Ashen Downs and seized its village and settlement. Yet before the day was ended, Solgard had won back the Circle of Power. Thus the war spread from Thornwood to the eastern marches.",
      "Four times the Circle of Greyfen passed between Frostmere and the League, returning at last to Frostmere. Alderhold captured the Circle of Greenreach, whilst Mirefen lost Silver Hills to the League, but reclaimed the pasture of Karag-Dur and a logging camp in Westwatch. No crown found peace as the old year drew to its close."
    ]
  },
  {
    "date": "2027-01-01",
    "title": "The Crowns at the Turning of the Year",
    "paragraphs": [
      "At Ashen Downs the golden banners of Solgard withstood two battles for the ancient Circle, with 461 and 274 warriors surviving the respective victories. Solgard also reclaimed the settlement, whilst the Gilded League wrested away a logging camp. At Raven Coast, a victorious company of Solgard numbered but fourteen after taking a camp from the League.",
      "The fortunes of Mirefen rose anew. The League seized the Circle of Westwatch before dawn, but Mirefen won it back and later took the settlement. Mirefen recovered its own Vale and seized the pasture of Silver Hills.",
      "In the north, Alderhold and Frostmere contended for the Circle of Raven Coast, which Frostmere reclaimed in the evening. Greenreach's watchtower and logging camp changed hands, and the Gilded League took Greyfen's Circle. As the day drew to an end, Alderhold carried its war into White March, wresting the logging camp from Solgard."
    ]
  }
]);

// UTC dates retain the original chronicle convention. Archive only public captures
// and completed Solgard battles (the same disclosure scope as the curated history).
const DAY=86400000, first=Date.parse('2027-01-02T00:00:00Z');
const day=t=>Math.floor(t/DAY)*DAY;
const stamp=t=>new Date(t).toISOString().slice(0,10);
export function originalChronicleCampaign(lobby){
 const started=Number(lobby?.startedAt);
 return lobby?.status==='running'&&lobby.campaignName==='FEMBOY 5P INVITATIONAL'&&[9,13,17].includes(lobby.mapVersion)&&lobby.players?.length===5&&started>Date.parse('2026-12-21T12:19:00Z')&&started<=Date.parse('2026-12-22T12:20:00Z');
}
function record(w,key,event){
 if(!w.chronicleArchive||!Number.isSafeInteger(event.t)||event.t<first)return;
 const date=stamp(event.t),bucket=w.chronicleArchive.days[date]??=(Object.create(null));
 if(!Object.hasOwn(bucket,key))bucket[key]=event;
}
export function archiveCapture(w,r){
 if(!w.chronicleArchive||r.category!=='world')return;
 const match=/^World event · (.+?) captured (.+?) from (.+?) · (\d+) hex(?:es)? claimed\.$/.exec(r.msg);
 if(match)record(w,'c:'+r.id,{kind:'capture',t:r.t,actor:match[1],site:match[2],previous:match[3],land:Number(match[4])});
}
export function archiveBattle(w,k,r){
 const b=r.battle;
 if(!w.chronicleArchive||k!=='sol'||!b||b.encounter||!['attacker','defender'].includes(b.victorSide)||![b.a,b.d,b.al,b.dl,b.as,b.ds].every(n=>Number.isSafeInteger(n)&&n>=0))return;
 const site=/^(?:Victory|Defeat) · (.+)$/.exec(r.msg)?.[1];
 if(!site||typeof b.attacker!=='string'||typeof b.defender!=='string')return;
 // Never retain routes, resource deltas, live orders, or private reports between other realms.
 record(w,'b:'+r.id,{kind:'battle',t:r.t,site,attacker:b.attacker,defender:b.defender,a:b.a,d:b.d,loss:b.al+b.dl,victor:b.victorSide==='attacker'?b.attacker:b.defender,survivors:b.victorSide==='attacker'?b.as:b.ds});
}
export function initializeChronicleArchive(w,lobby){
 if(!originalChronicleCampaign(lobby)||w.chronicleArchive||w.version!==2)return false;
 w.chronicleArchive={version:1,coverageStart:w.processedThrough,days:{}};
 for(const r of w.worldEvents||[])archiveCapture(w,r);
 for(const r of w.realms?.sol?.reports||[])archiveBattle(w,'sol',r);
 return true;
}
function narrative(date,events,partial=false){
 const captures=events.filter(e=>e.kind==='capture').sort((a,b)=>a.t-b.t);
 const battles=events.filter(e=>e.kind==='battle'&&e.loss>0).sort((a,b)=>b.loss-a.loss||a.t-b.t);
 const groups=new Map();
 for(const e of captures){const g=groups.get(e.site)||[];g.push(e);groups.set(e.site,g);}
 const fronts=[...groups].sort(([a,x],[b,y])=>Number(b.includes('Circle of Power'))-Number(a.includes('Circle of Power'))||y.length-x.length||Math.max(...y.map(e=>e.land))-Math.max(...x.map(e=>e.land))||a.localeCompare(b)).slice(0,5);
 const paragraphs=[];
 const lines=fronts.map(([site,rows],i)=>{
  const last=rows.at(-1),first=rows[0];
  if(rows.length>1)return 'The lordship of '+site+' changed '+rows.length+' times; '+last.actor+' wrested it from '+last.previous+' in the final conquest recorded that day.';
  return [first.actor+' seized '+site+' from '+first.previous+'.','At '+site+', the banners of '+first.actor+' supplanted those of '+first.previous+'.',first.previous+' yielded '+site+' to '+first.actor+'.'][i%3];
 });
 if(lines.length)paragraphs.push(lines.slice(0,3).join(' '));
 if(lines.length>3)paragraphs.push(lines.slice(3).join(' '));
 if(battles.length){
  const b=battles[0];
  paragraphs.push('Of the battles recorded by Solgard, the greatest toll was paid at '+b.site+', where '+b.a+' warriors of '+b.attacker+' met '+b.d+' defenders of '+b.defender+'. '+b.victor+' prevailed with '+b.survivors+' survivors, and '+b.loss+' fell between the two hosts.');
 }
 if(captures.length>fronts.length&&groups.size>fronts.length)paragraphs.push('Beyond these fields, other holdings changed hands; '+captures.length+' conquests were recorded across the realm.');
 if(!paragraphs.length)paragraphs.push('No conquest or battle of Solgard was recorded in the annals that day.');
 if(partial)paragraphs.push('These are the surviving records from before the daily archive was established; earlier events may be missing.');
 const top=fronts[0]?.[0],title=top?'The Contention for '+top:battles.length?'The Battle at '+battles[0].site:'A Day of Quiet Annals';
 return {date,title,paragraphs};
}
export function warChroniclesFor(lobby,w=null,now=w?.processedThrough){
 if(!originalChronicleCampaign(lobby))return [];
 const archive=w?.chronicleArchive;
 if(!archive||!Number.isSafeInteger(now))return entries;
 // Do not publish history before the simulation has processed the entire UTC day.
 // After victory, the last partial campaign day closes at the following midnight.
 const cutoff=day(w.victory?Math.min(now,day(w.victory.at)+DAY):Math.min(now,w.processedThrough));
 const out=[...entries];
 for(let t=first;t<cutoff;t+=DAY){
  const date=stamp(t),events=Object.values(archive.days[date]||{});
  if(events.length||t>=archive.coverageStart)out.push(narrative(date,events,t<archive.coverageStart));
 }
 return out;
}
