# Kingdoms developer handover
Updated 2026-12-12. Source baseline: [82d2bd40](https://github.com/hotfuss-ops/kingdoms/commit/82d2bd40d132652ae1c6acf24bb47918c2228613). Read [daily history](daily/2026-12-12.md) for change rationale. This is a source-based onboarding guide, not proof of deployed behavior.

## Architecture and file map
- index.html: browser entry, menu, persistent game shell, toolbar, drawer and Chronicle. styles.css: base styles plus versioned overrides; last matching scoped rules win. game.js: browser rendering, local Test Mode simulation, rules editor, map interactions and multiplayer projection adapter. No root package.json found.
- map-v36.js: shared map, defaults and graph functions exposed as globalThis.KingdomsV36. multiplayer/world-v36.mjs imports it; world-v30.mjs is legacy data. New worlds use version 2; worker selects engine-v36.mjs for version 2 and engine.mjs otherwise. UI release V37.3 is not a world schema version.
- multiplayer/worker.mjs: Cloudflare Worker and Campaign Durable Object, lobby registry, authenticated commands, authoritative storage and event alarms. multiplayer/lobby.mjs: lobby validation. multiplayer/sync.mjs: ProjectionCache, diffProjection and mergeProjection, sparse list updates for orders/reports/worldEvents. multiplayer-client.js: menu/lobby, authenticated client commands, polling, delta merging and reconnect. savegames.js: local TestSaves. Do not mix local test saves with authoritative multiplayer worlds.
- Three playable realms sol/alder/frost. V36 graph has 912 hexes, 912 sites, 12 regions. Ownership is live state, not baked into artwork. Each player starts with 13 named sites including 3 border watchtowers. Named locations can hold troops; open land cannot be a player attack/transfer endpoint.

## Simulation and economy (modern multiplayer)
H=3,600,000 ms; economy ticks hourly. advance(w,now,limit=500) processes due ticks, order arrivals, raid slots and detection events. Server owns time and random state (xorshift32); do not trust browser calculations for commands. Resources gold/food floor at zero, timber and innovations accumulate. Population growth pauses when current food plus production cannot cover consumption; recruitment still occurs. Fractional recruitment uses carry.
- Settlement tiers by population <=399, <=699, <=999, <=1499, above; fortification 1–5 respectively. Total size = sum of owned town tiers.
- Gold/h = population × .01 + 10 × economy level + 20 if treasurer + 5 per mine + 5 per harbor + trade post output + ambassador trade. Net subtracts upkeep. Trade per occupied ambassador = floor(3 × sqrt(own total size × partner total size)); distinct foreign partners.
- Food/h = 50 + 25 × provisioning level + 50 if provisioner + 45 per farm + granary output. Consumption = ceil(population × .1) + troops × 0. **Current soldier food default is zero**, not one. Timber/h = 20 per forest. Innovations/h = academy output + 8 if loremaster.
- Population bonus budget = floor(5 × prosperity level + 5 if steward). Each town gets floor(budget × tier / total size), bounded by remaining budget; unallocated remainder is not redistributed by modern server. Base growth capital 10/h, other towns 5/h.
- Buildings: barracks 5 recruits/h, academy 8 innovation/h, granary 100 food/h, spies guild .5 detection hours, trade post 5 gold/h at level 1. Upkeep per level respectively 4,5,3,4,3 gold/h. Total output at level L = sum for i=1..L of base/(1+.17×(i−1)^2), rounded per increment except spies. All upgrades cost 100 gold + 200 timber; time max(1,round(300+51×(target level−1)^2)) minutes; max level 5; one active construction per town. Ownership checked on completion.
- Research costs 40 × (current level+1) innovation points. Warfare +.1 strength multiplier per level, economy +10 gold/h, prosperity +5 growth budget, provisioning +25 food/h, intelligence +.25 detection hours, logistics +1 hex. Warmaster adds .2 strength; spymaster multiplies detection by 1.2. Council roles marshal, treasurer, steward, provisioner, loremaster, spymaster, amb1–3; two assignable followers aldric/elara, each occupies at most one seat.
- Start gold 2480, food 1860, timber 740, innovations 0, population 2500 per playable realm; granary 1 each town, capital barracks/academy 1. See createWorld for seeded allocation and garrisons. Do not treat demo expedition setting as total starting army.

## Movement, territory, combat and intelligence
- V36 logistics = 10 + logistics research level. Shared paths() breadth-first traversal with sorted neighbors, shortest number of hexes, no water traversal. Expedition endpoints must be distinct named locations, source owned; attack target hostile, transfer friendly. Route can cross hostile territory in modern expedition routing; do not impose legacy frontier restriction. Travel per entered hex = max(.25,2+road modifier+terrain modifier+sum custom hours); default modifiers zero. Duration sum of legs. Troops deducted at dispatch; arrivals resolve at order end.
- capturePlan: capture target and adjacent open land plus open-land corridor toward owned capital, or nearest reachable owned town (ties by ID). Traversal allows open land, own sites and target, not other hostile named sites. If no corridor exists, target/adjacent land still captured. Newly claimed open land troops reset to zero; survivors garrison target. Losing defenders retreat to nearby friendly named site (prefer town), then nearest friendly named site or player reserve. Revalidate affected orders after capture.
- Effective attacker A = troops × (1+.1 warfare level+.2 if marshal); neutral multiplier 1. D = defender troops × multiplier +10 + town fortification. Win probability A^1.25/(A^1.25+D^1.25). Random draw decides result. Casualty low = clamp(base+pressureCoefficient×opponentPower/(ownPower+opponentPower),0,.85); high=clamp(low+spread,low,.85). Winner parameters .05,.28,.14; loser .32,.35,.18. Round n×bounds, cap at n−1; sample integer uniformly inclusive. No loss when n or opponent power <=0. Failed attack survivors return. Raid never captures; successful raid against player loots min(available gold,floor(survivors×2)); survivors return.
- Barbarian initial population 200, warriors 60; hourly population carry (10+2×5)×.5=10, recruit carry 5×.5=2.5. Raid slot random hourly position within 24h interval; send floor(available warriors/3); border target selection in launchRaid. Captured barbarian villages no longer run original-owner growth/raid logic.
- Detection hours = max(0,(4+.25×intelligence level+sum spies outputs)×(1+.2 if spymaster)). Server detection events and view() control hostile visibility; projected enemy route starts at detection, not original departure. Keep private garrisons and orders out of other players' projections. Public capture news separate from private reports. Private report history capped at 200.

## Persistence, synchronization and deployment
Test Mode has local saves/import/export and editable rules/formulas; game.js uses arithmetic-only parser, fallback defaults, local storage keys solgard-v15 and solgard-rules-v15. Solo formulas may diverge from frozen server defaults; verify both implementations when changing mechanics. Legacy map uses older topology and frontier routing; no automatic migration of existing worlds. Multiplayer commands BUILD, RESEARCH, COUNCIL, PARTNER, ATTACK, TRANSFER validate ownership/resources and processed time. Worker uses versioned engines, authenticated lobby/campaign access, retry-safe commands and persistent events. Five-digit invitation codes expire after 24h; host may start with 1–3 claimed kingdoms. Never document tokens or actual player sessions.
Deployment target: Cloudflare Worker kingdoms, https://kingdoms.swkraths89.workers.dev. Worker serves approved static assets; Durable Object binding CAMPAIGNS. Exact deployment config path/build command not verified (multiplayer/wrangler.toml not found); inspect repository configuration before deployment. No deployment performed by this handover.

## UI
V37 map-first default; classic toggle persists in kingdoms-layout, Chronicle state in kingdoms-chronicle. Map host remains mounted across drawer changes; mapPaintKey controls repaint. World Map internal tab closes drawer in map-first mode. Desktop drawer 40% width; V37.3 mobile portrait 54% width/55% height, landscape 40%/80%; scrollable content. Chronicle overlays map, collapsed 62px portrait/64px other mobile. CSS scoped to strategy-layout; index.html stylesheet cache key 37.3. Admin is Test Mode only. Keep gameplay state separate from layout state. See [V37 brief](V37-MAP-FIRST-BRIEF.md).

## Testing and next steps
Run from repository root: node multiplayer/warfare-v36.test.mjs (confirmed test file from commit); node --check game.js; node --check multiplayer/engine-v36.mjs. Discover other *.test.mjs files before running full suite. No tests executed in this handover. Earlier V37 brief records mock smoke and syntax checks, not live browser tests. Verify mobile readability/tap targets, drawer scroll and popup overlap, map zoom/pan preservation, classic fallback, multiplayer reconnection, delta/full resync and old saves. Confirm live Cloudflare deployment separately. Review solo/server formula parity before balance changes.

## Exact modern defaults (map-v36.js)
The following is the source rule dictionary, including seed overrides; use actual engine logic for interpretation.
```json
{
  "tier1": 399,
  "tier2": 699,
  "tier3": 999,
  "tier4": 1499,
  "fort1": 1,
  "fort2": 2,
  "fort3": 3,
  "fort4": 4,
  "fort5": 5,
  "taxRate": 0.01,
  "baseFood": 50,
  "capitalGrowth": 10,
  "townGrowth": 5,
  "civilFood": 0.1,
  "soldierFood": 0,
  "mine": 5,
  "harbor": 5,
  "forest": 20,
  "farm": 45,
  "buildGold": 100,
  "buildTimber": 200,
  "buildMinutes": 300,
  "buildQuadratic": 51,
  "maxBuildingLevel": 5,
  "outputRetention": 0.17,
  "barracksUpkeep": 4,
  "barracksOutput": 5,
  "academyUpkeep": 5,
  "academyOutput": 8,
  "granaryUpkeep": 3,
  "granaryOutput": 100,
  "spiesUpkeep": 4,
  "spiesOutput": 0.5,
  "tradepostUpkeep": 3,
  "tradepostOutput": 5,
  "researchCost": 40,
  "warfare": 0.1,
  "economy": 10,
  "prosperity": 5,
  "provisioning": 25,
  "intelligence": 0.25,
  "marshal": 0.2,
  "treasurer": 20,
  "steward": 5,
  "provisioner": 50,
  "loremaster": 8,
  "spymaster": 0.2,
  "tradeFactor": 3,
  "travel": 2,
  "roadMod": 0,
  "forestMod": 0,
  "mountainMod": 0,
  "hillMod": 0,
  "marshMod": 0,
  "snowMod": 0,
  "baseDetection": 4,
  "defenderBase": 10,
  "oddsExponent": 1.25,
  "winLow": 0.05,
  "winPressure": 0.28,
  "winSpread": 0.14,
  "loseLow": 0.32,
  "losePressure": 0.35,
  "loseSpread": 0.18,
  "lossCap": 0.85,
  "barbPop": 200,
  "barbWarriors": 60,
  "barbGrowth": 0.5,
  "barbRecruit": 0.5,
  "raidFraction": 0.3333333333333333,
  "raidGold": 2,
  "raidInterval": 24,
  "startGold": 2480,
  "startFood": 1860,
  "startTimber": 740,
  "startInnovations": 0,
  "startPopulation": 2500,
  "startGranary": 1,
  "startBarracks": 1,
  "startAcademy": 1,
  "startArmy": 180,
  "seedArmy_sol0": 120,
  "seedArmy_sol1": 60,
  "seedArmy_sol2": 60,
  "seedPop_mire0": 700,
  "seedArmy_mire0": 100,
  "seedPop_mire1": 280,
  "seedArmy_mire1": 55,
  "seedPop_azure0": 950,
  "seedArmy_azure0": 190,
  "seedPop_azure1": 320,
  "seedArmy_azure1": 75,
  "seedPop_gild0": 1100,
  "seedArmy_gild0": 160,
  "seedPop_gild1": 380,
  "seedArmy_gild1": 70,
  "seedArmy_alder0": 180,
  "seedArmy_alder1": 60,
  "seedPop_briar0": 540,
  "seedArmy_briar0": 70,
  "seedPop_briar1": 290,
  "seedArmy_briar1": 45,
  "seedPop_red0": 800,
  "seedArmy_red0": 210,
  "seedPop_red1": 350,
  "seedArmy_red1": 100,
  "seedPop_karag0": 900,
  "seedArmy_karag0": 230,
  "seedPop_karag1": 300,
  "seedArmy_karag1": 105,
  "seedArmy_frost0": 180,
  "seedArmy_frost1": 60,
  "seedPop_stone0": 650,
  "seedArmy_stone0": 95,
  "seedPop_stone1": 300,
  "seedArmy_stone1": 50,
  "seedSiteDefense": 35,
  "seedArmy_alder4": 60,
  "seedArmy_h32_-15": 60,
  "logisticsBase": 10,
  "logistics": 1,
  "seedArmy_alder2": 60,
  "seedArmy_frost2": 60
}
```
