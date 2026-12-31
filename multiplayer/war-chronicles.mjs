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
]);
// Only the original five-player campaign, observed on day 8 at 2026-12-29 12:19 UTC.
export function warChroniclesFor(lobby){
 const started=Number(lobby?.startedAt);
 return lobby?.status==='running'&&lobby.campaignName==='FEMBOY 5P INVITATIONAL'&&[9,13,17].includes(lobby.mapVersion)&&lobby.players?.length===5&&started>Date.parse('2026-12-21T12:19:00Z')&&started<=Date.parse('2026-12-22T12:20:00Z')?entries:[];
}
