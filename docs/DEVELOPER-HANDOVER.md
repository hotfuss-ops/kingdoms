# Kingdoms developer handover
Updated 2026-12-13. Source baseline: [0b2c5123](https://github.com/hotfuss-ops/kingdoms/commit/0b2c512328f0189e97476c9234277c8c06e5fedb). Read [daily history](daily/2026-12-13.md) for change rationale. This is a source-based onboarding guide, not proof of deployed behavior.

## Architecture and file map
- index.html: browser entry, menu, persistent game shell, toolbar, drawer and Chronicle. styles.css: base styles plus versioned overrides; last matching scoped rules win. game.js: browser rendering, local Test Mode simulation, rules editor, map interactions and multiplayer projection adapter. No root package.json found.
- map-v36.js: shared map, defaults and graph functions exposed as globalThis.KingdomsV36. multiplayer/world-v36.mjs imports it; world-v30.mjs is legacy data. New worlds use version 2; worker selects engine-v36.mjs for version 2 and engine.mjs otherwise. UI release V37.3 is not a world schema version.
- multiplayer/worker.mjs: Cloudflare Worker and Campaign Durable Object, lobby registry, authenticated commands, authoritative storage and event alarms. multiplayer/lobby.mjs: lobby validation. multiplayer/sync.mjs: ProjectionCache, diffProjection and mergeProjection, sparse list updates for orders/reports/worldEvents. multiplayer-client.js: menu/lobby, authenticated client commands, polling, delta merging and reconnect. savegames.js: local TestSaves. Do not mix local test saves with authoritative multiplayer worlds.
- Three playable realms sol/alder/frost. V36 graph has 912 hexes, 912 sites, 12 regions. Ownership is live state, not baked into artwork. Each player starts with 13 named sites including 3 border watchtowers. Named locations can hold troops; open land cannot be a player attack/transfer endpoint.

## Simulation and economy (V43, both server engines unless noted)
H=3,600,000 ms; economy ticks hourly. advance(w,now,limit=500) processes due ticks, order arrivals, raid slots and detection events. Server owns time and random state (xorshift32). Gold floors at zero; innovations accumulate. Food is a production/demand comparison, never a stored or consumed resource; food compatibility field is zero. Timber is removed as a resource.
- Settlement tiers: Village 0–999, Town 1000–1999, City 2000–4999, Great City 5000–9999, Metropolis >=10000; fortification 1–5. Building cap = tier+1 (2–6), not the retained unused maxBuildingLevel=5 rule. Total size = sum of owned town tiers.
- Gold/h = (population × .01 + 20 if treasurer + 5 per standard mine/harbor + 20 per rich mine + trade post output + ambassador trade) × 1.10^economy level. Net subtracts unchanged upkeep. Trade per occupied ambassador = floor(3 × sqrt(own total size × partner total size)); distinct foreign partners.
- Food production/h = (50 + 50 if provisioner + 100 per pasture + granary output) × 1.10^provisioning level. Demand = population × .1 (not rounded); troops have zero demand. No stock or subtraction. Coverage = max(0,production)/demand when demand positive, else 1.
- Population grows at first hourly tick at/after each 24-hour anniversary of campaign start, not at civil midnight and not every hour. Shared growthByTown: daily rate = max(0,.05 + 24 × stewardBudget / totalPopulation) × coverage (zero budget term if no population); server stewardBudget=floor(5 if steward). Each settlement gain = max(1,ceil(population × rate − 1e-9)) if product positive, else zero. Solo uses editable rules and council budget without explicit floor. No negative growth from a deficit. Example fresh modern realm: production 550, demand 500, rate 5.5%, daily gains 138+83+55=276.
- New player realms start with 5000 citizens, capital 2500, second 1500, third 1000 (50/30/20, floor first two, remainder third). Nine neutral regions each have three civilian settlements seeded 850/500/150, plus separate barbarian camp. Existing land IDs promoted deterministically, no new hexes. Neutral civilian growth once per campaign day = ceil(pop × .05 × .9), same positive minimum/epsilon rule; fixed 10% food deficit until captured. First-day gains 39/23/7 respectively. Captured settlements use owning player economy. Existing settlement populations are preserved, except zero-pop promoted land sites receive seed population.
- Buildings: barracks 5 recruits/h, academy 8 innovation/h, granary 100 food/h, spies guild .5 detection hours, trade post 5 gold/h at level 1. Upkeep per level respectively 4,5,3,4,3 gold/h. Total output at level L = sum for i=1..L of base/(1+.17×(i−1)^2), rounded per increment except spies. Upgrades cost 300 gold only; time max(1,round(300+51×(target level−1)^2)) minutes; tier+1 cap; one active construction per town. Recruitment uses fractional carry hourly.
- Research costs floor(40 × (current level+1) × 1.17^current level) innovation points (V43.1; first upgrade unchanged, subsequent upgrades rise progressively). V43.3: every innovation multiplies its affected positive base by 1.10 per level (compounds). Warfare multiplies troop strength including marshal; Economy gross gold before upkeep; Provisioning total food production; Intelligence total detection including guilds and Spymaster; Logistics multiplies army speed by 1.10^level (travel time divided by this factor), with modern movement range fixed at 10 hexes. Existing orders retain their scheduled arrival; newly dispatched player orders and returns use current speed. Neutral raids are unaffected. Prosperity research is retired; existing levels have no effect and are not refunded. Base population growth, food coverage and Steward remain. Fortification, upkeep, food demand, academy output and recruitment are not directly changed. Zero underlying output stays zero. Marshal adds .2 strength before Warfare; spymaster multiplies detection by 1.2. Test Mode has one editable researchBonus rate, default .10; older flat modifiers are retired. Council roles marshal, treasurer, steward, provisioner, loremaster, spymaster, amb1–3; two assignable followers aldric/elara, each occupies at most one seat.
- Start gold 3220, innovations 0; granary 1 each player town, capital barracks/academy 1. Modern each realm has two rich mines and two pastures. See createWorld for garrisons. Solo rivals have simplified economy without full research/council simulation; multiplayer unclaimed realms receive ordinary economic growth without autonomous player orders.

## Movement, territory, combat and intelligence
- V36 logistics = 10 + logistics research level. Shared paths() breadth-first traversal with sorted neighbors, shortest number of hexes, no water traversal. Expedition endpoints must be distinct named locations, source owned; attack target hostile, transfer friendly. Route can cross hostile territory in modern expedition routing; do not impose legacy frontier restriction. Travel per entered hex = max(.25,2+road modifier+terrain modifier+sum custom hours); default modifiers zero. Duration sum of legs. Troops deducted at dispatch; arrivals resolve at order end.
- capturePlan: capture target and adjacent open land plus open-land corridor toward owned capital, or nearest reachable owned town (ties by ID). Traversal allows open land, own sites and target, not other hostile named sites. If no corridor exists, target/adjacent land still captured. Newly claimed open land troops reset to zero; survivors garrison target. Losing defenders retreat to nearby friendly named site (prefer town), then nearest friendly named site or player reserve. Revalidate affected orders after capture.
- Effective attacker A = troops × (1+.1 warfare level+.2 if marshal); neutral multiplier 1. D = defender troops × multiplier +10 + town fortification. Win probability A^1.25/(A^1.25+D^1.25). Random draw decides result. Casualty low = clamp(base+pressureCoefficient×opponentPower/(ownPower+opponentPower),0,.85); high=clamp(low+spread,low,.85). Winner parameters .05,.28,.14; loser .32,.35,.18. Round n×bounds, cap at n−1; sample integer uniformly inclusive. No loss when n or opponent power <=0. Failed attack survivors return. Raid never captures; successful raid against player loots min(available gold,floor(survivors×2)); survivors return.
- Barbarian initial population 200, warriors 60; hourly population carry barbBaseGrowth 20×.5=10, recruit carry 5×.5=2.5. Raid slot random hourly position within 24h interval; send floor(available warriors/3); border target selection in launchRaid. Captured barbarian villages no longer run original-owner growth/raid logic.
- Detection hours = max(0,(4+.25×intelligence level+sum spies outputs)×(1+.2 if spymaster)). Server detection events and view() control hostile visibility; projected enemy route starts at detection, not original departure. Keep private garrisons and orders out of other players' projections. Public capture news separate from private reports. Private report history capped at 200.

## Persistence, synchronization and deployment
Test Mode has local saves/import/export and editable rules/formulas; game.js uses arithmetic-only parser, fallback defaults, local storage keys solgard-v15 and solgard-rules-v15. Solo formulas may diverge from frozen server defaults; verify both implementations when changing mechanics. Legacy map uses older topology and frontier routing; no automatic topology migration of existing worlds. V40–43 do migrate economic fields and promoted settlements: timber added once to gold and removed (including report deltas), old rule costs and starting stocks merged, forests converted to rich mines, food reset to zero, old default tiers/population rules updated, settlementVersion=43 prevents repeated promotion and server revision increments. Existing populations are not doubled. Client sends economyVersion=43, mapVersion=2, syncVersion=1. Verify old saves and protocol mismatch behavior. Multiplayer commands BUILD, RESEARCH, COUNCIL, PARTNER, ATTACK, TRANSFER validate ownership/resources and processed time. Worker uses versioned engines, authenticated lobby/campaign access, retry-safe commands and persistent events. Five-digit invitation codes expire after 24h; host may start with 1–3 claimed kingdoms. Never document tokens or actual player sessions.
Deployment target: Cloudflare Worker kingdoms, https://kingdoms.swkraths89.workers.dev. Worker serves approved static assets; Durable Object binding CAMPAIGNS. multiplayer/README.md specifies Workers Builds root multiplayer, production branch main, deploy command npx wrangler deploy, no custom build command, GAMEPLAY_ENABLED=true. Actual Wrangler config and deployed health not verified. Current source health advertises version/economyVersion 43, syncVersion 1, mapVersion 2. No deployment performed by this handover.

## UI and synchronization
V43 retains V37 map-first default; classic toggle persists in kingdoms-layout, Chronicle state in kingdoms-chronicle. Map host remains mounted across drawer changes; mapPaintKey controls repaint. World Map closes drawer. V37.4 compacts Council; V37.5 caches HUD, updates garrison layer without full map rebuild, pauses hidden-tab polling. V37.6 routine polling 900000 ms for both normal and hostile movement (four per player/hour); earlier wakeups for known order completions/hourly ticks, immediate own commands and foreground reconnect remain. Server detection is independent of polling; new movement can appear up to ~15 minutes late plus latency.
V37.7 desktop map and toolbar width 90%, extra zoom-out, Fit and cursor anchor. V38/38.1 compact Kingdom resources with Visit, nonempty Army rows, explicit army selection → destination highlights → travel/odds preview → Confirm/Cancel. Neutral grey and player-colored uniforms; illustrated site art; intelligence Go to and route estimate with hidden-strength caveat. Desktop ocean uses mirrored crop of original map. Classic retains overview map. V39 full-page Test Mode Admin, applied/default resource-flow model. V40 five-resource HUD and gold-only construction; V41–43 daily population panel and revised seeding. Current index stylesheet cache v41; UI V43. Keep layout state separate from simulation.
## Testing and next steps
Run from repository root: node multiplayer/engine.test.mjs; node multiplayer/warfare-v36.test.mjs; node multiplayer/lobby.test.mjs; node multiplayer/sync.test.mjs; node --check game.js; node --check multiplayer/engine-v36.mjs. Engine tests inspected: legacy/modern starts, food coverage, hourly versus daily growth, tier building caps, neutral growth, conquest handoff, progression milestones, deterministic replay and privacy. Test source is not proof of passing execution. No full Node suite or live browser run in this handover. V38.1 doc records earlier mocked UI checks. Verify V43 deployment, migrated saves and client/server compatibility, browser rendering, multiplayer reconnect/delta sync, population boundary for non-hour-aligned start, balance as food coverage falls, and old docs that still describe timber/food stock. 
## Exact modern defaults (evaluated map-v36.js)
The following is the effective rule dictionary after source migrations and seeding; some legacy keys remain unused (notably maxBuildingLevel). 
```json
{
  "tier1": 999,
  "tier2": 1999,
  "tier3": 4999,
  "tier4": 9999,
  "fort1": 1,
  "fort2": 2,
  "fort3": 3,
  "fort4": 4,
  "fort5": 5,
  "taxRate": 0.01,
  "baseFood": 50,
  "civilFood": 0.1,
  "mine": 5,
  "harbor": 5,
  "farm": 100,
  "buildGold": 300,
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
  "researchBonus": 0.1,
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
  "startGold": 3220,
  "startInnovations": 0,
  "startPopulation": 5000,
  "startGranary": 1,
  "startBarracks": 1,
  "startAcademy": 1,
  "startArmy": 180,
  "seedArmy_sol0": 120,
  "seedArmy_sol1": 60,
  "seedArmy_sol2": 60,
  "seedPop_mire0": 850,
  "seedArmy_mire0": 100,
  "seedPop_mire1": 500,
  "seedArmy_mire1": 55,
  "seedPop_azure0": 850,
  "seedArmy_azure0": 190,
  "seedPop_azure1": 500,
  "seedArmy_azure1": 75,
  "seedPop_gild0": 850,
  "seedArmy_gild0": 160,
  "seedPop_gild1": 500,
  "seedArmy_gild1": 70,
  "seedArmy_alder0": 180,
  "seedArmy_alder1": 60,
  "seedPop_briar0": 850,
  "seedArmy_briar0": 70,
  "seedPop_briar1": 850,
  "seedArmy_briar1": 45,
  "seedPop_red0": 850,
  "seedArmy_red0": 210,
  "seedPop_red1": 500,
  "seedArmy_red1": 100,
  "seedPop_karag0": 850,
  "seedArmy_karag0": 230,
  "seedPop_karag1": 500,
  "seedArmy_karag1": 105,
  "seedArmy_frost0": 180,
  "seedArmy_frost1": 60,
  "seedPop_stone0": 850,
  "seedArmy_stone0": 95,
  "seedPop_stone1": 850,
  "seedArmy_stone1": 50,
  "seedSiteDefense": 35,
  "seedArmy_alder4": 60,
  "seedArmy_h32_-15": 60,
  "logisticsBase": 10,
  "seedArmy_alder2": 60,
  "seedArmy_frost2": 60,
  "richMine": 20,
  "populationGrowth": 0.05,
  "barbBaseGrowth": 20,
  "neutralFoodDeficit": 0.1,
  "seedPop_h6_18": 150,
  "seedArmy_h6_18": 35,
  "seedPop_h21_6": 150,
  "seedArmy_h21_6": 35,
  "seedPop_h40_0": 150,
  "seedArmy_h40_0": 35,
  "seedPop_h11_11": 500,
  "seedArmy_h11_11": 35,
  "seedPop_h11_8": 150,
  "seedArmy_h11_8": 35,
  "seedPop_h8_0": 150,
  "seedArmy_h8_0": 35,
  "seedPop_h27_-3": 150,
  "seedArmy_h27_-3": 35,
  "seedPop_h38_-9": 500,
  "seedArmy_h38_-9": 35,
  "seedPop_h43_-9": 150,
  "seedArmy_h43_-9": 35,
  "seedPop_h8_7": 500,
  "seedArmy_h8_7": 35,
  "seedPop_h15_1": 150,
  "seedArmy_h15_1": 35,
  "seedPop_h35_-3": 500,
  "seedArmy_h35_-3": 35,
  "seedPop_h31_-3": 150,
  "seedArmy_h31_-3": 35
}
```
