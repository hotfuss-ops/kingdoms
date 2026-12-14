# Kingdoms of the Shattered Realm

Persistent multiplayer medieval fantasy strategy game, with local Test Mode.

## Review branch: V56 (production remains V55) (2026-12-14)

- Production: https://kingdoms.swkraths89.workers.dev/
- Alternate frontend: https://hotfuss-ops.github.io/kingdoms/
- [V56 stabilization scope, tests and rollback](docs/STABILIZATION-V56.md).
- Authoritative reference: [developer handbook](docs/DEVELOPER-HANDOVER.md).
- [V54 multiplayer technical and presentation audit](docs/MULTIPLAYER-AUDIT-V54.md) contains the technical baseline, test evidence, architecture, findings, and prioritized backlog. V55 applies the visual standards in AGENTS.md; economy protocol remains V54.
- [Multiplayer operation and deployment](multiplayer/README.md).

Three players claim separate kingdoms. A SQLite-backed Cloudflare Durable Object per campaign handles orders, economy, battles, intelligence, persistence and scheduled events. Local Test Mode is separate and never controls a live world. Username-based account recovery is for trusted beta users only; see audit before public exposure.

## Development

Read [AGENTS.md](AGENTS.md) and the handbook first. Run `node --test multiplayer/*.test.mjs`, `node --check game.js`, `node --check multiplayer-client.js` and `sha256sum -c assets/SHA256SUMS`. For isolated multiplayer use Wrangler (`npx wrangler dev --config multiplayer/wrangler.jsonc --local` from repository root). Browser API routing currently points at the production Worker for other origins; explicitly intercept/configure test API calls to the local Worker before testing multiplayer. Never create or delete production campaigns for QA.

## Project structure

- index.html, styles.css, game.js: browser UI and local simulation.
- map-v36.js: shared map, seeded layouts, rule helpers and migration utilities.
- multiplayer-client.js: account/lobby, command and synchronization transport.
- multiplayer/: Worker, campaign engine, legacy engine, projection cache and tests.
- savegames.js: local Test Mode save validation and persistence.
- assets/: approved original artwork; preserve checksums.

Keep the map, settlement icons, existing campaign layouts and balances unchanged unless the owner explicitly requests changes. Do not delete compatibility code before testing old saves. Distinguish merged code from verified live release.
