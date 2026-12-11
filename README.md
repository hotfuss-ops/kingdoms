# Kingdoms of the Shattered Realm

Persistent multiplayer medieval fantasy strategy game (project goal).

## Current build: Version 22

A playable local single-player prototype of Solgard. Includes the 912-hex Concept 13 world, settlement management, resource production, marching armies, barbarian raids, intrigue, the Royal Chronicle and configurable game rules.

## Run locally

Clone the repository and run `python -m http.server 8000` from its root, then open http://localhost:8000. No build step or external dependencies are required.

## Project structure

- `index.html`: game interface.
- `styles.css`: visual styles.
- `game.js`: game logic, map data, UI rendering and local saves.
- `assets/`: approved Concept 13 map and five settlement icons.
- `assets/SHA256SUMS`: checksums of the approved artwork.

## Artwork protection

Keep the approved map and settlement icons unchanged unless explicitly requested. Run `sha256sum -c assets/SHA256SUMS` from the repository root to verify their integrity. Do not regenerate the map or modify binary image files during routine code updates.

## Hosting and multiplayer

Not yet deployed. Railway, the authoritative multiplayer backend, authentication and shared database are future work. The current build uses browser local storage and local time simulation; hosting the static files alone does not provide multiplayer. Local storage is scoped to the website origin, so saves from the standalone HTML do not automatically migrate.
