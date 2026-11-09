# S01 — Unity map parity

## PR review update — 2026-11-09

This section supersedes the original no-commit direction and 160m furniture choice below. New direct owner authorization permits scoped commits, branch push and PR creation. Work is isolated in `/private/tmp/chillnight-pr-20261109-162955/s01`, branch `codex/web-demo-s01-review`, based on verified live `codex/unity-port`=`3aa8be7274339bcdc73161251b81d9a9ed1dc9d7`. The checkout-original WIP and other streams were not edited in this review turn. No package installation, merge or production deployment.

### Native canopy condition

Read the latest S04 report/integration before changing code. Static current-map fixtures reproduce the exact source ray at **VIEW (482,1.62,640), yaw120°, pitch0**: `IcosahedronGeometry`, instance19, centre **(475.966248,3.900000,639.184814)**, distance **5.336047m**. Instance20 remains next to it. All **96 broadleaf trees / 288 clumps**, positions, scale, branch geometry and colliders are preserved; no tree was erased or moved and the camera near plane was not changed.

The leaves now receive **0.14 diffuse moon/sky fill** in the existing lightmap material shader (`src/web-demo/map/foliage.js`). It represents ambient scattering on leaves, adds no real light/emission/extra mesh/per-frame loop, and works in High Standard and Low Lambert materials. City blackout still switches off electrical lights; natural diffuse sky fill persists. It does not brighten the entire ground or unrelated materials.

`node tools/verify-s01-canopy.mjs`: static 24-heading sweep (15° increments) for prologue and seek, High and Low, comparing raw renderer and snapshot S04 post. **96 camera/stage/quality cases, 384 static raw/post images evaluated, no shader/page errors.** Only representative screenshots are retained in the PR. These are static geometry/shading fixtures, not a GPU benchmark or gameplay run.

At the exact high-quality ray pixel, raw and post both change **[0,0,0] → [0,5,0]**. High interior near-black fraction at this view falls from **69.98%→48.99% raw**, **70.16%→49.15% post** in the current Night1 prologue fixture; seek **73.22%→52.21% raw**, **73.57%→52.55% post**. These numbers differ from S04's production-source 45.5% because this is the current Night1 map/light setup, not that archived production scene. They classify the native darkness; whole-scene black fraction is not a pass criterion for the user's artifact.

No canopy lies within 1m on the sampled ray at any of the 24 headings. Brightness/ray checks and images show a restrained improvement to actual foreground foliage, **not proof that the owner's reported larger moving occluder is fixed**. That blocker remains open for root to reproduce against the integrated build and an exact live camera/session.

Representative exact view: [before raw](S01-evidence/canopy-review/high-prologue-before-raw.jpg), [after raw](S01-evidence/canopy-review/high-prologue-after-raw.jpg), [before post](S01-evidence/canopy-review/high-prologue-before-post.jpg), [after post](S01-evidence/canopy-review/high-prologue-after-post.jpg). Full numeric [canopy report](S01-evidence/canopy-review/report.json).

### Furniture and review validation

Changed the explicit immutable furniture partition to **320m**, following S04's measured recommendation: **46 chunks**, maximum sphere about142m (160m option had74/<60m; unsplit had4/~983m). Dynamic actors and indexed lamp-color buffers remain excluded. No collider or route layout change.

Review checks run in this worktree: live-source `node tools/verify-s01-map.mjs` PASS (18 production-collider routes / 6,072 bridge samples), S04's Node-only `node tools/s04-render/verify.mjs` PASS, canopy static check PASS. Updated `verify-s01-visual.mjs` PASS High/Low, exactly46 furniture chunks, maximum radius142.058973m, 25 captures and repeat-safe teardown, zero errors. `npm run build -- --config src/web-demo/map/preview.vite.config.js` PASS on copied combined WIP; only bundle-size warning remains. No simultaneous GPU benchmark was launched. Preview server uses the same config with a worktree-local ignored Vite cache, port5201.

**Dependency boundary:** S01's commit contains only its owned files. It needs S04's `src/web-demo/render/static-instances.js` and S02's Night1 runtime integration for a complete playable build. Snapshot build/static tests use the copied combined WIP. Root must integrate S02/S04/S05 PRs, check exact heads/base, preserve the x451 vendor-route correction, rerun combined play/replay/quality changes and reproduce the live failing view. Phone and internet/voice validation remain outside this stream. A draft PR is appropriate until those gates are satisfied.

An **index-only extraction** (base + exactly the S01 staged files, no copied other-stream WIP) also ran `tools/verify-s01-map.mjs` successfully against the actual Unity source. Its direct World import fails with the expected missing S04 `static-instances.js`; therefore the standalone S01 PR build is explicitly **blocked**, not reported as passing. The successful browser/build/S04 Node checks above were on the combined snapshot. Root should apply S04's module commit before S01 when integrating. Exact scoped path list: [S01-COMMITTED-PATHS.txt](S01-COMMITTED-PATHS.txt).

Only source/map/visual numeric JSON, route image and selected raw/post/stall/view/dawn images are staged; the complete 25-image local fixture output is intentionally not all included in the PR.

---

Original implementation record: 2026-11-09, Asia/Ho_Chi_Minh. S01 map implementation complete; central gameplay/network release validation remains S02/coordinator-owned. The original phase made no commit, push, merge, branch switch or deletion of pre-existing WIP.

## Actual source and version

Mounted `/Volumes/Extreme SSD/01_Apps/UnityEditors.sparsebundle` with `hdiutil attach -readonly -nobrowse -noautoopen`. `diskutil info /Volumes/UnityEditors` confirms **Media Read-Only: Yes**, **Volume Read-Only: Yes**. Left mounted read-only for source inspection; did not open Unity or write into its Library/project/disk image.

Actual project `/Volumes/UnityEditors/Projects/ChillNightDanang` has clean HEAD **`ce0e0b3c00a4227a82afd5b547e50f9fdb5a4347`**, subject “Final polish: real dawn, a glowing ember, fire on camera, calmer egg ghosts”, authored 2026-11-04 19:39:01 +07:00. The reported `ce0e0b3` is therefore verified, not assumed from the reconstructed handoff. No required source files were unavailable.

Read actual `Assets/Scripts/Level.cs`, `QuestState.cs`, `GameManager.cs`, `GameManager.Night.cs`, `WorldFx.cs`, `CityLights.cs`, `LampLights.cs`, `Assets/Editor/CityImporter.cs`, `CityKit/CityBuildings.cs`, runtime/baked level JSON and relevant CND shaders. `G.U(x,y,z)=(x,y,-z)` is explicit in Level.cs; all web anchors keep `(x,z)` directly.

[Source manifest](S01-evidence/source-manifest.json) records source hashes, full commit, runtime JSON hash and measured comparisons. Runtime JSON SHA-256: `0a8958332f74c527bfb2e61b6241c42f0f7072817e9a3403d76202ae7f569c6d`.

## Map-difference inventory and implementation

| Layer | Actual Unity versus starting web | Delivered web behavior |
|---|---|---|
| City base | Unity loads a fixed baked seed 48271 city. Starting web randomizes furniture/amenities/spawn by round seed. | Default `generateLevel(seed)` uses fixed city-layout seed 48271, retains `level.seed` for round quest/AI. `generateLevel(seed,{night1:false})` is a legacy comparison-only path. |
| Ground/navigation | Compared actual Resources/level.json rather than relying on export history. All 120,000 kind cells, 120,000 polyCell cells and 120,000 base-light cells match the pre-overlay web at seed 48271 exactly. | Keep proven OSM road, river, footprint and bridge geometry. Night 1 does not carve new routes through buildings. |
| Exact solids/deck | 11,702 solids and 3,738 base box colliders match; max polygon difference 0.000500m (export rounding), box difference ~2.3e-13m. All 206,185 exported height samples checked; max error 4.77e-7m. | Preserve shared footprint collision/LOS and bridge profile. Frame: zc=594.354344, west deck x=491.842421, east=1081.514830. |
| Spawn/view/keeper | Unity runtime overrides old baked spawn. SPAWN=(470.9,562), VIEW=(482,640), clear test viewpoint=(494,628), keeper=(462,612). | `level.spawn` exact, `spawnCell` updated, anchors exposed as `level.night1` and `NIGHT1_MAP`. S02 currently uses the same exact spawn/view. |
| Safe stalls | Unity builds carts at (450,548), (452,436), (452,324), paints warm light through blackout. Starting web has none. | Three cloth-awning carts, two real lantern meshes and three low stools each. Counter/pole colliders match visible footprints. No extra permanent point lights; warm texels use existing bounded light pool. |
| Stall collision deviation | Actual Unity primitives discard their colliders. | Deliberately add small counter/pole colliders to keep web visuals and walkability consistent. Recovery/interaction remains beside the cart, inside the original 6m bubble. Stools remain low decoration. |
| Clues/release | Unity picks from nine actual clue anchors and six patrol lines, collides clue positions at radius .5, chooses one of three fixed west-bank releases. | Expose raw/fitted clue pools and patrol lines. `level.quest.release` fixed to x=474.9, z=294/366/398, nx=-1, nz=0. Quest amenities retained. |
| Old story | Unity destroys free-standing house door and hides bag/hairpin/released lantern. Web built shrine/old ferry collision set. | No old shrine geometry (`fuses=[]`) or ferry-container colliders in default map. S02's updated QuestProps builds current lanterns and optional bikes/machines only; its unused old helper definitions are not active scene objects. |
| Ground stack | Unity CityImporter uses depth bias: street -1/-1, ramps -2/-2, markings/zebras -3/-4; head recess +1/+2. Web lacks those biases. | Port exact polygon-offset stack, including both zebra builders and head recess. Collision elevation unchanged. |
| City light | Unity remaps street lights to cold white (.64,.70,.75), alley to neutral (.82,.80,.74), preserves pier pink. Starting web has orange street lighting. | Port these source colors; orange reserved for carts/real lanterns/fire. City window/strip/basic light materials dim to 5% in blackout; street sources turn off. |
| Failed show | Starting web autonomously repeats 3 fire + 3 water shows. Unity Night 1 is quest-timed sputter/LED extinction/blackout. | Visual-only authoritative-age API: pulses at 4.2/5.15/5.95s, strengths 1/.72/.45, smoke, LED wipe at 8.5..13.3s, blackout at 14s. No autonomous water/fire during active Night 1. |
| LED | Unity has gold/green/cyan/blue/violet/pink/white; hold 7s, sweep 2.5s, soft head-to-tail extinction. | Seven source colors, fragment-level tail-to-head color sweep and 2m extinction edge. Existing above-deck mask remains. River LED reflection switches off during blackout. |
| Dawn/ember | Unity has t^1.8 dawn, east warmth, fog -55%, visible mouth ember with camera-depth pull. | Normalized dawn hook drives sky, ambient, moon/stars, fog and water. Seven bounded ember sprites (core/glow/halo/four licks), reused fire light. Camera-ray pull up to 35m preserves screen alignment and size, so the ember stays on the snout. |
| S04 request | Four static locker/desk/stool instance buffers had district-wide bounds. | Integrated `splitStaticInstances(mesh,160)` only for those immutable buffers. Final fixture has 74 furniture chunks with radius <60m; lamps/dynamic actors retain their own references. See S04's report for performance claims. |

## Checks actually run

`node tools/verify-s01-map.mjs` — PASS, including live actual-source comparison, fixed city consistency between round seeds 48271/92734, preserved amenities, removed old colliders, all Night 1 visual timing boundaries and source height profile. [Detailed results](S01-evidence/map-checks.json).

Production `Level.collide(radius=.3)` tested on a dense 1m west-bank routing graph, all edge midpoints and continuous route samples every 0.2m. No teleport or frozen-AI gameplay claim: this is geometry verification, with no AI in the fixture. Eighteen routes pass from the spawn vicinity:

| Destination | Route length |
|---|---:|
| VIEW / clear viewpoint | 89m / 89m |
| Keeper starting anchor | 59m |
| Stall 0 / 1 / 2 recovery vicinity | 32m / 142m / 254m |
| Nine clue anchor vicinities | 82–325m |
| Three river interaction fronts | 271m / 199m / 167m |

Endpoints are within 0–0.65m of exact target coordinates, well inside gameplay interaction radii. The source collider nudges two clue anchors, notably (472,480) → (471.337957,480); no building was moved to accommodate it. Both bridge lanes at d=±10m pass **3,036 samples each**, step .25m, maximum adjacent deck elevation change **0.011071m**. These checks establish traversal of both approaches and the full deck, not a high-speed bike gameplay run.

![Collider-tested west-bank routes](S01-evidence/west-bank-routes.png)

`node tools/verify-s01-visual.mjs` — PASS at High and Low, **25 image captures**. Uses real World/Level/materials and existing local textures/GLB, no external networking or microphone, static labeled map fixture. Checks zero shader/runtime errors, no non-stall light emitters after blackout, stable orange texels `[255,140,50]` across updates, preserved height alpha, exact road stack, seven ember sprites aligned to snout, stable scene object count over 20 state resets, repeated disposal with zero leftover world point lights. Fog: .00054 → blackout .001296 → full dawn .0005832; reset returns .00054. [Full visual results](S01-evidence/visual-checks.json).

The first capture attempt was interrupted by shared-checkout HMR; the verifier now supplies Vite's required `injectQuery` helper without the HMR client. Final evidence comes from completed High/Low passes after this isolation fix, not from partial screenshots.

![Safe cart after blackout](S01-evidence/high-safe-stall.png)
![Clear west-bank viewpoint](S01-evidence/high-clear-view.png)
![Dawn ember at the dragon head](S01-evidence/high-dawn-ember.png)

`npm run build` — PASS on the combined checkout. Bundle-size warning remains (>1200kB); no build failure. `git diff --check` for S01-owned changes — PASS. Build is a compilation/integration check of the then-current shared checkout, not full demo acceptance.

## Integration and exact remaining boundary

Ready API/call order/teardown and S04/S05 requests are in [S01-INTEGRATION.md](S01-INTEGRATION.md). S02 already calls `world.setNight1State` from updateNight and retains amenities. S01 never edits main/game/config/QuestProps or the other streams' reports.

**S05/S02 action:** shift the bánh-bao vendor line to x=451: `bao:[[451,560],[451,584],[451,608]]`, keep rowdy/rest at `[450,550]`. Final map checks found 2 swept collisions on the original x454 route near z589.75/590; replacement passes 579/579 samples at 0.25m spacing with ±0.8m width/radius .2. Pass explicit `anchors` in the central constructor. Rowdy's cord at z548.5 aligns under the current awning. S01 leaves this cross-owner change as an exact integration request.

The active web layout and environment hooks are delivered. This does not assert pixel-identical rendering to Unity: the engines retain separate material pipelines, procedural facade detail/LODs, bloom and atmospheric mist. Unity's CND volumetric river-mist/flashlight shader and LED halo point grid are not copied here. Web uses its existing fog/lightmap/bridge materials and pooled sprite effects. No new model was downloaded or selected. No actual Unity render was run, because opening the source project would write import/cache state into the read-only source volume.

No phone, real-device controller/bike, internet multiplayer, voice, or full Prologue-to-ending validation was performed by S01. Those are combined S02/S03/S04/coordinator acceptance boundaries. The diagnostic page is available on the local dev server at `/src/web-demo/map/preview.html?quality=high` (or low), currently port 5191.

## S01 changed files

Existing owned files: `src/level.js`, `src/geography.js`, `src/world.js`, `src/city.js`, `src/dragon.js`, `src/dragon-head.js`, `src/sky.js`.

New S01 module/preview files: `src/web-demo/map/{layout.js,night-look.js,dragon-night.js,preview.html,preview.js}`. Tooling: `tools/verify-s01-map.mjs`, `tools/verify-s01-visual.mjs`. Reports/evidence: `docs/web-demo/S01-{REPORT,INTEGRATION}.md`, `docs/web-demo/S01-evidence/`.

The import of `src/web-demo/render/static-instances.js` consumes S04's ready module; S01 does not claim ownership of that implementation. All other streams' and pre-existing untracked work was preserved.
