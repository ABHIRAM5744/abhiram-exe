# ABHIRAM.EXE — NEON DISTRICT
Not just a portfolio. A world you can explore.

A browser-native third-person cyberpunk game that is also Siva Abhiram Veera's portfolio: a rain-soaked neon city at night with wet reflective streets, traffic, 13 themed tech buildings (one per project), a GitHub explorer, missions, map fast-travel and a rooftop observatory with the identity terminal.

## Run locally
Static files, no build step. In this folder: `python -m http.server 8765` then open http://localhost:8765. (Double-clicking index.html will not work: browsers block JS modules on file://.)
Edit text, projects and links in `src/game/data.js`.

## Controls
Desktop: WASD move · Shift run · Space jump · E interact · drag / wheel camera · Tab GitHub explorer · M map (click to fast-travel) · T auto tour · Esc pause/settings.
Phone: left stick · drag to look · Jump / Run / Enter buttons · top bar for tour, map, repos, profile, sound, pause.

## Blender pipeline (real, run on this PC)
Blender 5.2.2 is driven headless from Python:
```
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --factory-startup --python blender\scripts\build_city_assets.py -- C:\Users\abhir\Downloads\newgame
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --factory-startup --python blender\scripts\build_character_gear.py -- C:\Users\abhir\Downloads\newgame
```
- Editable sources: `blender/source/neon_district_assets.blend` (27 assets), `blender/source/explorer_gear.blend` (3 gear pieces).
- Exports: `assets/models/city/*.glb` (27 files, 1.2 MB total, 20–2,400 faces each) and `assets/models/character/*.glb`.
- Review render: `blender/exports/asset_sheet.png` (rendered by `blender/scripts/render_contact_sheet.py`).
- Assets: 3 skyscrapers (finned, crowned, block), apartment block with balconies + fire escape, 2 tech labs, storefront, streetlight, traffic signal, electrical box, jersey barrier, bench, trash bin, manhole, drain, street sign, billboard, server rack, holo kiosk, monitor, workstation, security camera, control panel, 2 planter trees, planter bush, car; backpack, visor, utility belt.
- Material names are a contract with the game (`src/engine/materials.js`): FACADE, CONCRETE, METAL_DARK, METAL_PAINT, RUST, GLASS, WIN, EMIT_*, SCREEN… The game replaces them with world-space (triplanar) PBR materials with grime, panel seams, rain streaks, rust and a shared wetness value, so texel density is consistent and textures never stretch. Windows (WIN) are lit per floor/bay in the shader (warm, blue, teal, occasional flicker).
- The Blender MCP add-on on this PC is outdated (protocol mismatch), so the scripts run Blender directly instead. To update the add-on: `uvx mcp-for-blender install-addon`, then re-enable it in Blender Preferences.

## Character
Mixamo "X Bot" rig (from the three.js examples) with its native idle / walk / run clips and the "agree" clip used additively for interaction; restyled as a graphite tactical suit and fitted with the Blender-made backpack, visor and belt, which follow the bones. Jump, landing and interaction reach are procedural pose layers on top of the clips (there is no dedicated jump clip in the source rig). The character was not modelled in Blender; only the gear was.

## Engine (src/engine)
terrain (procedural heightfield, city plateau, wet asphalt + pavers + lane markings + puddles), materials (Blender material library, triplanar PBR, window shader, GLB instancing), weather (GPU rain, splashes, ripple rings on real ground height, roof drips, footstep splashes, lightning), environment (night sky + city glow, neon reflection probe, moonlight shadows, fog, harbour water), physics (capsule vs heightfield, boxes, circles, floors), character, effects (Effekseer WebGL), post (bloom, grade, grain, vignette, travel dip), audio (rain, thunder, traffic, neon hum, footsteps, UI). City life lives in `src/game/city.js`: Blender buildings and props, 12 pooled real point lights over ~110 light sources, light cones, wet-road reflection streaks, traffic that brakes for you, rotating ads, flickering lamp.

## Tested on this laptop (real GPU, Chrome, D3D11) — tools/gpu-test
`node tools/gpu-test/gpu_test.mjs http://127.0.0.1:8765/index.html shots` (with the local server running). Results 7 Dec 2026:
| Size | GPU | Load | FPS start | FPS city | NeuroQueue card | Repos | Profile + links |
|---|---|---|---|---|---|---|---|
| 1920×1080 | RTX 5060 Laptop | 11.8 s (cold) | 61 | 47 | opened | 26 | yes |
| 1366×768 | RTX 5060 Laptop | 3.4 s | 61 | 52 | opened | 26 | yes |
| 390×844 (touch) | RTX 5060 Laptop | 6.0 s | 61 | 56 | opened | 26 | yes |
| 430×932 (touch) | RTX 5060 Laptop | 3.2 s | 61 | 53 | opened | 26 | yes |
On the integrated Radeon 780M (Chrome's default GPU on this laptop) 1080p ran at 27–34 fps and auto-lowered resolution. Real phone performance still needs a check on an actual phone. Screenshots are in `tools/gpu-test/shots/`.
Chrome uses the integrated GPU by default on hybrid laptops: Windows Settings → System → Display → Graphics → Chrome → High performance.

## Known limits
- Rain also falls inside open pavilions (no per-roof occlusion yet).
- Instanced buildings are culled per type, not per building.
- Effekseer markers draw over the scene (no depth), so they are shown only within ~9 m of the player.

## Earlier versions
`_backup_daylight/` (daylight valley) and `_old_neon/` (first neon street) are kept untouched.

## Put it live with Embarko
See the deployment section in the chat / below once deployed.

## Verification log — 2026-12-07 (v10, live)

Live: https://abhiram.embarko.app (Embarko app id `cmxdkqmor0clj5ofsoxnl9avd`, deployment `cmxdlp1qx0d7x5ofswwdtb2mf`).

Real Chrome on RTX 5060 Laptop (D3D11), production URL, laptop **on battery** during this run:

| Size | fps at start | fps in city | Card | Repos | Profile | Links |
|---|---|---|---|---|---|---|
| 1920×1080 | 61 | 37 | NeuroQueue | 26 | yes | 4 |
| 1366×768 | 61 | 40 | NeuroQueue | 26 | yes | 4 |
| 390×844 | 61 | 38 | NeuroQueue | 26 | yes | 4 |
| 430×932 | 61 | 40 | NeuroQueue | 26 | yes | 4 |

Earlier runs plugged in measured 47–56 fps in the city; local and live builds measured the same on battery (39 vs 38).

`tools/gpu-test/all_locations.mjs`: all 13 level buttons (P1 + 12 projects) opened the matching card. Every project, GitHub and social link returned HTTP 200, except LinkedIn, which returns 429 to automated requests. The only 404 is the optional `assets/audio/theme.mp3`.

v8–v10 fixes: lamp light cones replaced by camera-facing shafts (the old open cylinders produced NaN edge samples under MSAA, which showed as white rings). NaN guard hardened. Smaller, distance-faded rain splashes. Monument letters back-to-back with a steel slab, so the name no longer reads mirrored.

## v11 — 2026-12-08 (live, deployment `cmxe4ow3h0orm5ofsjq3mej5n`)

Profiled with `tools/gpu-test/profile.mjs`: in the city, CPU was 3.5 ms/frame, but the scene sent 3.9 M triangles per frame. 1.4 M of those were the shadow pass. So the bottleneck was geometry, not pixels.

- Forest canopy at Icosahedron detail 2 instead of 3. Forest and rocks don't cast shadows: they sit outside the city, beyond the moon's 52 m shadow box, but their instanced bounds put them in every shadow pass.
- Grass mesh hidden while every blade around the player would be inside the grass-free city.
- Result: 1.43 M triangles per frame (0.18 M in the shadow pass). City fps on RTX 5060, plugged in, local: 59 / 61 / 60 / 60 at 1920×1080 / 1366×768 / 390×844 / 430×932, up from 47–56.
- Auto quality is now continuous: every 3 s it drops a step below 50 fps and climbs back after two windows above 58. Steps: resolution 85% → shadows every 2nd frame → 70% → 60% with shadows every 3rd frame. It never needed to step down in these runs. `?noadapt` turns it off for profiling.
- Rain streaks, crown splashes, ripples and footstep splashes are masked under the 13 pavilion roofs (oriented rectangles passed to the rain shaders).
- Live sweep (`all_locations.mjs`): 13/13 cards open. All links are 200, except LinkedIn (999, bot block) and one CipherPulse timeout during a Render cold start; it answered 200 in 0.7 s right after.

## v12: 2026-12-08 (GitHub: ABHIRAM5744/abhiram-exe)

New: sunny day mode (sky, sun, day reflections, dry streets, lights and bloom dimmed); playgrounds (Neon Plaza,
Mountain Overlook with a timber deck, Harbour Beach, Neon Arena with a kickable ball and scoreboard); 6 characters
with a picker on the title screen and in the World panel; multiplayer (accounts, live players with name tags,
chat, reconnect) on a Node + ws + Postgres server with a Render Blueprint.

Fixes:
- Project signs redrawn at 2048 px with auto-fit names, kept below the bloom threshold so they stay sharp.
- Black-screen glitch: Direct3D's shader compiler strips isnan()/isinf() (warning X3577), so invalid pixels could
  reach the bloom pass and spread as black blocks. The guard now tests the raw float bits, which can't be stripped.
- WebGL context loss now shows a message and reloads.
- Fast travel flashes cyan instead of darkening.
- The missing optional theme.mp3 is no longer requested.

Tests (RTX 5060 Laptop, plugged in, real Chrome D3D11, local Render-equivalent server):
- server/selftest.js: 23/23, both with the in-memory store and with real Postgres (PGlite socket server).
- mp_test.mjs (two browsers): 12/12. Players see each other (position error 0.01 m), chat arrives both ways,
  injected HTML stays text, character switches sync, leave/rejoin work, a saved session resumes, no page errors.
- features.mjs: day/night, 4 playgrounds, 6 characters: 61 fps everywhere, no errors.
- gpu_test.mjs: 1920×1080 61/61, 1366×768 61/61, 390×844 61/61, 430×932 55/55 (start/city fps); card, 26 repos,
  profile and 4 links OK at every size.
- all_locations.mjs: 13/13 cards open, 0 404s, 0 errors.
- blackframes.mjs (v11, 6,162 frames): 0 black frames on this GPU.

## v13: 2026-12-08 (open world, cars, Luna, performance tiers)

New:
- 2 km × 2 km world: valley, ridges, a 250 m mountain ring, a lake and the sea past the south-east coast. Three
  highways (Valley Highway, Coast Road, Ridge Pass) plus Farm Lane, with road profiles kept under a 9% grade.
- Green Valley farms, Pine Ridge village and Harbour Town, built from 15 new Blender assets.
- 8 drivable cars (arcade physics, road vs off-road top speed, handbrake, chase camera, speedometer, engine sound).
  Remote players' cars show in multiplayer.
- Luna the golden retriever (blue collar tag) roams the city, follows the player, runs from cars, can be petted.
- World map with the roads and towns; tap a marker to travel.
- Phones: full screen + landscape lock on start, PWA manifest, safe-area insets, compact HUD on short screens.

Performance work:
- Quality tiers (low / mid / high) detected from the GPU string, deviceMemory, cores and device type.
- Chunked LOD terrain (4 levels, skirts, built lazily), chunked tree instancing with 3 LOD levels (full detail +
  shadows near, a light mid level, ~30-triangle far trees).
- Reflective lake water only on High; its mirror pass skips foliage and grass, never re-renders the shadow map and
  refreshes every 3rd frame. Everywhere else a single-pass water shader.
- All GLBs meshopt-compressed with gltfpack (8.6 MB → 3.0 MB) for the deployed builds.

Fixes found while testing:
- Reverted per-chunk instancing of city props (it had raised plaza draw calls from ~970 to 1,400 and Harbour Beach
  to 4,158).
- Simple-water vertex shader failed to compile (an #include was not on its own line).
- A berm of hills between Harbour Town and the sea; mountains now fade out towards the coast.
- Fishing boats were never placed (the water check also rejected an explicit height); docks were buried.
- Pine Ridge arrival point sat on a lamp post.

Tests (RTX 5060 Laptop, real Chrome D3D11, `world.mjs`, 1366×768 unless noted):
- High: 57–61 fps in all 7 zones (Harbour Beach 57–58, was 37). Low (`?low`): 60–61 fps, 0.25–0.9 M triangles.
  Mid at 844×390 (phone landscape): 61 fps everywhere.
- Driving: 84 km/h after 5 s from a standstill on the Valley Highway, 99 km/h top on the road. Luna petting works.
- Same run against the compressed `dist/` build: no errors except one 404 from the static test server.

## v14: 2026-12-08 (realistic cars, roads, AO, Luna fur)

- Cars: three new Blender models (sedan, hatchback, SUV; `blender/scripts/build_cars.py`), ~17k triangles each:
  lofted body with subdivision and boolean wheel arches, glass cabin with painted roof and pillars, 5-spoke rims,
  head/tail lamps, indicators, grille, mirrors, handles, plates. Clear-coated paint (MeshPhysicalMaterial) on High,
  standard PBR paint elsewhere; a soft contact shadow under every car on every tier. Parked cars and city traffic
  both use them (8 paint colours / random traffic colours). meshopt-compressed to ~230 KB each.
- Roads: concrete kerbs on both edges of every highway, steel guard rails with posts (you can't drive through them)
  where the road runs along an embankment, terrain tucked under the asphalt so it never pokes through, direction
  signs readable from both sides (the back now points to Neon City).
- Graphics: GTAO ambient occlusion on the High tier; the adaptive ladder switches it off first if fps drops.
- Luna: shell fur (8 layers on High, 4 on Mid) bound to her skeleton, so it moves with every animation.
- Skills: blender-*, unreal-* and game-designer skills from EL4CTEO/blender-skills, edemaistre/unreal-expert-skills
  and setcodes/gamedev-skills installed in `.claude/skills` of the dev folder.

Tests (RTX 5060, plugged in, real Chrome D3D11, `world.mjs`): High 56–97 fps in all 7 zones (draw calls roughly
double with AO), Low 85–178 fps, driving 84 km/h after 5 s; `car_shots.mjs` against the compressed build: no errors
apart from the expected /api/health 404 on a static server.
