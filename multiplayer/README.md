# Kingdoms multiplayer — V56 stabilization review branch

For current mechanics and historical changes see [developer handbook](../docs/DEVELOPER-HANDOVER.md). For architecture, measured payload sizes, security/maintenance findings and backlog see [V54 multiplayer audit](../docs/MULTIPLAYER-AUDIT-V54.md). Historical versions remain in Git and handbook; previous V36/V37 descriptions are superseded.

## Deployment and use

Worker serves UI and API: https://kingdoms.swkraths89.workers.dev/. Pages mirror: https://hotfuss-ops.github.io/kingdoms/. Cloudflare Workers Builds: repository hotfuss-ops/kingdoms, production branch main, root multiplayer, deploy command `npx wrangler deploy`. Wrangler binds a SQLite-backed Durable Object and static assets; .assetsignore whitelists browser files and artwork. No additional database or Zero Trust service required for the trusted-group beta.

V56 branch GET /api/health: version=56, economyVersion=56, mapVersion=2, syncVersion=1, lobby/gameplay=true, maxCampaigns=4. Both production endpoints were read-only verified V54 on 2026-12-14; V55 is production; V56 isolated tests passed, not deployed. See [stabilization notes](../docs/STABILIZATION-V56.md). This is not proof of new live campaign creation; isolated Worker/three-browser QA passed.

Create a lobby, share its five-digit code (24h) or invitation URL, claim distinct kingdoms, host starts with 1–3 players. No late join. Existing unclaimed realms remain passive with ordinary economy. Continue reconnects saved sessions; host deletion is irreversible. Four total campaigns globally. Never bypass cap or delete a production campaign during testing.

**Security boundary:** username-based account keys are deterministically derived from the username; encrypted session records are not secure account authentication against someone who knows the username. This is a trusted beta, not a public release. Server checks session tokens and command ownership. Admin settings POST currently requires a key only when ADMIN_KEY is configured. Verify production configuration and fail-closed design before opening the game to strangers. See audit MP-01/02.

## State and synchronization

Campaign DO persists lobby, world, commands and deletion tombstone. Alarms and read catch-up advance events offline; commands are validated and deduplicated by player and command ID. The browser does not run authoritative simulation. Each player's private projection includes own treasury/research/council/buildings/troops/orders/reports, public territory/population/neutral defenders and permitted intelligence. Never broadcast raw world or global revision. Per-realm opaque tokens/IDs, four historical snapshots, unchanged/delta/full responses; cold restart falls back to full.

Foreground routine live polls every 15 minutes, with earlier known-order/tick wakeups, immediate own command synchronization, 5-second lobby polling, visibility resume and backoff. Newly detected attacks can appear late; proposed targeted push/adaptive polling is not implemented. Hidden tabs pause polls. Existing v1 worlds use legacy engine; modern v2 layouts are persisted. Economic rules come from current engine code rather than entirely frozen historical per-campaign rules. Preserve layouts, balances and orders when migrating.

New V54 worlds: 100 hexes per player, 3 settlements, 2 pastures, 3 watchtowers, 4 randomly distributed resource sites, 400 troops, 1000 gold and 100 innovation points. +30 gold/h, 400 food/h versus 500 demand, +200 population/day, +5 troops/h, +10 innovation/h initially. Capital Trade Post/Barracks/Academy/Granary level 1; other towns Granary level 1. No population tax, timber or food stock, rich-mine premium, Economy or Prosperity innovation. Logistics +5% speed/level, range fixed 10. See handbook for full formulas.

## Verification

Run `node --test multiplayer/*.test.mjs` at root. Audit workflow and [run 49359564789](https://github.com/hotfuss-ops/kingdoms/actions/runs/49359564789) verify native tests, isolated Worker, three independent Chromium sessions, privacy and retry. Browser API must target disposable Worker during local multiplayer tests; current non-production origins default to production API, so audit intercepts requests. No production state changes. Scope limitations, performance sample and screenshot artifact are documented in the audit.
