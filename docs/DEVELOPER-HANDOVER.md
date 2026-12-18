# Kingdoms developer handover
Updated 2026-12-17. Current frontend checkpoint: [7fa88db](https://github.com/hotfuss-ops/kingdoms/commit/7fa88db52e35e39c3d77fa060c0e4b8caed13e40). Read the latest checkpoint and dated logs; historical sections retain superseded formulas for context.

## V56.9 — Global Stats (18 December 2026)
- Read-only Global Stats tab in both layouts compares the three playable kingdoms (excluding neutral/barbarian regions) using existing HUD icon artwork and kingdom colors. Desktop compares aligned columns; narrow drawers show compact per-kingdom rows. Hex count derives from current hex ownership. Innovations = sum of completed active research levels (not spendable knowledge). Gold per turn = net hourly economy output. Population = owned towns' civilian populations. Troops = stationed + travelling + reserve, counted once.
- Both multiplayer engines include only the six aggregate fields per kingdom in their existing authenticated projection. No rival garrison, location, route, treasury, council or individual-research disclosure; no new API or command; sync delta handles the extra ordinary field. Server health now exposes globalStatsVersion 1; gameplay, economy, map and sync versions unchanged. Saved worlds require no migration. Test Mode derives totals locally; rival playable realms do not independently research or appoint councilors in solo mode.
- Frontend cache 56.9 for game.js, styles.css and new global-stats.js. Existing native tests plus five new aggregation checks passed locally (9 Node test entries, including legacy/modern engine suites and synchronization). Browser verification uses only fixtures and local static frontend, no production campaigns. Deployment and visual QA evidence to be recorded separately.

## 17 December 2026 — documentation-only checkpoint
Closed-day window: 2026-12-16 22:00 UTC inclusive to 2026-12-17 22:00 UTC exclusive. Recent repository history returned 2 commits, both prior handover documentation; no implementation changes identified. Frontend 56.8, game 56.2, styles 56.7, map 56, saves 43; worker source version/economyVersion 56, mapVersion 2, syncVersion 1. Re-read source and test definitions, evaluated map (912 hexes/sites), compiled four browser scripts successfully. No new native regression or live deployment verification. V56 formulas and existing compatibility guidance remain applicable; historical sections are not active defaults. See [daily log](daily/2026-12-17.md). Outstanding lobby reconciliation, isolated cross-device and roster QA, six-player map and deployment verification unchanged.

## 16 December 2026 — unchanged source checkpoint
No commits returned for the closed Athens day (2026-12-15 22:00 UTC inclusive to 2026-12-16 22:00 UTC exclusive). Latest pre-review commit [9835626](https://github.com/hotfuss-ops/kingdoms/commit/98356266e4a626ed48d4489a4a84e45ae03b4efa) is the previous day's documentation; implementation checkpoint remains 7fa88db, frontend 56.8. See [daily log](daily/2026-12-16.md). Re-read both engines, world modules, map, client, worker, sync, lifecycle, savegames, HTML/CSS and four test definitions. Evaluated map exports: 912 hexes and 912 sites, base travel 2h, logistics range 10, population growth parameter .05 (daily, food-adjusted), neutral deficit .1, treasury 1000, knowledge 100, base detection 6h, Steward .20 and Spymaster .40. Historical unused rule keys are not active mechanics. No new formula, schema, deployment or campaign changes established. Browser-script syntax compilation passed for game.js, map-v36.js, multiplayer-client.js and savegames.js; not execution or full native tests. Existing deployment evidence remains dated 15 December; no fresh live verification. Prior lobby reconciliation, roster/browser and cross-device QA remain outstanding; six-player map remains unimplemented. Preserve all active campaigns.

## Current source checkpoint — V56 frontend 56.8 (15 December 2026)
Reviewed main through [7fa88db](https://github.com/hotfuss-ops/kingdoms/commit/7fa88db52e35e39c3d77fa060c0e4b8caed13e40). See [15 December daily log](daily/2026-12-15.md). This checkpoint supersedes the earlier frontend cache and deployment statements, not V56 gameplay formulas. Browser game/map/protocol remain V56; cache keys styles 56.7, game 56.2, map 56, client 56.8, savegames 43. No gameplay, world schema, server command, or economic changes in the day's commits.
- Classic World Map: CSS-only single-column toolbar/view grid and hidden site-sidebar, existing map popups retained. Strategy layout unaffected; no save or campaign migration.
- Authenticated roster: multiplayer-client.js showCampaignPlayers renders assigned kingdom and player display name from existing authenticated lobby response into #campaignPlayers, marks self, clears on stop. Both layouts; no public roster endpoint or new private state. Continue asynchronously fetches each saved campaign's lobby, displays status, player count and names/kingdoms (self/host markers), and temporary expiry when applicable. Missing/unavailable campaigns have explicit status. Reconnect fetches lobby and opens review for running games; Enter campaign requests a full authoritative snapshot. Waiting lobbies retain polling. Running roster is treated as immutable; no extra gameplay polling for it.
- Cross-device behavior: accepted orders persist server-side; entering on another device with a valid linked session fetches full current state. Already-open foreground client receives changes on next routine 15-minute poll or earlier event wakeup, focus/visibility resume or own command response; not instant push. Pending/unacknowledged orders are not guaranteed committed. Local Test Mode saves are not cross-device. Account authentication remains beta username-only; no changes to identity or slot cap.
- Observed actual [workflow 49416979492](https://github.com/hotfuss-ops/kingdoms/actions/runs/49416979492), job 152107021321: node --check multiplayer-client.js passed; at 2026-12-14 23:13 UTC (15 Dec 01:13 Athens), both Worker and Pages returned HTTP 200 for HTML and JS, client cache 56.8, roster container and summary/review code present. Read-only asset verification, not authenticated browser or campaign gameplay test. No new native suite executed by this handover. Prior reset failure remains unresolved; do not broaden deletion. Next: verify roster rendering on both layouts and cross-device command visibility with isolated QA, verify cutoff-specific reset and retire reset code only after confirmation. Six-player map not implemented by these commits; current menu remains 1–3 players.

## Current source checkpoint — V56.5 (2026-12-15 review of 14 December)
Source checkpoint [b8ea6173](https://github.com/hotfuss-ops/kingdoms/commit/b8ea61739cdfac8f8cd3469c1a000ddd03652df2). The following overrides historical formulas further down; see [daily log](daily/2026-12-14.md) for the full dated commit index. The earlier V54 audit remains useful for architecture, not current balance.
- Browser label V56; game.js/styles.css cache 56.2, multiplayer-client.js 56.4. Worker health source version/economyVersion 56, mapVersion 2, syncVersion 1; modern world schema 2, legacy 1. Both engines use shared deterministic combat. Routine polling 15 minutes; event wakeups and own commands remain separate.
- Current modern economy: no population tax, timber, stored food or upkeep. Gold = resource sites (5 each) + Trade Posts (10 per level) + ambassador trade + 5 per owned original capital + 3 per matching site per specialized research level; Treasurer multiplies total by 1.10. Food = 50 + 100 per pasture + 50 per Granary level + 200 per owned original capital + 50 per Provisioning level; Steward multiplies by 1.20. Knowledge = 10 per Academy level × 1.25 if Loremaster. Barracks 5 recruits per level per tick. New treasury 1000, knowledge 100, population 5000; modern opening gold 35, food 600, demand 500, daily growth 6% before council/research. Growth at campaign-day boundary, not civil midnight. Neutral daily growth 4.5% before rounding. Construction cost and minutes both 300+51×(target level−1)^2; cap tier+1. Research cost floor(100×(level+1)×1.17^level), level is current. Logistics speed 1+.05×level, Warfare strike multiplier 1+.05×level, Intelligence 1+.10×level; detection base 6h ×1.4 with Spymaster × Intelligence multiplier. Warmaster currently inactive. Prosperity and Economy retired.
- Exact combat: floor nonnegative troop counts a,d; A=100a, D=105d, ap=max(1,round(100×attacker multiplier)), dp analogous. If a=0 defender wins unchanged; if d=0 attacker wins unchanged. ra=ceil(D/ap), rd=ceil(A/dp). Attacker wins iff ra<=rd. Winning attacker survivors ceil((A−(ra−1)dp)/100); winning defender survivors min(d,ceil((D−rd×ap)/100)); loser zero. Losses original minus survivors. Strike count ra×2−1 or rd×2. No RNG, fortification or Warmaster modifier. Hidden rival strength remains private; historical reports are not recalculated.
- Modern seed settings: neutral population 1800, 1–3 settlements (old max=4 migrated), ±15% weights, 10% town garrison, neutral site defense 20, camp 50 warriors and 3 recruits/h, raid fraction 1/3 and interval 24h. Player capital 250 troops, each tower 50, other towns zero. Layout and seed settings persist per campaign; old worlds retain layout. See V48–51 for geography and random resource composition.
- **Live lobby reset verification failed:** [run 49403029620](https://github.com/hotfuss-ops/kingdoms/actions/runs/49403029620), worker syntax passed, capacity assertion failed. Logs show two occupied slots and two free, zero unverified; final aggregate one running and one lobby, approvedReset count zero on final poll. This is not proof of failure to remove the original five or proof that the two remaining are old; the cutoff protects newer campaigns. Do not delete remaining worlds without explicit authorization. Verify cutoff-specific reconciliation and retire one-off reset only after confirming intended cleanup. No new production requests or mutations performed in this review.
- Source inspected: game.js, styles.css, index.html, map-v36.js, both engines, both world modules, worker, sync, multiplayer-client, savegames, campaign-lifecycle, four native test definitions and multiplayer README. Wrangler TOML path returned 404; exact deployment config not reverified. Existing QA evidence below retained; no new native suite or browser execution in this documentation run. Historical headings describing V43/V46 rules are not current defaults.

## Kingdoms Agent — operating instructions
When addressed as Kingdoms Agent, load this document first. It is the authoritative onboarding index and description of current implemented behavior, subject to the source baseline above. Use the repository code for details not captured here or whenever the source has changed. Read the latest daily handover only for deltas. Do not ask the owner to restate decisions recorded here. Work only in hotfuss-ops/kingdoms. Preserve existing campaigns, artwork and layouts unless requested; avoid unrelated changes. For implementation requests, inspect, implement, test, commit/merge and verify deployment where access permits; do not stop after an intermediate commit. Distinguish tests run from tests merely inspected, merged source from deployed behavior, and pending decisions from actual implementation. Update this handbook and daily notes after meaningful changes, including exact formulas, defaults, affected files, rationale, test evidence, deployment status and limitations. Never record private tokens, passwords or credentials.

## Agent capabilities and mandatory recovery procedure
- The connected GitHub integration is the primary means of reading, editing, branching, committing, reviewing and merging this repository. Discover the tools by name via the tool inventory, then actually invoke the relevant action. A failed container network/DNS/git clone or public web lookup does not indicate the GitHub connector is unavailable. The connector has been successfully used for all of those operations on this project.
- Start at [AGENTS.md](../AGENTS.md), then this handbook and current daily notes. For a requested implementation, use GitHub fetch_file/update_file/create_file/create_branch/create_pull_request/merge_pull_request, inspecting the latest refs and file SHAs. Do not repeatedly ask the owner to supply known repository, URLs or decisions; do not substitute a proposal for a requested implementation when connector access works.
- When direct live-site/browser access is unavailable, use an isolated GitHub Actions branch to run native Node regression tests, Chromium/Playwright on the site, inspect screenshots from artifacts, query live Worker health and run a disposable campaign via an isolated Wrangler Worker. Poll actual Actions job results, fetch logs and download artifacts. Proven procedures: [V48 live QA](https://github.com/hotfuss-ops/kingdoms/actions/runs/49342495167), [isolated multiplayer QA](https://github.com/hotfuss-ops/kingdoms/actions/runs/49342988008). Main production URLs: https://hotfuss-ops.github.io/kingdoms/ and https://kingdoms.swkraths89.workers.dev/; GET /api/health on Worker reports versions and gameplay. GitHub Pages deployment and Cloudflare Worker deployment must be verified separately. Production has a hard four-campaign limit: never delete another campaign or alter the limit to test. Test on a local Worker when full.
- Explicitly distinguish code committed, tests executed, actual deployment, and blockers. If a capability fails, record the attempted action and exact failure, try alternate supported routes, and only then report limitations. Keep this reference and the daily handover current. The 2026-12-14 false blocker was caused by treating failed direct networking as missing GitHub write access; the connector remained available. Prevent recurrence by following the capability discovery checklist.

## V56.5 — Owner-approved legacy lobby reset (2026-12-14)
- Owner explicitly authorized deleting the five existing registered multiplayer campaigns. Production reconciliation deletes only slots and lobbies dated no later than 21:47 UTC on 2026-12-14; newer campaigns, account records, settings, and the four-slot cap are preserved. No public deletion endpoint was added. Existing temporary campaign expiry remains unchanged. The reset is retriable and clears world, lobby, command history and alarms before releasing each slot.
- Direct live HTTP verification from this chat was unavailable (DNS failure). The `Verify approved lobby reset` workflow checks syntax/native tests and requires live capacity 0/4 with four free slots. Remove the one-off production reset logic once confirmed and document the verification result; never repeat a bulk reset without owner approval.

## V56.4 — Recover older browser sessions (2026-12-14)
- Live V56.3 verification [49398558412](https://github.com/hotfuss-ops/kingdoms/actions/runs/49398558412) confirmed 5 registered campaigns, cap 4, available 0, no eligible stale/test/unused entries, zero unverified slots. Do not delete unclassified running worlds without explicit owner authorization.
- Continue now offers recovery of older valid browser-only sessions missing from the current username, using existing session tokens and encrypted account sync; no credential disclosure or changes to username authentication. User confirms linking; guest records removed only after server account save succeeds. Global capacity additionally reports aggregate counts by running/lobby/orphaned/reservation/unknown, never names, IDs or tokens. Client cache 56.4. QA pending.

## V56.3 — Campaign capacity and test cleanup (2026-12-14)
- The four slots are global, not the current user's encrypted Continue list. Host and Continue display aggregate used/available slots without exposing other players' identifiers or names. Registry reconciles on capacity lookup and full create: absent lobby AND absent world reservations after two minutes; expired explicit temporary games (one-hour TTL, server alarm and retryable slot release); only exact historical solo V48 QA disposable host signature verified from the live QA workflow; and unused solo lobbies older than 24h with no kingdom selected and no world. Never expire normal started campaigns or joined/claimed normal lobbies. Preserve unverified slots on request error. Registry uses reservation timestamps and internal-only reconciliation. No increase to cap or login changes.
- Host menu includes temporary multiplayer checkbox. QA multiplayer campaigns must always pass temporary:true and explicitly delete in finally; prefer isolated Worker and never create production QA campaigns by default. Local Test Mode does not occupy server slots; named local saves retained. Temporary test duration override is server-environment-only, capped at one hour, for isolated integration tests. Client cache 56.3; protocol 56 unchanged. Five native regression suites and isolated Worker lifecycle checks passed [49398316348](https://github.com/hotfuss-ops/kingdoms/actions/runs/49398316348): four occupied slots, three automatic test expirations, real running world preserved, and reuse of released slot. Merged main [ec88691](https://github.com/hotfuss-ops/kingdoms/commit/ec88691ba3b4687f67d637d6526bb9a6f2687ca5). All existing main-branch QA creation scripts now pass temporary:true, in addition to finally cleanup. Live capacity verification [49398558412](https://github.com/hotfuss-ops/kingdoms/actions/runs/49398558412) separately tracks deployment.
 
## V56.2 — Combat results presentation (2026-12-14)
- Map attack/movement preview (both layouts), Admin simulator, incoming-army estimates, Royal Chronicle entries and detailed battle report use a named victor and exact surviving troop counts, without victory probability. Preview keeps projected arrival garrison, losses and both survivor counts; hidden enemy troops/research remain hidden, incoming player enemy Warfare baseline explicitly labeled. Report shows battlefield-relative victor even when viewed by defender; added victorSide to new local/server records, retained old viewer-relative won/p fields for save and client compatibility. Historical records use viewer perspective and actual recorded survivors, not recomputed combat; aborted raids have no victor. No combat balance, movement, campaign or protocol changes. JS/CSS cache key 56.2. Regression and desktop/mobile QA passed [49397051446](https://github.com/hotfuss-ops/kingdoms/actions/runs/49397051446); merged [18d06c6](https://github.com/hotfuss-ops/kingdoms/commit/18d06c65517f0fab229fca9f70669f465c808fcf).
 
## V56.1 — Council appointment confirmation (2026-12-14)
- A compact themed confirmation dialog appears before assigning a free courtier via desktop or mobile council controls, or assigning an ambassador via partner selection. It names the councilor and role and warns of the existing 24-hour lock. Cancel/Escape does not send an appointment or partner change; confirm revalidates the current seat, available courtier and trade partner before using the existing Test Mode or authoritative multiplayer commands. Changing an active ambassador's partner also prompts because that resets the same lock. Removing an unlocked advisor still works directly. No lock duration, economy, protocol or save format changes. Cache-bust game.js and styles.css to 56.1; base release remains V56.
- Prior V56 live deployment verification [49395114444](https://github.com/hotfuss-ops/kingdoms/actions/runs/49395114444) completed successfully. Confirmation browser checks passed [49396219406](https://github.com/hotfuss-ops/kingdoms/actions/runs/49396219406); merged [7106a93](https://github.com/hotfuss-ops/kingdoms/commit/7106a93fa4dea1ef5bec0a6d4ca1de53358f7c7c). Escape closes only the confirmation, not the Council drawer.

## V56 — Palace, deterministic combat and innovations UI (2026-12-14)
- Every original player capital (sol0, alder0, frost0) contains a permanent, non-upgradeable Palace (+5 base gold, +200 base food each hourly tick), derived from immutable site IDs rather than mutable save state. Applies to existing and new worlds, follows ownership on conquest; no neutral or ordinary towns qualify. Existing council economy multipliers still apply. New modern base gold 35, food 600 vs demand 500; population growth 6% daily at opening conditions.
- Shared deterministicBattle in map-v36.js: attack first, constant strike damage 1+0.05×Warfare level, defender effective health 105% of troop count. Integer hundredths, ceil rounds/survivors; attacker wins ties in strike count, defeated army has zero survivors. No random outcome, casualty cap, flat defense, fortification or Warmaster bonus. Neutral armies use Warfare 0; empty garrison captured without losses. Both multiplayer engines, Test Mode and previews use this helper; hidden rival troop/research information remains private. Existing Warmaster seat remains visible but inactive pending a design decision. Old battle report records are retained.
- Innovations show total per-site rate at current and next levels (e.g. +3 gold per mine), no /h; centered columns, continuous row dividers, smaller buttons. Palace shown as fixed capital row. Protocol and UI V56. Existing campaign balances and scheduled movement preserved, new battle rule applies at resolution.
- Initial native QA passed all four suites and art checks [49394410322](https://github.com/hotfuss-ops/kingdoms/actions/runs/49394410322). Final QA [49394721513](https://github.com/hotfuss-ops/kingdoms/actions/runs/49394721513) passed all four native suites, actual server combat (100 vs 100 -> 5 defenders; 110 vs 100 -> 6 attackers; Warmaster ignored), browser desktop/mobile, isolated Worker Palace incomes and privacy. Inspected screenshot artifact 16809144159; measured equal row bottoms, centered headers, zero horizontal overflow, 23px cost button height at 1440 and 390px. Removed obsolete editable combat formulas and tier fortification display; old saved rule keys remain tolerated for import compatibility. Merged main [aaf8050](https://github.com/hotfuss-ops/kingdoms/commit/aaf8050bcf80670349bcc91d4ce83c919abde5db). Pages deployment workflow succeeded; read-only live Worker and Pages check is pending [49395114444](https://github.com/hotfuss-ops/kingdoms/actions/runs/49395114444).

## V55.1 — Map drag selection hotfix (2026-12-14)
- Disable native browser text selection on `.mapwrap`, `.mapstage` and map artwork/label descendants, including WebKit. Both persistent and classic map layouts share these selectors. The map popup is a sibling, so its controls and text remain unaffected; do not disable selection globally. Existing pointer gesture code, zoom, click and drag thresholds, map art and gameplay unchanged. CSS cache key bumped to 55.1; UI and protocol release numbers remain 55/54. Source-only verification; live/browser QA not yet run.

## V55 — Interface polish and map typography (2026-12-14)
- Owner's permanent presentation standard: use aligned columns for comparable values (Current / Upgraded once as headers), not repeated stacked labels or rounded stat pills. Prefer compact rows, consistent art beside numbers, accessible tooltips, no duplicated explanatory copy in confirmation dialogs. Apply to other screens whenever practical; preserve game mechanics.
- Settlements: population and local garrison use the same semantic SVG artwork as the State of the Realm; shared four-column building comparison. Build opens a dedicated confirmation with only building name, gold cost, hourglass duration, confirm/cancel; server validation unchanged. Map construction preview likewise removes redundant comparisons. Innovations uses aligned current/upgraded/cost columns; existing levels, costs and effects unchanged. Clicking military readiness's in-transit metric opens Army at the Armies in the field section.
- Shared metricIcon registry for gold, food, knowledge, population, soldiers, hourglass, combat, movement, etc.; footmen now a recognizable spear-and-shield soldier, not an ambiguous helmet. Resource site icons reuse siteArtwork; legacy emoji resource glyphs removed, research/council icons use shared palette, decorative crown standardized. Actual settlement tier art and terrain unchanged.
- Attack confirmation: defender left, crossed swords center, attacker right. Projected defender troops at arrival = currently visible garrison + known hourly recruitment across scheduled ticks through arrival (including tick at arrival); dispatched army does not recruit in transit. Win odds and conditional casualty ranges per side use the existing battle model, explicitly estimates without intervening orders/changes. Rival player garrisons, production and odds remain unknown in multiplayer; do not expose private information to satisfy a UI request. Test Mode rival buildings and public barbarian recruitment are used when known. No battle formula changed.
- Map labels: use largest connected currently owned component, prefer a central empty hex with distance from named marker rectangles, territory boundary and already-placed labels. Remove hardcoded anchors and KINGDOM OF prefix. Font max 26 SVG units, cap screen font at 17px, reducing at higher zoom to at least 11px cap; no huge text as zoom increases. Site garrison count moved above town troop art to avoid settlement-name collision. Map geometry, ownership and art unchanged. Placement is heuristic; extreme/fragmented conquests may still need fallback review.
- UI release version 55, cache-busted assets; economyVersion remains 54 because protocol and rules did not change. Both existing and new worlds preserved. QA workflow: .github/workflows/interface-verification.yml; first complete run [49362755264](https://github.com/hotfuss-ops/kingdoms/actions/runs/49362755264) passed four native suites, desktop/mobile layout, actual isolated multiplayer browser, privacy, build dialog, navigation, label size and collision tests. Final marker adjustment passed all four native suites, desktop/mobile (456/327px table widths with no overflow), isolated multiplayer browser, and all 12 map labels had zero marker intersections on tested layout: [run 49363381710](https://github.com/hotfuss-ops/kingdoms/actions/runs/49363381710), screenshot artifact 16796505032 inspected. Medium/max zoom screen text 15.4/11.9px. Battle example 50 camp defenders + 6 recruited over two ticks = 56 projected. Live deployment tracked separately.

## V54 audit — authoritative current baseline and stabilization backlog (2026-12-14)

Read [the V54 multiplayer audit](MULTIPLAYER-AUDIT-V54.md) before the next stabilization or UI patch. It supersedes obsolete descriptions of live deployment, login security, polling cadence, frozen rules and legacy mechanic labels elsewhere in historical handover entries. Audited source 4512bff8; audit-only changes do not bump gameplay release.

- Three independent Chromium multiplayer sessions on isolated Wrangler passed, as did all four native regression suites, authorization/ownership checks, command retry/conflict handling, per-player privacy, and art checksum verification. Read-only production check confirmed Worker API, Worker UI and GitHub Pages all V54 (gameplay enabled). No production campaigns touched. See [run 49359564789](https://github.com/hotfuss-ops/kingdoms/actions/runs/49359564789), screenshot artifact 16794336777, and detailed test scope/limitations in audit.
- Measured uncompressed payloads: full ~77.1 KB, idle 93 B, private construction response 491 B, sample hourly delta 815 B; serialized world 149 KB, one-week simulated catch-up 340 events in ~441 ms (single isolated runner sample, not production load/billing). Keep Durable Objects and per-realm deltas; no infrastructure rewrite justified.
- P0 before public release: username-only beta is not real authentication; global admin settings POST only checks ADMIN_KEY if configured. Production secret presence unverified. P1: reduce visible information latency without leaking private events (targeted push/adaptive polling prototype), command/reconnect recovery, campaign reservation/idempotency and abuse handling, deployment version gate, immutable layout/shared engine design. P2: measure and optimize storage, command retention, diagnostics, backup/replay and UI redraws. See MP-01–MP-10.
- Presentation recommendations only (no new mechanics): persistent detected-threat and connection/freshness indicators; existing orders/construction Chronicle categories, better timestamps and map links; compact readable settlement rows, map label collision and drawer-aware framing; mobile/keyboard checks and clearer Continue/lobby. Three screenshots show mid-word city names and troop-count overlap. Retain approved art. Research references Travian and Tribal Wars 2 support guides, plus Cloudflare hibernation docs.
- Root and multiplayer README updated. Next agent: treat audit items as proposed changes requiring owner direction; do not silently implement gameplay changes or remove legacy compatibility. Use new three-player audit workflow for future verification. Historical release sections below remain for rationale, not current rules.

## V54 — Starting treasury (2026-12-14)
- Default gold stock for each new kingdom is 1,000 (previously 3,220), in Test Mode and both multiplayer engines. Existing campaign balances remain unchanged. Old local settings with the former default migrate to the new starting value; non-default custom settings remain intact. Historical timber-to-gold migration of existing balances is unchanged.
- Income remains 30 gold/h in new modern campaigns; starting innovation points 100, buildings, population, troops and other rules unchanged. Client/Worker economyVersion 54.
- QA: construction-cap fixture now explicitly funds higher-tier upgrades, since the lower starting treasury cannot pay every upgrade. All four native regression suites, browser and isolated Worker checks passed: [49358317748](https://github.com/hotfuss-ops/kingdoms/actions/runs/49358317748). Both fresh campaign types confirmed 1,000 starting gold, 100 innovation points and 30 gold/h. Live rollout not yet verified.

## V53 — Capital Trade Posts (2026-12-14)
- New player capitals start with level-one Trade Post alongside level-one Barracks, Academy and Granary. Other towns retain their level-one Granary only. Added startTradepost default 1 to both engine rules and editable Test Mode start settings; no building added to existing campaigns.
- Starting gold income is 30/h (four resource sites × 5 + one Trade Post × 10); no population tax. Starting stocks unchanged: 3,220 gold and 100 innovation points per player kingdom, population 5,000, troops 400 in modern campaigns. Food is a production/demand comparison, not stored. Capital and other building defaults unchanged.
- Browser Admin economy model updated; client/Worker protocol V53. Native regression tests and browser syntax passed in [QA run 49357508474](https://github.com/hotfuss-ops/kingdoms/actions/runs/49357508474). Isolated Worker and Chromium integration passed: 30 gold/h, level-one capital Trade Posts, unchanged starting gold and innovation stocks, Admin without browser errors. Live rollout tracked separately.

## V52 — Remove population taxation (2026-12-14)
- Population creates no direct gold income in any realm. Remove taxRate and editable tax formula from local and server rules; strip obsolete tax settings from old saves. Both authoritative engines and local Test Mode (including rival realm hourly income) now derive gold only from resource sites, Trade Posts and ambassador trade, plus innovation bonuses and Treasurer multiplier. All three modern starting realms earn 20 gold/h (four sites × 5), rather than 70; population growth does not change it directly. No change to starting gold stock, buildings, food, population growth, council, research or layouts. Existing treasury balances are retained. Capturing settlements can still increase ambassador trade through settlement tiers.
- Fixed local rival forest income to match the V51 ordinary forest rate. Removed taxation labels and population→gold link from Admin model. V52 client/Worker protocol and cache keys aligned.
- Native regressions and browser syntax passed in [QA run 49356704580](https://github.com/hotfuss-ops/kingdoms/actions/runs/49356704580). Explicitly tested population growth leaves gold unchanged, Trade Posts add 10 gold/h per level and hourly treasury credit. Isolated Worker and Chromium integration passed: 20 gold/h on creation, unchanged after +100,000 population, 30 gold/h after level-one Trade Post, and no taxation on Admin. Live rollout tracked separately.

## V51 — Random starting resource sites (2026-12-14)
- New modern campaigns: each player realm retains 100 connected hexes, three settlements, two pastures and three watchtowers, plus exactly four resource sites drawn independently from mine, harbor and forest with equal probability. No minimum per type; all 15 count combinations (including four of one type) are possible. Layout is generated at campaign creation using its RNG and persisted; no rerolls on load. Harbor placement prefers existing coastal resource sites, then reachable coastal open land if necessary. Twelve featured sites per kingdom; existing territory, settlements, pasture/tower placement and population/starting troop distribution unchanged.
- All mines, harbors and forests now provide 5 base gold/h (including forests in player territory for equal opening income). At 5,000 citizens and standard taxes, all new realms start with 70 gold/h before research and council. V50 site-specific innovation bonuses unchanged. Removed rich-mine premium, rule and UI labels. Old saved campaigns retain site types/positions/ownership and gold already accumulated, but all formerly rich mines yield ordinary mine income going forward. No existing campaign reshuffle. Historical flags in saved data are ignored; base forest-to-mine conversion retained only for old-layout compatibility and neutral generator continuity, not rich income.
- New resource site choices are written as explicit layout patches; discarded slots become open land. Browser and both multiplayer engines use the same generator/economy rules; Admin and resource rows reflect ordinary resources. Client/Worker economyVersion 51.
- [QA run 49355481642](https://github.com/hotfuss-ops/kingdoms/actions/runs/49355481642): native regression suites and syntax passed, including 180 seeded worlds (540 realm samples), all 15 resource combinations, equal income, ownership loss and layout serialization. Isolated Wrangler campaign creation/start and browser Test Mode passed; both generated four resources per kingdom with equal starting gold/h, retained the same layout after reload, and the Admin screen no longer shows rich mines. Artifact 16791344150. Live deployment to be confirmed after merge.

## V50 — Specialized innovations (2026-12-14)
- Supersedes the V46 compounded research bonuses; Council, upgrade cost, movement range, map and all base incomes remain unchanged. Seven innovation keys: warfare, forestry, seaTrade, mining, provisioning, intelligence, logistics. Economy retired.
- Each hour, gold research = 3 × (Forestry level × controlled forest sites + Sea Trade level × controlled harbors + Mining level × controlled mines, including rich mines). Counts use effective campaign site types and current ownership, not original region or underlying terrain. Captures/losses change the bonus immediately. Existing sites were not converted to forests; the prior rich-mine conversion remains. Forests with no base gold can now generate income through Forestry. Provisioning adds 50 × level food/h. Treasurer and Steward multipliers still apply after adding research to base gold/food.
- Warfare strength multiplier = 1 + .05 × level; Logistics speed multiplier = 1 + .05 × level (travel time divided by this factor, movement range unchanged); Intelligence warning multiplier = 1 + .10 × level. Council bonuses stack multiplicatively as before. Existing in-flight orders retain scheduled arrival times. No compounding. Upgrade cost unchanged: floor(100 × (current level + 1) × 1.17^current level).
- Existing saved campaigns receive a one-time refund of retired Economy research: reconstruct standard V46–V49 cost curve and sum the cost of each attained level (level 1: 100; level 2: 334; level 3: 744). Prior expenditure ledger does not exist; older/custom cost curves may differ. The retired key is deleted, new keys seeded at zero, other levels and balances preserved. Durable Worker saves the migration upon reading an old world; local Test Mode saves it on restore. No campaign reset.
- Shared helpers in map-v36.js, both multiplayer engines, Worker, browser game and UI updated; V50 cache/protocol aligned. Innovations show actual current/next hourly gold using owned sites, flat food, and linear percent effects before Council. Controlled resource site rows include local research bonuses. Admin resource-flow descriptions updated.
- [QA run 49350044679](https://github.com/hotfuss-ops/kingdoms/actions/runs/49350044679) passed 4/4 native regression suites, browser syntax, isolated Wrangler mining upgrade and idempotent retry, Chromium seven-row UI/actual research purchase/formulas and saved-campaign Economy refund twice without duplication. Screenshot artifact 16790206209 inspected. V50 merged as 430d448ce118013372a29b4e034c706508e7efd4. GitHub Pages deployment run 49350556629 succeeded; live Chromium verified Mining level 1 adds 12 gold/h with four owned mines. Cloudflare initially still returned V49 (live QA run 49350622724); verify V50 after propagation before declaring full production rollout.

## V49 — Compact territories (2026-12-14)
- User feedback: V48 borders were snaky and interwoven, especially Solgard. Favor cohesive territory, fewer one-hex corridors and naturally consolidated boundaries over unnecessary precision. Preserve 912 land hexes and artwork, player economic sites, existing saves, five ordinary sites and one separate barbarian camp per neutral region, and equal player regional-hop separation.
- Replaced only the new-campaign territory template in map-v36.js using deterministic boundary optimization: weighted shared border length and thin-tip penalties, with connectivity, the V48 inter-region adjacency graph and exactly 100 player hexes enforced; named player locations held fixed during optimization. All neutral regions stay within 55–81 hexes (±20% of mean 68, rounded inward). New counts: Solgard/Alderhold/Frostmere 100 each; Mirefen 59, Azure 63, Gilded 81, Briar 57, Red Tusk 81, Karag-Dur 81, Stonemarket 72, Thornwood 62, White March 56.
- Shared political border edges (excluding coast): Solgard 104→74; Alderhold 83→56; Frostmere 45→32. Thin tips (at most two same-region land neighbors and at least two other-region land neighbors): Solgard 15→6, Alderhold 4→0, Frostmere 4→0. All three still have exactly three distinct neutral neighbors and shortest regional paths of three transitions (two intervening neutrals); exact travel hours are not guaranteed equal. Watchtowers still positioned at their designated border; neutral camps remain separate. Existing saves use their persisted layout overrides; no rebuild/reset.
- V49 browser cache keys and Worker/client economy protocol aligned at 49. [QA workflow](https://github.com/hotfuss-ops/kingdoms/actions/runs/49344936475) passed native Node regressions and explicit compactness/connectivity/region count/adjacency/site checks. Isolated Wrangler Worker lifecycle (create, claim, start, view, delete) and Chromium Test Mode also passed, with actual screenshot inspected. Solgard is substantially more consolidated; some irregularity remains near fixed economic sites and coastal terrain. No existing campaign modified. V49 merged as c7ed3fc990754c43f08197ced3e76f1a76e6e51b. GitHub Pages build/deployment passed (run 49345551168) and its live browser confirmed V49; Cloudflare health initially reported V48 while deployment propagated, then passed V49 economyVersion/gameplay on retry (run 49345645904). Fresh production multiplayer tests must respect the four-slot cap.

## V48 — Balanced map (2026-12-14)
- New campaigns keep all 912 land hexes, artwork, adjacency graph, and player economic sites. New territory ownership: Solgard/Alderhold/Frostmere 100 each; Mirefen 75, Azure 67, Gilded 71, Briar 65, Red Tusk 78, Karag-Dur 70, Stonemarket 62, Thornwood 59, White March 65. All regions connected. Each player borders exactly three different neutral regions; every pair of player kingdoms is three region transitions (two intervening neutral regions) apart on its shortest regional path. This is regional-hop balance, not identical hex travel times. One watchtower per adjacent neutral, relocated where necessary; same 400 starting player troops.
- Five ordinary sites per neutral region, including randomly 1–3 civilian settlements (still 1800 total citizens) and 5 minus the town count mines, forests or harbors, plus a separate camp on a player border. Resource sites yield 5 gold/h each, 20 static defenders; camps retain 50 starting warriors, +3/h and daily raid rules. Previous 2–4 seed range migrates to 1–3 for future campaigns. Old saved layouts are not rebuilt. New worlds persist region/type/name/resource/tower patches in layout; browser restores original definitions before applying them and the server scopes layout mutation to synchronous calls. Existing hex and site IDs remain stable. New tower locations may use different site IDs.
- V48 UI/assets and worker economyVersion=48. Verified region counts/connectivity/shortest paths, 810 shared neutral-region scenarios and all four repository regression suites using an isolated JavaScript module/assertion adapter; not native Node or real browser/Cloudflare integration. Browser JavaScript syntax checked.
- V48 post-release QA (2026-12-14): GitHub Pages deployment #139 succeeded; [QA run](https://github.com/hotfuss-ops/kingdoms/actions/runs/49342495167) passed all four native Node regression suites and live Chromium Test Mode on both GitHub Pages and the Cloudflare Worker. Both live pages reported V48, rendered the map without page errors and met territory/site counts; screenshots captured and inspected (minor existing troop-count/name overlap). Production health returned version/economyVersion 48, gameplay=true. [Multiplayer QA](https://github.com/hotfuss-ops/kingdoms/actions/runs/49342988008) confirmed production creation was refused with HTTP 409 CAMPAIGN_LIMIT (all four slots occupied); no existing campaign was deleted. An isolated local Wrangler Worker successfully created a disposable campaign, claimed Solgard, started, fetched and validated the V48 world projection, and deleted the test campaign. Fresh production campaign creation remains untested until a slot is voluntarily freed. QA workflows are isolated on qa/v48-live-verification; no gameplay code or production settings changed.

## V47 — Neutral territories and map navigation (2026-12-14)
- New modern campaigns have exactly six ordinary sites per neutral region: 2–4 civilian settlements with the existing 1800 total population allocation and 6 minus settlement count mines/harbors/forests. One separate barbarian camp per region (seven named sites total). Resource selection prefers existing varied types; inland shortages use mine or forest sites. Forests provide no direct income; player realm layouts unchanged. Resource defenders start at exactly 20, are stationary, do not recruit and do not redeploy after defeat. Neutral civilian garrison remains 10% of population; camp starts at 50 warriors and zero civilians, recruits 3/hour and retains its raid schedule. Existing saved layout is preserved; new settings apply to new campaigns.
- Distinct visible red camp markers; red bare-chested axe warrior artwork for camps and raid armies, gray version of the same artwork for neutral mine/harbor/forest defenders. Regular infantry art unchanged. Captured resource sites use their player owner's normal troop artwork.
- Scrollable ocean margins on all four sides at every zoom in both map layouts; focus and fit center using actual stage geometry. No map-art change.
- V47 browser assets and multiplayer economyVersion=47. Generator verified against 90 seeded scenarios (810 neutral region checks); browser JS syntax checked. Actual live browser/deployment not independently verified.
 
## Current rules — V46 Royal Council (2026-12-14)
V46 supersedes all earlier council, research, trade and detection values below. V45 building economy and territory remain unchanged.
- Five specialists: Warmaster (Marshal) +20% troop strength (attacking/defending); Lord Treasurer +10% total gold income; Royal Steward +20% total food production (no direct population bonus); Loremaster +25% total knowledge income; Spymaster +40% detection window. Provisioner removed. Two assignable courtiers; three possible Ambassador slots, distinct foreign partners. Ruler unchanged.
- Appointment locks: a newly occupied seat cannot be vacated, overwritten or its advisor moved for 24 campaign hours (real hours in multiplayer). An ambassador's destination also cannot change while locked; changing an active ambassador's partner after expiry starts a fresh lock. Empty seats can be filled immediately by free advisors. Locks persist in council.locks as absolute campaign timestamps; server enforces commands, Test Mode uses same shared helpers, UI shows remaining time. Older appointments without timestamps are unlocked, and an old Provisioner is freed on load. Existing resources, settlements, research levels and saves are preserved.
- Gold = (tax + mines/harbors + Trade Posts + ambassador trade) × 1.10^Economy × (1.10 if Treasurer); food = (50 + pastures + Granaries) × 1.10^Provisioning × (1.20 if Royal Steward). Growth still uses food coverage and 5% base daily growth, rounded per settlement; no Steward population budget. Knowledge = Academy output × (1.25 if Loremaster). No upkeep.
- Ambassador trade per active seat: floor(1.25 × sqrt(own trade score × partner trade score)); each trade score is sum of squares of owned settlement tiers (1, 4, 9, 16, 25). Starting tiers 3/2/2 → score 17 each → 21 gold/h; 3 metropolises each → score 75 → 93 gold/h. Adding a tier-2 town to each equal kingdom adds exactly 5 gold/h. Eligible foreign partners retain prior rules.
- Base warning 6h; Spymaster gives 8.4h (8h24m) before Intelligence; multiply by 1.10^Intelligence level. Existing detected orders remain known.
- Innovation upgrade cost floor(100 × (current level + 1) × 1.17^current level); levels 1–6 cost 100, 234, 410, 640, 936, 1315. New games start with 100 knowledge; existing balances are not credited/reset. Research bonuses unchanged.
- V46 economyVersion=46 and cache-busted browser assets, world schema unchanged. All four repository regression suites executed in isolated JavaScript module/assertion adapter and passed, including V46 lock boundary, saved lock, reassignment, bonuses, research curve, starting knowledge, trade and intelligence timing. Browser JS syntax checked; native Node, actual browser and deployment not yet verified by these tests.

## Quick answers — V45 (historical council/detection values superseded by V46) building economy and territory (2026-12-14)
- One economy tick = one real-world hour. Four buildings: Barracks +5 footmen/h, Academy +10 innovation points/h, Granary +50 food/h, Trade Post +10 gold/h per level. Total base output = level × rate. No upkeep. Level zero produces zero. Spies' Guild retired: existing levels no longer contribute detection; pending guild builds do not complete or refund gold. Detection = base 4h × (1 + Spymaster bonus if assigned) × 1.10^Intelligence level.
- Cost per upgrade = 300 + 51 × (target level − 1)² gold, time = 300 + 51 × (target level − 1)² minutes. Level 1 = 300 gold/5h; level 2 = 351 gold/5h51m; level 3 = 504 gold/8h24m. Cap unchanged at settlement tier + 1. Both server engines and local Test Mode use the new rates.
- Settlement and map construction cards use the same resource icons as city output; compare current vs next level with one-time cost and time, no upkeep row.
- Fresh modern realm: base food production 400/h, demand 500/h, coverage 80%, daily population growth 4% (200 total at 5000 citizens before bonuses). V44 seed settings and existing layout/ownership are preserved. Rates apply to existing worlds too.
- After modern capture, shared capturePlan additionally absorbs empty hostile land entirely enclosed by the captor's territory. Uncaptured named sites, occupied land and components open to the coast/map boundary are not auto-absorbed by the enclosure step. Existing adjacent-land/corridor behavior remains.
- V45 UI and cache-busted scripts, matching economyVersion=45 on worker and browser; old clients must refresh. World schema stays version 2 (legacy 1), settlementVersion 43, mapVersion 2 and syncVersion 1. No reset.
- Verification: executed four repository regression suites through an isolated JavaScript module/assertion adapter (not native Node). All passed, including level 1–6 outputs/costs/timing, no upkeep, retired guild, V44 dynamic settlement seeds, synchronization/detection, warfare and lobby. Added passing focused enclosure checks. Browser game/client syntax checked; real browser, native Node, Worker integration and live deploy not independently verified at time of writing.

## Architecture and file map
- index.html: browser entry, menu, persistent game shell, toolbar, drawer and Chronicle. styles.css: base styles plus versioned overrides; last matching scoped rules win. game.js: browser rendering, local Test Mode simulation, rules editor, map interactions and multiplayer projection adapter. No root package.json found.
- map-v36.js: shared map, defaults and graph functions exposed as globalThis.KingdomsV36. multiplayer/world-v36.mjs imports it; world-v30.mjs is legacy data. New worlds use version 2; worker selects engine-v36.mjs for version 2 and engine.mjs otherwise. UI release V37.3 is not a world schema version.
- multiplayer/worker.mjs: Cloudflare Worker and Campaign Durable Object, lobby registry, authenticated commands, authoritative storage and event alarms. multiplayer/lobby.mjs: lobby validation. multiplayer/sync.mjs: ProjectionCache, diffProjection and mergeProjection, sparse list updates for orders/reports/worldEvents. multiplayer-client.js: menu/lobby, authenticated client commands, polling, delta merging and reconnect. savegames.js: local TestSaves. Do not mix local test saves with authoritative multiplayer worlds.
- Three playable realms sol/alder/frost. V36 graph has 912 hexes, 912 sites, 12 regions. Ownership is live state, not baked into artwork. Each player starts with 13 named sites including 3 border watchtowers. Named locations can hold troops; open land cannot be a player attack/transfer endpoint.

## Simulation and economy (V43 historical baseline; V46 supersedes council, research, detection and trade values; V45 quick answers above supersede building rates, upkeep, construction costs, detection and food example)
H=3,600,000 ms; economy ticks hourly. advance(w,now,limit=500) processes due ticks, order arrivals, raid slots and detection events. Server owns time and random state (xorshift32). Gold floors at zero; innovations accumulate. Food is a production/demand comparison, never a stored or consumed resource; food compatibility field is zero. Timber is removed as a resource.
- Settlement tiers: Village 0–999, Town 1000–1999, City 2000–4999, Great City 5000–9999, Metropolis >=10000; fortification 1–5. Building cap = tier+1 (2–6), not the retained unused maxBuildingLevel=5 rule. Total size = sum of owned town tiers.
- Gold/h = (population × .01 + 20 if treasurer + 5 per standard mine/harbor + 20 per rich mine + trade post output + ambassador trade) × 1.10^economy level. Net subtracts unchanged upkeep. Trade per occupied ambassador = floor(3 × sqrt(own total size × partner total size)); distinct foreign partners.
- Food production/h = (50 + 50 if provisioner + 100 per pasture + granary output) × 1.10^provisioning level. Demand = population × .1 (not rounded); troops have zero demand. No stock or subtraction. Coverage = max(0,production)/demand when demand positive, else 1.
- Population grows at first hourly tick at/after each 24-hour anniversary of campaign start, not at civil midnight and not every hour. Shared growthByTown: daily rate = max(0,.05 + 24 × stewardBudget / totalPopulation) × coverage (zero budget term if no population); server stewardBudget=floor(5 if steward). Each settlement gain = max(1,ceil(population × rate − 1e-9)) if product positive, else zero. Solo uses editable rules and council budget without explicit floor. No negative growth from a deficit. Example fresh modern realm: production 550, demand 500, rate 5.5%, daily gains 138+83+55=276.
- V44 new realms start with 5000 citizens (2500/1500/1000; editable), and 400 troops (250 capital + 50 per each of three towers; zero elsewhere). Neutral regions have 2–4 civilian settlements selected at creation and 1800 total citizens. See V44 section below. Neutral daily growth is ceil(pop × .05 × .9), with positive minimum/epsilon rule, until captured; captured settlements use player economy. Pre-V44 worlds retain their original layout and seeding.
- Buildings: barracks 5 recruits/h, academy 8 innovation/h, granary 100 food/h, spies guild .5 detection hours, trade post 5 gold/h at level 1. Upkeep per level respectively 4,5,3,4,3 gold/h. Total output at level L = sum for i=1..L of base/(1+.17×(i−1)^2), rounded per increment except spies. Upgrades cost 300 gold only; time max(1,round(300+51×(target level−1)^2)) minutes; tier+1 cap; one active construction per town. Recruitment uses fractional carry hourly.
- Research costs floor(40 × (current level+1) × 1.17^current level) innovation points (V43.1; first upgrade unchanged, subsequent upgrades rise progressively). V43.3: every innovation multiplies its affected positive base by 1.10 per level (compounds). Warfare multiplies troop strength including marshal; Economy gross gold before upkeep; Provisioning total food production; Intelligence total detection including guilds and Spymaster; Logistics multiplies army speed by 1.10^level (travel time divided by this factor), with modern movement range fixed at 10 hexes. Existing orders retain their scheduled arrival; newly dispatched player orders and returns use current speed. Neutral raids are unaffected. Prosperity research is retired; existing levels have no effect and are not refunded. Base population growth, food coverage and Steward remain. Fortification, upkeep, food demand, academy output and recruitment are not directly changed. Zero underlying output stays zero. Marshal adds .2 strength before Warfare; spymaster multiplies detection by 1.2. Test Mode has one editable researchBonus rate, default .10; older flat modifiers are retired. Council roles marshal, treasurer, steward, provisioner, loremaster, spymaster, amb1–3; two assignable followers aldric/elara, each occupies at most one seat.
- Start gold 3220, innovations 0; granary 1 each player town, capital barracks/academy 1. Modern each realm has two rich mines and two pastures. See createWorld for garrisons. Solo rivals have simplified economy without full research/council simulation; multiplayer unclaimed realms receive ordinary economic growth without autonomous player orders.

## Movement, territory, combat and intelligence
- V36 topology with V43.3+ logistics: fixed 10-hex range; research multiplies speed by 1.10^level. Shared paths() breadth-first traversal with sorted neighbors, shortest number of hexes, no water traversal. Expedition endpoints must be distinct named locations, source owned; attack target hostile, transfer friendly. Route can cross hostile territory in modern expedition routing; do not impose legacy frontier restriction. Travel per entered hex = max(.25,2+road modifier+terrain modifier+sum custom hours); default modifiers zero. Duration sum of legs. Troops deducted at dispatch; arrivals resolve at order end.
- capturePlan: capture target and adjacent open land plus open-land corridor toward owned capital, or nearest reachable owned town (ties by ID). Traversal allows open land, own sites and target, not other hostile named sites. If no corridor exists, target/adjacent land still captured. Newly claimed open land troops reset to zero; survivors garrison target. Losing defenders retreat to nearby friendly named site (prefer town), then nearest friendly named site or player reserve. Revalidate affected orders after capture.
- Effective attacker A = troops × ((1.10^warfare level) × (1+.2 if marshal)); neutral multiplier 1. D = defender troops × multiplier +10 + town fortification. Win probability A^1.25/(A^1.25+D^1.25). Random draw decides result. Casualty low = clamp(base+pressureCoefficient×opponentPower/(ownPower+opponentPower),0,.85); high=clamp(low+spread,low,.85). Winner parameters .05,.28,.14; loser .32,.35,.18. Round n×bounds, cap at n−1; sample integer uniformly inclusive. No loss when n or opponent power <=0. Failed attack survivors return. Raid never captures; successful raid against player loots min(available gold,floor(survivors×2)); survivors return.
- V44 camps have no civilians, start with 50 warriors and recruit 3/h; raid once per campaign-day interval at random hour, sending floor(available warriors/3), if an eligible bordering player target exists. Captured camps no longer recruit or launch original-owner raids. Legacy worlds without seedSettings retain old camp logic (200 population, 60 warriors, 10 population/h and 2.5 recruits/h at creation).
- Detection hours = max(0,(4+sum spies outputs)×(1+.2 if spymaster)×1.10^intelligence level). Server detection events and view() control hostile visibility; projected enemy route starts at detection, not original departure. Keep private garrisons and orders out of other players' projections. Public capture news separate from private reports. Private report history capped at 200.

## Persistence, synchronization and deployment
Test Mode has local saves/import/export and editable rules/formulas; game.js uses arithmetic-only parser, fallback defaults, local storage keys solgard-v15 and solgard-rules-v15. Solo formulas may diverge from frozen server defaults; verify both implementations when changing mechanics. Legacy map uses older topology and frontier routing; no automatic topology migration of existing worlds. V40–43 do migrate economic fields and promoted settlements: timber added once to gold and removed (including report deltas), old rule costs and starting stocks merged, forests converted to rich mines, food reset to zero, old default tiers/population rules updated, settlementVersion=43 prevents repeated promotion and server revision increments. Existing populations are not doubled. Client sends economyVersion=43, mapVersion=2, syncVersion=1. Verify old saves and protocol mismatch behavior. Multiplayer commands BUILD, RESEARCH, COUNCIL, PARTNER, ATTACK, TRANSFER validate ownership/resources and processed time. Worker uses versioned engines, authenticated lobby/campaign access, retry-safe commands and persistent events. Five-digit invitation codes expire after 24h; host may start with 1–3 claimed kingdoms. Never document tokens or actual player sessions.
Deployment target: Cloudflare Worker kingdoms, https://kingdoms.swkraths89.workers.dev. Worker serves approved static assets; Durable Object binding CAMPAIGNS. multiplayer/README.md specifies Workers Builds root multiplayer, production branch main, deploy command npx wrangler deploy, no custom build command, GAMEPLAY_ENABLED=true. Actual Wrangler config and deployed health not verified. Current source health advertises version/economyVersion 43, syncVersion 1, mapVersion 2. No deployment performed by this handover.

## UI and synchronization
V43 retains V37 map-first default; classic toggle persists in kingdoms-layout, Chronicle state in kingdoms-chronicle. Map host remains mounted across drawer changes; mapPaintKey controls repaint. World Map closes drawer. V37.4 compacts Council; V37.5 caches HUD, updates garrison layer without full map rebuild, pauses hidden-tab polling. V37.6 routine polling 900000 ms for both normal and hostile movement (four per player/hour); earlier wakeups for known order completions/hourly ticks, immediate own commands and foreground reconnect remain. Server detection is independent of polling; new movement can appear up to ~15 minutes late plus latency.
V37.7 desktop map and toolbar width 90%, extra zoom-out, Fit and cursor anchor. V38/38.1 compact Kingdom resources with Visit, nonempty Army rows, explicit army selection → destination highlights → travel/odds preview → Confirm/Cancel. Neutral grey and player-colored uniforms; illustrated site art; intelligence Go to and route estimate with hidden-strength caveat. Desktop ocean uses mirrored crop of original map. Classic retains overview map. V39 full-page Test Mode Admin, applied/default resource-flow model. V40 five-resource HUD and gold-only construction; V41–43 daily population panel and revised seeding. Current index stylesheet cache v41; UI V43. Keep layout state separate from simulation.
## Testing and next steps
Run from repository root: node multiplayer/engine.test.mjs; node multiplayer/warfare-v36.test.mjs; node multiplayer/lobby.test.mjs; node multiplayer/sync.test.mjs; node --check game.js; node --check multiplayer/engine-v36.mjs. Engine tests inspected: legacy/modern starts, food coverage, hourly versus daily growth, tier building caps, neutral growth, conquest handoff, progression milestones, deterministic replay and privacy. Test source is not proof of passing execution. No full Node suite or live browser run in this handover. V38.1 doc records earlier mocked UI checks. Verify V43 deployment, migrated saves and client/server compatibility, browser rendering, multiplayer reconnect/delta sync, population boundary for non-hour-aligned start, balance as food coverage falls, and old docs that still describe timber/food stock. 
## Base map defaults / legacy seed dictionary (evaluated V43 map-v36.js)
The following is the underlying V43 map rule dictionary retained for backward compatibility. V44 campaignSeedFields override starting values for new games; do not mistake these legacy seed keys for the new-game defaults. Some keys remain unused (notably maxBuildingLevel). 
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

## V44 — campaign initialization (historical; V45 protocol/version above supersedes V44 release markers), Admin and beta accounts (2026-12-14)
### New campaign configuration
Source: map-v36.js campaignSeedFields, validateCampaignSettings, campaignLayout, campaignPopulationAllocation; multiplayer/engine-v36.mjs createWorld; game.js initial.
| Field | Default | Meaning |
|---|---:|---|
| startPopulation | 5000 | Total per player kingdom |
| neutralPopulation | 1800 | Civilian total per neutral region |
| neutralSettlementsMin / Max | 2 / 4 | Inclusive random count |
| neutralPopulationVariation | .15 | Independent multiplicative weight variation ±15% |
| neutralGarrisonRate | .10 | Round population × fraction at each town |
| capitalTroops | 250 | Player capital |
| towerTroops | 50 | Per player watchtower |
| otherTownTroops | 0 | Per non-capital player town |
| barbWarriors | 50 | Per existing neutral camp; no civilian population |
| barbRecruitHourly | 3 | Fixed independent of barracks |
| raidInterval | 24 | Campaign hours per raid window |
| raidFraction | 1/3 | Floor available troops × fraction |
| seedSiteDefense | 35 | Existing neutral resource-site defenders |
Three allocation curves: 2 → weights 1200/600; 3 → 900/600/300; 4 → 750/500/350/200. Perturb each weight by 1+variation×(2u−1), reserve one citizen per town, scale remaining citizens to normalized weights, floor, distribute remainder by largest fractional parts, sort descending. No lost population. Keep larger base towns; demote excess town IDs to land or promote selected suitable land IDs, far from existing towns, to named villages. All site/hex IDs remain stable. Nine pre-existing barbarian camps are at neutral border sites (one per region), not additional civilian settlements. Default neutral military total varies with resource-site count and rounding; do not say exactly 180 civilian troops in every region. Camps send a party only if warriors and an eligible border route exist. Raid slots are selected in the 1–24 hourly positions of each campaign-relative day; next slot lies in the following interval. Solo disables the old scripted demonstration raid for new V44 worlds.
### Persistence and interfaces
Campaign world persists seedSettings and layout patches (type/name only); both included in player projection. Engine temporarily applies patches for synchronous calls, then restores base site definitions in finally; do not hold mutated map across await. Browser applies layout on entering multiplayer, restoring Test Mode or generating a new local game; old worlds without layout use base map. Current source has world version 2, settlementVersion 43, protocol economyVersion 43/mapVersion 2/syncVersion 1; V44 is UI release, not protocol bump.
GET /api/admin/settings reads validated defaults; POST saves them in registry Durable Object SQLite campaign_settings singleton. Server snapshots configuration when host starts lobby (not when lobby created). Existing worlds retain their snapshots. Main menu Admin loads server settings, supports restore-defaults draft and explicit Save settings. New Test Mode fetches server settings, falling back to local cached/default values if offline. Local legacy Admin remains a separate editable simulation lab; in-game campaign seed summary is read-only and links to main menu. Optional ADMIN_KEY enforces POST authorization if configured; without it any permitted origin/client can change global beta defaults — harden before public launch. No actual admin key is recorded. Current implementation covers the new seeding parameters, not all historical game-formula edits server-side.
### Account/session and campaign lifecycle
PR #1 merged 9bf1c52c: username-only beta identity, no email/password, deliberate impersonation risk accepted by owner for testing. Normalized username pattern 3–32 lowercase letters/digits/underscore/hyphen; account session records are retrieved across devices; keep campaign tokens private. Browser client uses kingdoms-beta-username-v1 and kingdoms-beta-account-cache-v1. Max four server-wide campaigns, lobbies included; registry reserve/release tracks slots. Host-only permanent deletion; legacy worlds may undercount until tracked. Existing account/session API code is the source of truth for exact transport. Do not assume production-grade authentication. Legacy Test Mode saves stay local.
### V44 testing/deployment status
PR #2 merged 29afcd0. Executed JS harness over 100 generated worlds: correct player/neutral population totals, 400 player troops, 2/3/4 counts, rounded town garrisons, 50 camp troops, hourly recruitment +3, daily next-slot bounds, custom settings and layout isolation; client/worker syntax checked. These are not full Node regression suite or real-browser/Cloudflare integration tests. Old test fixtures expecting 1500/three neutral towns and old army seeds may need updating. Worker settings API persistence/auth, cross-device sessions, import/export, actual rendering, Cloudflare build/health remain to verify. Source health still advertises 43; UI main menu should display V44 · Campaign settings. Live URL https://kingdoms.swkraths89.workers.dev. Do not claim a deploy until checked.
