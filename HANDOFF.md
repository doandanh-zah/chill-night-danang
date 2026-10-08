# Handoff: make the map look like the real Da Nang

> **Update 2026-10-08:** work now lives on `codex/danang-real-map`.
> The owner authorised OSM downloads and chose 1:1. The map now uses a baked OSM
> database, a true-scale Dragon model and procedural neighbouring bridges.
> APEC, Cham museum, carp and street details are now added; architecture remains
> approximate. Repeating ringtone-like tones/bells are removed, with a separate
> saved Ambience slider. Main JavaScript no longer embeds the city JSON.
> Scooters now have full-footprint placement checks; facade signs use OSM business
> names. Nearest-altar route guidance, M/touch minimap and seeded water/map pickups
> are implemented and host-authoritative. First shrine/map are near spawn.
> Read [docs/DANANG_MAP.md](docs/DANANG_MAP.md) for the current implementation,
> verification evidence and remaining fidelity gaps. The old grid/22% description
> below is the historical baseline, superseded by that document.

For the next agent working on **Chill Night Danang**. Read this, then [DESIGN.md](DESIGN.md) (game design), [README.md](README.md) (run/build/code map) and [CREDITS.md](CREDITS.md) (licences).

## The ask (from the owner, verbatim intent)

> Improve the map so it looks more like Da Nang. The Dragon Bridge (Cầu Rồng) should be at a large, realistic scale. Around it there should also be the Han River Bridge (Cầu Sông Hàn) and the Trần Thị Lý Bridge, looking like the real ones. The street scenery also needs to look real.

So, four workstreams:

1. **Real geography** around the Dragon Bridge: river width and banks, street grid, landmarks in the right places.
2. **Dragon Bridge at (close to) real scale**, instead of today's 22%.
3. **Cầu Sông Hàn and Cầu Trần Thị Lý** recognisable, in their real positions up and down the river.
4. **Streetscape realism**: the riverside boulevards and the streets behind them should read as Da Nang, not as a generic Asian alley maze.

Gameplay (co-op ghost horror, incense at 6 altars, escape at the Dragon's head) stays as is. See DESIGN.md.

## Current state (as of commit `ef825bc` + this handoff)

- Live at **https://chillnight.thezah.space**. `noclip.thezah.space` 308-redirects there.
- Vercel project `noclip` (id `prj_Avb75ETOcsgzHHUUb6MbvHNDrFv3`, team `lilzahs-projects`, team id `team_9E6AAwzWXtFfvsZLYOqOdraL`). **Not** Git-connected; deploy manually (see Deploy). The repo has **no Git remote**.
- Stack: Vite + three.js r186 + PeerJS. No backend. Static build in `dist/`.
- What works and was verified in the browser: title screen with attract-mode camera, solo round end to end (incense ×6 → Dragon fire → escape at the head → win screen), ghost chase/kill/jumpscare, hiding, 2-tab multiplayer sync (host and client), deck height on the bridge, 60 fps on a MacBook at high quality.
- Not verified: real phones, real two-device voice chat, production domain opened in a browser (the in-app browser was refused access to the domain; HTTP checks returned 200 for page and assets).

## How the map works today

Everything is a **grid of 4 m cells** (`CELL` in `src/config.js`). `MAP` defines the layout:

```
MAP = { W: 56, H: 24, riverX0: 13, riverX1: 42, bridgeZ0: 11, bridgeZ1: 12, waterY: -2.2 }
```

- x runs west → east; z runs north → south (z = 0 is the north edge). The river runs north–south through columns 13–42 (120 m). Bridge rows 11–12 (8 m) cross it.
- `src/level.js` → `generateLevel(seed)` fills `level.kind[]` per cell: `BUILDING, STREET, ALLEY, PROMENADE, WATER, BRIDGE, PIER`. Columns next to the river are hard-coded: promenade, then riverside street (Bạch Đằng west, Trần Hưng Đạo east). Cross streets are at random rows/cols. Alleys are random walks carved into building blocks (no 2×2 open squares). Then: spawn, 6 altars (3 per bank, farthest-point sampling), hiding spots (wardrobes = `locker`, tables = `desk`), props (lamps, poles, trees, benches, scooters, statue, bridge median), lamp on/off states.
- **Everything gameplay-relevant must be deterministic from `seed`**: every peer builds the level locally from the seed the host sends. Never use `Math.random()` in `level.js`; use the seeded `rng`. Rendering-only randomness in `world.js` uses `mulberry32(level.seed ^ …)` so peers also look identical.
- Collision, line of sight and A* all work on the cell grid: `level.collide()`, `level.los()`, `level.path()`, `level.neighbours()`. Solid cells (buildings, water) become merged AABB colliders; props are small AABBs. The ghost (`collide(..., ghost = true)`) ignores furniture/props but not buildings or water. LOS is blocked only by buildings and wardrobes (you can see across the river).
- **Height**: the game assumed flat ground at y = 0. The only exception is `level.heightAt(x, z)`, which returns the bridge deck height (used by `player.js` camera, remote players, the ghost and the spectator camera in `game.js`). Real-scale bridges with approach ramps will need this generalised (see below).
- **Lighting**: there are no per-lamp lights. `world.js` writes an RGB **grid lightmap** (one texel per cell, `createLightmapUniforms` / `patchLightmap`) every frame from per-cell emitters (street lamps orange, alley bulbs warm, bridge LED colour, pier hearts red), spreads it to neighbours, and every `world.mat()` material adds it as indirect light. A small pool of real `PointLight`s follows the camera. Flicker, the ghost's interference and lamps dying as incense is lit all happen in `World.update()`.
- **Rendering of the city** (`src/world.js`): per building cell a tube house (height random by floors, taller on the riverside column), facades only where exposed, with shutters/open fronts, Vietnamese signs (`textures.js` atlas), windows with grilles, balconies, AC units, rooftop water tanks, power poles + sagging wires, scooters, trees, benches, red stools + stainless tables, altars, the Cá Chép Hóa Rồng statue (crude procedural), the Love Lock pier with heart sprites, river shader, embankments and railings.
- **Sky / distance** (`src/sky.js`): gradient sky, stars, moon, random lit towers in a ring outside the map, three cones for Sơn Trà, and **two rows of glowing sprites standing in for Cầu Sông Hàn (north, z = −170) and Cầu Trần Thị Lý (south)**. These are placeholders: replacing them is part of this task.

### The Dragon Bridge today

- Model: **"SMS CAU RONG" by lenhnvl, CC BY 4.0**, https://sketchfab.com/3d-models/sms-cau-rong-980807efbf974fab966428e3fa1597e7. The owner downloaded it; the original is at `raw/cau-rong/sms_cau_rong.glb` (68 MB, **local only**: `raw/` is gitignored).
- Shipped file: `public/assets/models/cau-rong.glb` (3 MB, 155k triangles, meshopt + quantized), produced by `tools/simplify-bridge.mjs` (see `tools/` headers; `cd tools && npm i` first).
- Source model facts (centimetres, +x = east/head end, y = 0 ≈ pier base/water):
  - Length 593 m (x −267.6 m … +325.3 m), width ±19 m, asphalt ±15 m.
  - Deck top rises from 17.6 m at the west end to 28.4 m around x ≈ +125 m and down to 24.5 m at the east end (the model stops mid-ramp; real approaches are longer).
  - Dragon top ≈ 57.5 m; head at the +x end.
  - Materials are CAD layer colours, no textures. `dragon.js` remaps them by name: `than_rong|vay_rong|material` → gold with LED emissive; `be_tong_*|bo_via` → concrete; `nhua_duong` → asphalt; `vach_ke_duong` → paint; `ach_do_lat_ngai_troi` → tile; everything else → steel.
- Placement: `bridgeFrame()` in `level.js` scales x/y by `BRIDGE_MODEL.k = 0.22` and z by `kz = 0.205`, tilts by `theta` so both ends meet street level, centres it on the river. `BRIDGE_MODEL.profile` (5 m bins of deck height, from `tools/bridge-profile.mjs`) drives `heightAt`. The dragon sits on a median collider; players walk either carriageway.
- The fire comes from the most-easterly gold vertices (`DragonBridge.mouth`).
- Because of the 22% scale the dragon's head is only ~3 m above the deck. That is the main complaint to fix.

## Recommended approach

### 1. Base the layout on OpenStreetMap

Hand-placing streets will never look right. Pull real data from OSM (Overpass API) for a bounding box around the Dragon Bridge and bake it into a JSON the game loads:

- River polygon / banks (`natural=water`, `waterway=riverbank`), embankment lines.
- Streets (`highway=*`) with widths/lanes where tagged: Bạch Đằng, Trần Hưng Đạo, Nguyễn Văn Linh, Võ Văn Kiệt, Trần Phú, 2 Tháng 9, etc.
- Building footprints (`building=*`, `building:levels`, `height`) for real block shapes and heights.
- Landmarks as points.
- **Licence: OSM data is ODbL** → add "© OpenStreetMap contributors" to CREDITS.md and the in-game How-to screen. Ask the owner before downloading; list what you will fetch.
- Do the fetch offline into `raw/` and commit only a processed, trimmed JSON under `public/assets/` (or `src/data/`), with the conversion script in `tools/`.

The current grid can stay as the **navigation/collision layer** (rasterise OSM buildings and water into cells, perhaps at 2 m instead of 4 m), while rendering uses the real footprints. Keep the seeded randomness for altars, hiding spots, lamp failures and props; the layout itself becomes fixed (that is fine, every peer loads the same JSON).

**Facts to verify against OSM/photos before you build** (from memory, not checked):

- River order, north → south: Thuận Phước (suspension, near the mouth) → **Sông Hàn** (swing bridge, rotates at night) → **Rồng** → **Trần Thị Lý** (cable-stayed, single tall sail-shaped pylon, white lighting) → further south Tiên Sơn.
- Dragon Bridge ≈ 666 m long, ≈ 37.5 m wide, 6 lanes; west end lands at Bạch Đằng / Nguyễn Văn Linh, east end at Trần Hưng Đạo / Võ Văn Kiệt, head facing east toward the sea. Fire/water show on weekend nights.
- East bank right by the Dragon's head: Cá Chép Hóa Rồng statue and the Love Lock bridge (Cầu Tình Yêu). **Check whether they are north or south of the bridge**; the current map puts the statue north and the pier south.
- West bank near the Dragon's tail: APEC park, Museum of Cham Sculpture; further north on the west bank: Hàn market, the pink Con Gà cathedral (Trần Phú). South-west near Trần Thị Lý: Asia Park with the Sun Wheel (visible landmark at night).
- East bank: rows of seafood restaurants and hotels; high-rises along Võ Văn Kiệt toward Mỹ Khê beach; Sơn Trà peninsula to the north-east with Linh Ứng pagoda's statue visible on the mountain.
- River width at the Dragon Bridge: measure from OSM.

### 2. Dragon Bridge at real scale

Scaling up has knock-on effects:

- **Size of the playable area.** At 1:1 the bridge is ~600 m; walking takes > 3 minutes (walk 3 m/s, sprint 5.8 m/s with 5 s stamina, see `PLAYER` in config). Rounds are meant to last 10–20 minutes. **Ask the owner** whether they want true 1:1 or something like 0.5–0.7. Either way, limit the *walkable* area to a few blocks around each bridge head and make everything beyond it scenery.
- **Deck elevation.** The real deck is many metres above the water and the banks; the approaches ramp down over the streets. You need real ground height: generalise `heightAt` (a heightfield or per-segment ramps from the model/OSM), and use it everywhere y is assumed 0 (camera, players, ghost, altars, props, lightmap height falloff in `patchLightmap`, audio positions).
- **Re-run the asset pipeline at the new scale**: re-check the simplification ratio so the dragon stays smooth up close; consider keeping more of the dragon and the railings near the walkway. `BRIDGE_MODEL` (k, kz, profile) and `bridgeFrame()` must be updated together. Keep `kz = k` at real scale (no squashing).
- **Lighting and fog.** A 600 m bridge needs the fog (`scene.fog` density 0.024 in `main.js`) and camera far plane (900) retuned. Its LEDs are what make it read at night: consider an emissive strip pass or bloom on medium quality too.
- The ghost AI and the A* grid will grow with the map; watch the cost of `level.path()` and `level.los()` (stepped every 0.3 m) on a much bigger grid.

### 3. Cầu Sông Hàn and Cầu Trần Thị Lý

- Look for models on Sketchfab with a licence that allows this use (CC0 or CC BY). **The owner must download Sketchfab files themselves** (login required; agents must not log in). Give them the link, the licence and where to unzip, as was done for the Dragon Bridge.
- If nothing usable exists, model them procedurally. Sông Hàn: low swing bridge with a central pylon and fanned stays, white/blue lighting. Trần Thị Lý: one tall leaning sail-shaped pylon with stays, white lights. They can be scenery (non-walkable) if they are outside the playable area, but they must sit at the right distance and angle along the river so the skyline reads correctly from the Dragon Bridge.
- Remove the sprite placeholders in `sky.js` (`bridgeAt(...)`).

### 4. Streetscape

What currently looks wrong compared with real Da Nang:

- The riverside roads are single 4 m cells. Bạch Đằng and Trần Hưng Đạo are wide boulevards with a broad riverside promenade, planted strips, proper kerbs and tiled sidewalks.
- Buildings are uniform 4 m-wide tube houses everywhere. Real frontage near the river is a mix of hotels and towers, restaurants and cafés with awnings, plus tube houses on side streets. Use OSM footprints/levels.
- Missing: proper raised sidewalks with tile patterns, lane markings, traffic lights, street name signs, typical Da Nang street lamps (check photos for their style), riverside railings of the right style, tree species (bàng, sao đen, palms along some streets), café chairs facing the street, bánh mì carts, lottery-ticket sellers' stands, banners and flags, hotel neon.
- The sky ring of random towers should be replaced by real silhouettes from OSM building heights (low-poly extrusions with emissive window textures), especially the east bank high-rises.
- Keep the blackout mood: most lamps out, the bridges and far districts lit.

## Technical constraints and gotchas

- **Determinism**: anything that affects collision, AI or gameplay must come from the seed or static data so all peers agree.
- **Performance budget**: the target includes phones (`quality = 'low'` on touch devices: no point lights, 0.75 pixel ratio, no bloom). Today: around 150k triangles for the bridge and a few hundred thousand for the city. At real scale you will need chunked merged geometry, instancing for repeated props, frustum/distance culling and LOD for buildings and bridges. Use the existing `GeoBuilder` (`world.js`) and `mergeParts` helpers.
- **Lightmap resolution** is one texel per cell. A bigger map means a bigger `DataTexture` and more per-frame CPU work in `World.update()` (it loops over all cells every frame). Consider updating only cells near the camera, or at a lower rate.
- **Shaders**: `patchLightmap` injects into `MeshStandardMaterial` via `onBeforeCompile` (hooks `#include <project_vertex>` and `#include <lights_fragment_end>`). Keep `customProgramCacheKey` stable.
- **Multiplayer**: host-authoritative over PeerJS (star topology for data, full mesh for voice). Map data must be loaded by all peers before `go`. See `startRound`/`maybeGo` in `main.js`.

## How to run and test

```bash
npm install
npm run dev -- --port 5179 --strictPort
```

- `.claude/launch.json` defines `noclip` on port 5179 for the desktop app's preview tool.
- Dev-only hook in the browser console: `window.__cnd = { game, input, audio, renderNow }`.
  - Teleport: `__cnd.game.me.x = …; __cnd.game.me.z = …; __cnd.game.me.yaw = …`.
  - Free camera: set `__cnd.game.me.camOverride = true`, then move `__cnd.game.camera`.
  - Skip the grace period: `__cnd.game.elapsed = 46`.
  - Force the finale: `__cnd.game.world.setPower(true)`.
  - Light all altars as host: `for (const f of __cnd.game.level.fuses) __cnd.game.handleRequest(__cnd.game.myId, { k: 'fuse', id: f.id })` (the host checks distance, so teleport next to each first).
- **When the preview pane is hidden, `requestAnimationFrame` stops** and screenshots show a stale frame. Call `__cnd.renderNow()` before a screenshot. The game logic keeps running in hidden tabs through a worker timer (`main.js`, `ticker`).
- Custom viewport sizes in the in-app browser sometimes render into a corner of the screenshot; the `desktop` preset is reliable.
- Multiplayer test: two tabs, Create room in one, Join with the code in the other. Front the tab you want to observe.
- `npx vite build` must pass before deploy.

## Assets and licences

- Prefer CC0 (ambientCG, Kenney, Poly Haven, OpenGameArt CC0, Quaternius). CC BY is fine with attribution in CREDITS.md and the How-to text (`howtoText` in `src/i18n.js`, both languages).
- **Before downloading anything, ask the owner** and list file name, source, size and licence.
- Large originals go to `raw/` (gitignored). Only optimised files go to `public/assets/`. Keep conversion scripts in `tools/`.
- The Dragon Bridge model's credit must stay.

## Deploy

```bash
npx vercel@latest deploy --prod --scope lilzahs-projects
```

It aliases to `chillnight.thezah.space` automatically. `.vercelignore` excludes `raw/`. Deploying is outward-facing: confirm with the owner first.

## Known issues / backlog

- Phones not tested; the bridge model may be heavy on low-end devices.
- Voice chat untested across two real devices; no TURN server, so strict NATs can fail.
- The Cá Chép Hóa Rồng statue and the dragon head fire are crude.
- Facades get bright near working lamps; overall exposure needs a pass once the new map exists.
- Remote players crouch by squashing the model on y (no crouch animation).
- `textures.scaleTexture` is no longer used.
- Internal names still say `MonsterView`, `fuses`, `locker`, `desk` from the earlier Backrooms version; the player-facing text is correct. Rename only if you are already touching that code.

## Suggested acceptance checks

- From the middle of the Dragon Bridge at night: the dragon towers over you; Cầu Sông Hàn is visible to the north and Cầu Trần Thị Lý (with its sail pylon) to the south, at believable distances; the east-bank high-rises and Sơn Trà are in the right directions.
- Walking off either end of the bridge goes down a ramp onto the real riverside boulevard, with the landmarks where OSM says they are.
- A full solo round still works (6 altars → fire → escape) and a 2-tab multiplayer round stays in sync.
- 60 fps on a laptop at high quality and playable on a mid-range phone at low.
- CREDITS.md and the How-to screen list every new asset/data source with its licence.
