# V37 – Map-first strategy interface
Status: implementation brief, 2026-12-12. Baseline: V36 logistics and warfare (commit 3e143631f88328d46207d2e30e50f53ea0810af6).
## Objective
Replace the page-first presentation with a persistent campaign map and toolbar, in the spirit of classic 4X/grand-strategy interfaces. Do not change simulation rules, map geometry, server protocol, save format, or tab content.
## Requirements
- Full viewport game shell: toolbar above a full-width map; minimal horizontal margins. Map continues behind both overlays.
- In the new layout remove the World Map navigation tab, province selector strip and permanent region/site sidebar. Retain direct map clicks, location popups, logistics highlights, army animation, map filters, wheel/drag/pinch zoom and Home/Fit.
- Move the zoom slider and controls to the top toolbar. Retain title, resources, clock, game menu and Test Mode controls.
- A single scrollable left drawer, approximately 40% of map width on desktop, displays the existing Kingdom, Army, Innovations, Kingdom Council, Intrigue or Admin page. Click another tab to replace contents; click the active tab or close button to dismiss. Admin remains Test Mode-only. On narrow screens use a wider drawer while retaining map access.
- Keep the existing Royal Chronicle parchment on the right, floating above the map, independent of drawer selection. Its header toggles a compact rolled-up state. Preserve orders, battle reports, news, links and timers.
- Preserve all current tab content, with compact spacing and horizontal overflow where needed. Retain the Kingdom overview map as existing content (avoid regenerating it on quiet polls).
- Persist map zoom/pan while changing tabs. Keep the map viewport DOM and event listeners mounted; refresh the SVG only when visible world state requires it. Do not attach duplicate map gestures. Chronicle links and Army map shortcuts reveal/focus the map, not a removed page.
- Existing saves and multiplayer sessions work in either layout. Add a client-only persistent Classic / Map-first toggle in the top toolbar (and default new layout). No database migration or reset.
## Implementation
1. Add a permanent map host, drawer heading/close controls and chronicle toggle to index.html; keep existing content and chronicle IDs.
2. Scope new layout CSS to a shell class. Keep all classic rules intact, constrain drawer height, make tables compact and independently scrollable.
3. Refactor existing render() into reusable page rendering plus independent map-host refresh. Reuse mapSVG, paintSelection, drawArmies, map popups and controls. Retain existing classic branch; route internal tab('World Map') calls to close drawer in map-first mode.
4. Implement layout toggle, zoom/scroll restoration, panel switching, chronicle collapse and campaign reset. Keep server gameplay untouched.
5. Verify new and legacy map versions, Test Mode and multiplayer adapter, navigation, map persistence, chronicle links, no duplicate IDs, responsive behavior and classic fallback. Record limitations honestly.
## Acceptance
Map and toolbar always present; 40% left drawer; no region strip or World Map tab in map-first mode; chronicle overlays and collapses; clicking an existing tab retains the same data/actions; switch layouts without restarting; unchanged mechanics. Real-browser and deployed verification are distinct from source/smoke tests.

## Implementation status
V37 implemented in game.js, styles.css, index.html. Map-first defaults to a closed drawer and focuses the player's capital; Classic Layout is persisted locally, as is the Chronicle roll state. Existing World Map calls act as the map-only view. Test and multiplayer engines, saved world schemas and network protocol are unchanged. Static checks: JS syntax, unique static HTML IDs. Focused mock interface smoke: Test Mode, all six drawers, persistent map/pan, single gesture attachment, same-tab close, Chronicle collapse, logistics overlays, Classic Layout state preservation and multiplayer adapter. Mock stubs out live marker drawing, region list, intel refresh, combat lab and transfer preview; no real-browser visual or live Cloudflare deployment verification yet.
