# Seven-player review • 31 December 2026

## Seven-player atlas — owner-approved development registration, 31 December 2026
The owner approved incorporating the reviewed seven-player map and requested a white-and-gold recolor of the same Ancient City illustration. Map version 32 is now registered for next-1 on kingdoms-next, selectable in Test Mode, the draft editor and new preview multiplayer lobbies with NEXT_PREVIEW. Main, all prior map identities/artwork, and current campaigns are untouched; this is not production release authorization for the entire patch or the rejected V93 maps. The 4096×3072 terrain artwork is byte-identical to qa/next/seven/seven.webp; only the separate 400×400 transparent city asset is recolored, enlarged and labeled. It remains at the fixed center with 2 VP/hour; capitals grant 1 VP/hour under next-1. All 135 automated tests passed, including three dedicated version-32 tests (rechecked after asset creation), all 34 layouts per map in qa/next/grid.mjs passed, with 45h adjacent capital routes, 52.5h direct and staged city travel for all seven kingdoms, 0h shared-Circle disparity and max 2.5h direct/1h staged town disparity. Desktop and mobile SVGs rendered using a mocked DOM; actual browser/hosted multiplayer visual QA remains pending. Seven previously documented coastline artwork flags are unchanged; no geography was moved to fit art. Use registered assets rather than the historical temporary preview builder. For future maps the geography-first workflow and separate approval gates remain binding.


Historical review instructions (archived; do not run the old builder on the registered branch): The seven-seat candidate was isolated in qa/next/seven. Run from the repository root with Node 24:

    node qa/next/seven/preview.mjs ../kingdoms-seven-review
    cd ../kingdoms-seven-review
    node qa/next/grid.mjs
    node --test qa/next/*.test.mjs

Open index.html in that copy, select Test Mode, then 7-player review. The local review uses temporary version 32 under next-1. Preview server hosting is conditional on NEXT_PREVIEW. No production map registration or deployment. Obtain full artwork approval before promoting. Do not overwrite any existing map identity.

The build checks the original draft checksum and derives 1,924 hexes, 18 neutrals and seven homes from docs/map-drafts/seven-player-2026-12-30.json. It moves Whiteridge Village from h-1_-11 to h0_-11, Elderwood resource h0_9 to h0_8, Solgard Mine h6_12 to h6_11. It keeps all rivers, mountains, region borders and capitals in place. Mirefen's capital is a dry grassland clearing within its home biome on the original swamp cell at h-21_16 (unchanged 2.5h cost). Swamp resource anchors use mines to avoid illegal pastures and logging. Editor validation uses the larger seven-seat footprint limits. The preview also repairs the Ancient City tooltip and extends Circle rules to the preview ID.

Engine verification: 34 layouts including three extreme draws, 92–94 contiguous controlled starting cells, 4–6 unowned cells between neighbors, 45h direct adjacent capitals, 52.5h to city direct and staged for every capital. Direct and staged Circle differences zero. Maximum village/settlement gap 2.5h direct and 1h staged. These results supersede stale draft reviewNotes. Ten tests passed including legacy layout checks, seven-seat lobby, city scoring, commands and reloads.

Artwork: 4096×3072 including 416px ocean margins on each side, radius 35px. Reuses registered seven-player sections and incorporates the approved winding-river example. City marker is separate. Water detected within 17px of all 46 river centers. Color-based land/water probes flagged 7 of 2881 centers, including offshore lighthouse. Inspect h-14_26, h-11_-4, h-8_-1, h-7_-3, h-6_13, h-4_-5 and h2_22. These are artwork flags, not pathfinding changes. Client SVG generated at 1440 and 390 widths under a mocked DOM. Real desktop/mobile and hosted multiplayer visual QA pending.
