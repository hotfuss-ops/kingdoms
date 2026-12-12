# Kingdoms multiplayer — implementation plan and lobby foundation

## Status
Single authoritative GitHub repository. The current v30 website has a main menu and local named Test Mode saves. Multiplayer controls are marked pending until the server and engine are ready. This directory is a server-side component, not a second version of the game. The lobby API supports create, join, exclusive kingdom selection and returning-player sessions. The start endpoint deliberately returns ENGINE_PENDING until the complete realm-aware simulation is connected; never present this as playable multiplayer. No Cloudflare deployment has been performed.

## Recommended architecture
Use a Cloudflare Worker as the public API and one SQLite-backed Durable Object per campaign. Each instance holds the entire world, processes commands serially/transactionally, and schedules its next due event with an alarm. Existing GitHub Pages remains the static browser client. No extra Supabase or Railway service is required for this three-player prototype. A later same-origin deployment can serve the same frontend assets; no duplicated game engine or artwork.
References:
- https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/
- https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
- https://developers.cloudflare.com/durable-objects/api/alarms/
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

## Main menu and lobby
Host game -> create a campaign, share invitation link containing random game ID; join game -> paste link or code; rejoin -> restore authenticated session. Show existing map art and Solgard, Alderhold, Frostmere cards, marking each claimed seat and its player. Host alone starts once all three distinct kingdoms are selected (initial design assumption). No ticking during lobby. No demo marches or pre-seeded demo raid in multiplayer. Keep existing world seeding mechanics and rules. Host becomes ordinary player after start; closing browser must not pause game. Persist bearer token in browser for rejoin; consider accounts/recovery before public deployment. The invite is not a player's private token. Lobby has no ready toggle requirement. Add rate limits, invitation rotation or revocation and abuse protection before public use.

## Current code audit
game.js has a single localStorage state, world() based on browser Date.now plus offset, and a process() loop that runs in the browser. Economy, council, research, routes, battles, visibility and reports use hard-coded 'sol' perspective. tickBarbarians also implements a simplified foreign economy. The three starting realms already seed 3 towns, 2500 population, 2 forests. Do not copy three independent browser simulations; extract existing formulas, topology and seeding into shared modules, and rewrite ownership-dependent transitions to explicitly take a realm. Remove simplified foreign player tick and use one economic implementation for all three. Normalize troops/def (one garrison count regardless of player perspective), preserve neutral defenders/raids. Rules and game seed version frozen per campaign on start.

## Canonical persisted state
Campaign: id, phase, schemaVersion, rulesetVersion, world seed, startedAt, processedThrough, nextTickAt, revision, rules, deterministic random state or recorded outcomes.
Members: player ID, credential hash, realm, host flag (lobby only).
Kingdoms: resources, research, council, retreat reserve, private reports.
Sites: site ID, owner realm, population, garrison, building levels, recruitment carry. Shared map topology loaded from same version as browser.
Orders/events: unique ID, realm, kind, from/to, route, startAt, dueAt, payload; stable sequence tie-breaker.
Commands: member ID + unique client command ID (unique constraint), request hash, outcome, revision. Replays return previous outcome; reused ID with different content rejected.
Persist state and command outcomes atomically. Reconstruct from snapshot after restart; record event outcomes and sequence so retries never double-pay or re-roll combat.

## Simulation
On authenticated command, first process due events in chronological order through server time. Validate ownership, balances, routes, capacity, council limit, etc. Apply action and schedule completion; save resulting state and accepted/rejected result. Return realm-specific projection. All scheduled events use UTC server time. Schedule next due event (hourly tick, construction completion, arrival, detection, barbarian raid) rather than a constant one-second loop. Alarm processes due events and schedules earliest remaining event; retries must be idempotent and recover any missed ticks, including on cold start or reconnect. Persist next alarm with the transition or use repair/reconciliation to ensure no missed wakeup. Deterministic tie rule: hourly production first, then due construction/army/raid events in persisted sequence (retain existing hourly-first convention); write tests for ties. Hourly economy for all realms computed from same pre-tick world, then applied together. Building completion changes rates immediately; resources credited at next hourly tick. Exact construction durations unchanged. Simultaneous conflicting actions serialized by campaign, not browser timestamp. Ownership at execution checked again; construction/capture, transfer/return and simultaneous attacks need explicit outcomes and tests. Server resolves randomness once; client cannot submit outcomes. If many missed events, process bounded batches and schedule continuation before accepting gameplay commands.

## API contract (planned gameplay)
POST /api/games {name} creates lobby; POST /api/games/:id/join {name}; GET /api/games/:id with Bearer token; POST /api/games/:id/claim {kingdom}; POST /api/games/:id/start {} validates host and seats (currently engine gate).
Future POST /api/games/:id/actions {commandId,kind,payload}; authenticated realm inferred from token, never trust submitted player/realm/price/duration/outcome. E.g. {commandId:"uuid",kind:"BUILD",payload:{siteId:"sol0",building:"tradepost"}}.
Future GET /api/games/:id/view returns private player snapshot, public ownership, visible movements, serverNow, revision, nextTickAt and calculated income. Other realms' treasury, council, research, hidden orders and reports excluded server-side, not merely hidden via CSS. All player actions (build, attack, transfer, research, council, trade partner) converted to validated commands. Admin only read-only during live campaign; skip/reset/test raids unavailable. Browser countdowns and smooth map animation are visual only; no client tick or write access to canonical state.
For three players begin with authenticated HTTP action + conditional revision poll (e.g. 5–10 seconds during active browsing, back off in background). Add private WebSocket/hibernation notifications only if needed. Never send full authoritative world to clients. On reconnect fetch latest snapshot; ignore stale revision responses. No need for Redis, high-frequency network updates, or client-hosted game.

## Deployment and validation
From this directory run node lobby.test.mjs (Node 20+), then npx wrangler dev for integration testing and npx wrangler deploy after authorizing a Cloudflare account. Current origin restricts browser CORS to GitHub Pages; this is not authentication. Keep the public backend unadvertised until rate limiting/recovery and end-to-end game integration are complete. Never put API tokens in public repository. Set the actual Worker URL in client configuration after deployment. No credentials have been created or stored.
Acceptance gates before enabling start:
1. Three browsers create/join/claim, simultaneous claim conflict, host-only start, reconnect.
2. Identical seed rules for all three, different treasury and council, construction charges once and increases correct income after completion, other player unaffected.
3. Two player commands same instant, overspend/duplicate command rejected, no cross-realm ownership bypass.
4. Attacks resolve against correct defending realm, reports to both, fog of war excludes hidden data from responses.
5. Every player offline for multiple ticks, server restart, alarm retry, catch-up: no duplicate income/completion, exact world time.
6. All existing v29 map, council and Chronicle UI retained and player-relative. Desktop/mobile browser tests and deployment verified. Only then enable Start.

## V30 save and testing policy
- Test Mode is the existing solo simulation, with fast-forward, test raids, editable Admin and reset. The main menu opens before simulation starts. Local campaign time is frozen at the saved world timestamp when leaving for the menu or closing/reloading; resume reanchors the local clock without adding offline hours. Each named save includes state, rules, formulas and virtual time. Autosave on state changes, every 30 seconds, and on page exit; Save as creates an independent slot; JSON export/import is local Test Mode only. Existing v29 localStorage is copied once and retained.
- Multiplayer Continue means rejoin the persistent campaign using the saved game ID and private session. The server continuously persists its canonical world. No player can upload a local save into a multiplayer campaign, rewind it or restore a snapshot unilaterally. A future host-only archive/fork would require explicit separate rules and must not overwrite live progress.
- No fast-forward, future preview, reset, test invasion, or editable runtime rules in multiplayer. The multiplayer command API must reject them server-side; hiding the controls is insufficient. No speculative simulation is included in this patch.
- Host and Join are explicitly marked pending in the main menu. The server lobby code is present but undeployed, and the shared engine/start gate remains unchanged.
