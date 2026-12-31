# Operating Kingdoms from a fresh session

## Seven-player atlas — owner-approved development registration, 31 December 2026
The owner approved incorporating the reviewed seven-player map and requested a white-and-gold recolor of the same Ancient City illustration. Map version 32 is now registered for next-1 on kingdoms-next, selectable in Test Mode, the draft editor and new preview multiplayer lobbies with NEXT_PREVIEW. Main, all prior map identities/artwork, and current campaigns are untouched; this is not production release authorization for the entire patch or the rejected V93 maps. The 4096×3072 terrain artwork is byte-identical to qa/next/seven/seven.webp; only the separate 400×400 transparent city asset is recolored, enlarged and labeled. It remains at the fixed center with 2 VP/hour; capitals grant 1 VP/hour under next-1. All 135 automated tests passed, including three dedicated version-32 tests (rechecked after asset creation), all 34 layouts per map in qa/next/grid.mjs passed, with 45h adjacent capital routes, 52.5h direct and staged city travel for all seven kingdoms, 0h shared-Circle disparity and max 2.5h direct/1h staged town disparity. Desktop and mobile SVGs rendered using a mocked DOM; actual browser/hosted multiplayer visual QA remains pending. Seven previously documented coastline artwork flags are unchanged; no geography was moved to fit art. Use registered assets rather than the historical temporary preview builder. For future maps the geography-first workflow and separate approval gates remain binding.


**Owner correction (30 December 2026):** V93 artwork was rejected. Do not deploy it or treat all packages as accepted. Return to the approved five-player geography and follow the two-stage grid and artwork approvals in MAP-CREATION-STANDARD.md. Do not generate additional artwork until the data-only plan is approved.

## Before changing anything

1. Read AGENTS.md, DEVELOPER-HANDOVER.md, the latest files under docs/daily and the current task. For map work read MAP-CREATION-STANDARD.md and the V93/V92 handover entries. Check the actual code and tests before answering rules questions. Separate simulation defaults, user-provided evidence and live readings.
2. Use the connected GitHub integration to read hotfuss-ops/kingdoms. Fetch both branch heads and compare them. Work on kingdoms-next for new rules. Production is main. This preview started from V81 at b5917c11c08c31bfceb966b9afd956e359ff962f with the isolation policy from 3e708e4acdf5c275ec1d1c2dd13de9aeff37e35b. Keep later main fixes when reconciling.
3. For an atomic Git update, fetch the branch tree, read each target at that head, create UTF-8 blobs, create a tree based on that tree, create a commit with the observed parent and fast-forward only the intended branch using the expected old SHA. Re-read on a conflict. For a merge review the entire diff, workflow triggers and deployment configuration first. Never force-push or merge this preview to main as a shortcut.
4. Work with local generated campaigns. Do not fetch production players' tokens, edit active worlds, run cleanup, change public settings or use a saved user identity as a test login.

## Access and boundaries

| Service | How to connect | Access needed and verification |
|---|---|---|
| GitHub | The owner's GitHub app installation with access to this private repository. Use its authenticated connector. | Contents read for inspection, write for branch commits, workflow write to change Actions definitions, Actions read for logs and artifacts, PR write only for an authorized release. The connected user reported repository admin during this audit. App grants are separate. A future session must verify its own grants. |
| GitHub Actions | Next isolated preview workflow on branch push. | Read-only contents permission, checkout without persisted credentials. It runs Chromium and a local Worker without deployment secrets. Read job steps, logs and next-screens. An upload or green checkout alone proves nothing about gameplay. |
| GitHub Pages | Production mirror at https://hotfuss-ops.github.io/kingdoms/ | Read-only browser verification after an authorized release. Hosting settings require an authorized owner. Do not change the Pages source to this branch. |
| Cloudflare | Local Wrangler needs no production password. The owner connects the production GitHub integration in Workers Builds. | Production uses Worker kingdoms, branch main, root multiplayer, command `npx wrangler deploy` in that production root. For authorized administration, use the owner's Cloudflare session with access to the correct account and Worker. Inspect the Worker, binding and Builds settings before acting. Direct deployment requires the owner's scoped Workers Scripts edit access or approved OAuth session. Production secret values and dashboard grants were not inspected here. |
| Supabase | No Kingdoms server connection is present in this repository. | No project, password, SQL migration or service-role key is needed. The authoritative database is SQLite inside Cloudflare Durable Objects. Do not reuse credentials from another game. |

Passwords, personal access tokens, session tokens, deployment tokens and secret values belong in the owner's password manager or the provider's secret store. Never paste them into Git, screenshots, workflow logs, prompts or this handbook. If disconnected, ask the owner to reconnect the appropriate integration. Never invent or reset credentials. The optional Worker secret `ADMIN_KEY` guards POST /api/admin/settings **only if configured**. Verify presence with the owner before public release. The preview does not require this endpoint for testing. Do not place that key in browser code.

Beta account sync is username-based, without email or password. Anyone who knows a username may impersonate it. The browser derives account credentials from that name and encrypts synced campaign sessions. That does not provide strong identity verification. Player campaign API requests use a randomly issued bearer session, whose hash the Worker checks against membership. Host privileges are campaign-specific. Never confuse the display name, account username and repository administrator. Require proper authentication before opening beyond the trusted group.

## Where the game runs

- index.html loads the classic atlas and helpers before next-rules.js, next-maps.js and next-ui.js. game.js owns rendering, Test Mode and the multiplayer display. multiplayer-client.js handles accounts, lobby, tokens, patch dismissal and sync. The preview uses same-origin requests, including settings. Use a fresh browser profile on a dedicated local port so classic Test Mode data stays separate.
- multiplayer/worker.mjs routes /api requests to CAMPAIGNS. Registry objects hold reservations, the four-slot cap, directory, invites and campaign settings. Account objects store encrypted sessions and the dismissal watermark. Each campaign object owns the lobby, world, commands, suggestions, opaque projection IDs and lifecycle state. The Worker serves allowlisted assets via ASSETS. Check .assetsignore on every client addition.
- A host creates a lobby, users claim kingdoms and the host starts. Creation stores next-1 only for preview maps with NEXT_PREVIEW enabled. Start reads the saved lobby ruleset. An absent identifier means classic. Version 1 worlds use engine.mjs. Version 2 worlds use engine-v36.mjs and their saved map. Map version, ruleset, client patch number and API economy version serve different purposes. V93 creates new lobbies with illustrated map IDs 28–31; 20–27 remain immutable and loadable. The illustrated V93 editions retain V92 topology and gameplay. Package 11 adds native art assets and the Ancient City image; visual approval and production release are separate. The planning scripts qa/next/rebalance.py and qa/next/stage-balance.py operate on draft candidates; never overwrite a published layout. The strict qa/next/grid.mjs test includes 34 draws per map and separately reports direct and staged travel.
- The authoritative world is a single JSON state in the campaign's SQLite world row. No SQL backfill is required. Next saves include ruleset, militaryHistory and nextSample. Eligible army orders carry undoUntil. Battle records store review values captured before losses. Site geometry and Ancient City identity come from the immutable atlas. Preserve the map module for every published version. Never reseed an existing game.
- Server time drives catch-up and hourly economy. Actions advance the world first, check member permissions and command IDs in a transaction, apply to a draft and persist on success. A retry must reuse the command ID and payload. The per-kingdom ProjectionCache resolves opaque order IDs against persisted projection_ids after cold starts. Never accept raw internal order IDs or expose private enemy state. The client polls normally every 15 minutes, also after commands and at scheduled events. Test Mode has local saves and its own event loop. Simulation uses a disposable copy.
- The command table deduplicates requests. It is not a general replay log. Military history stores 19 four-hour observations per campaign, each with troops, cumulative player kills and cumulative player losses per realm. The latest live values come from globalStats and warStats. There is no retroactive series or daily population archive.

## Reproduce and verify

Use Node 24 at the repo root. Match the CI installation of Wrangler and Playwright in a disposable checkout. A separate local persistence directory is essential when testing multiple builds.

```sh
npm install --no-save --no-package-lock wrangler playwright
npx playwright install chromium
node --check game.js
node --check multiplayer-client.js
node --test multiplayer/*.test.mjs qa/*.test.mjs qa/next/*.test.mjs
node qa/next/grid.mjs
sha256sum -c assets/SHA256SUMS
npx wrangler dev --config multiplayer/wrangler.jsonc --local --ip 127.0.0.1 --port 8787 --persist-to /tmp/kingdoms-next-only
```

In another terminal, create qa-screenshots and run `node qa/next/browser.mjs`. Its target is loopback only. Temporary lobbies must have temporary true and deletion in finally. Inspect both viewports. Check /api/health locally for newMapVersions [28,29,30,32,31] and stableProjectionOrderIdsVersion 1. Use the isolated workflow when local Chromium is unavailable. Reopen classic and next worlds, compare pending orders, research, VP and economy, test restart, and verify chart and report data.

## Release and recovery

This is a development branch. No deployment is authorized. The preview config uses kingdoms-next-preview, workers_dev disabled and NEXT_PREVIEW enabled. **Do not copy the preview Wrangler file or same-origin-only client settings over production.** A future release needs explicit approval, final art approval, a reviewed production configuration, versioned static assets and the next unused patch number. Keep old campaign branches reachable by saved ruleset. Classic lobbies must still start as classic. Verify the default for new lobbies separately.

Before an authorized rollout, record the last known working commit, deployment IDs and owner-approved backup/recovery procedure. Check provider access to recover persisted data independently of a code rollback. Do not assume a database backup exists. On a regression disable new creation for the affected ruleset, retain a reader for every saved generation and correct forward or restore a compatible Worker and matching client. Never roll back past a required map reader. Do not clear storage or reinitialize a campaign. Verify public /api/health and byte comparisons of all changed assets on both hosts. Document exactly which commit, tests, environments and live observations were verified.
