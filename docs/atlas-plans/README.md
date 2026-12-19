# Historical grid-first expanded Test Mode maps (V56.17)

**Superseded design procedure:** read [the mandatory map creation standard](../MAP-CREATION-STANDARD.md). The owner rejected retaining the old six/eight land totals when neutral-region counts were reduced, and requires complete location-matched artwork after center/distance validation. The historical layouts below are preserved solely as implementation history and save compatibility. New default targets: approximately 1,520 / 1,688 / 2,160 land hexes for 5+15 / 6+16 / 8+20 respectively.
The three terrain plans in this folder were derived directly from separate original axial-hex land masks first. The illustrated backgrounds were then generated using the corresponding plan and the prior art as a style-only reference; each retains the new coastline and lake positions. The previous map data and artwork remain intact for old saves.

- Version 6: 5 player kingdoms, 15 neutral regions, 1,537 land hexes.
- Version 7: 6 player kingdoms, 16 neutral regions, 1,826 land hexes.
- Version 8: 8 player kingdoms, 20 neutral regions, 2,460 land hexes.

Each starting kingdom has 100 connected hexes, three cities, three watchtowers, two pastures, four randomly seeded resource sites, and the same starting economy. Every neutral region is connected, within ±20% of the mean area, and has one camp adjacent to a playable kingdom. Each player has at least three neighboring neutral regions; some are shared, so the old one-neutral-per-player-frontier condition is no longer applicable. Geographic shape and regional distances are not identical between kingdoms. Existing default 10-hex movement rule is unchanged.

Artwork is 1448×1086, drawn under the unchanged 2400×1800 normalized coordinate system. Small differences along illustrated shorelines are intentional smoothing of the hex outline; a few features were moved to nearby land cells within their original regions when inspecting the illustrations, without changing land geometry. The three-player server and legacy local maps still use the existing artwork. All new games are local Test Mode only.
