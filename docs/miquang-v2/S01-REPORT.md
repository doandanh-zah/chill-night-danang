# S01 — Mì Quảng V2 city repair and anchors

Base **e153ad058f0a7024e8dfb075e19fff33a0e41e71**, isolated `/private/tmp/chillnight-miquang-v2-20261109/s01`, branch `codex/miquang-v2-s01`. Contract revision1; exactly three shared team lives remain central/S02 authority. No character/story/economy/life implementation in this stream, no main/game/contract edits, no deployment or provider changes. Old checkouts/WIP preserved.

## Reproduced city defects and fixes

1. **Zero-width baked footprint spikes produce fake wall curtains and wrong party-wall trimming.** Example `infill/138/2293` has a collinear outward run toward `(169.635,825.2)` and retraces it, occupying no interior there. It generated an elevated panel in clear space, then hid a real neighbouring wall. Normalizing the rings removes redundant/retraced vertices at a 4mm tolerance, preserves IDs/height, and remaps frontage indices to actual edges. **13,510 redundant vertices removed across10,786 buildings**, maximum per-building footprint area change **0.12m²**. Render and collider both consume the same cleaned CITY.buildings. The raw coherent OSM/street data pair remains unchanged and checksummed; no alternate production map is spliced in.
2. **Collinear same-side outlines were treated as party walls.** `exposedBuildingEdges` now requires opposing footprint interiors before trimming a shared wall. Same-side boundary tests retain an exterior skin; genuine adjoining squares still remove their party wall and preserve unequal-height upper parts.
3. **Winding disagreed with supplied normals.** GeoBuilder.quad now chooses triangle order from its normal. Before-control city shell geometry has **156,983 reversed triangles**; after has **0 reversed nondegenerate triangles**. Walls and roofs use **FrontSide**, not a global DoubleSide workaround. Near-collinear roof triangles can reverse again when double coordinates become Float32; the packed roof geometry gets a final orientation pass and removes zero-area roof faces. Two zero-area wall triangles remain, produce no visible area and have finite bounds; they are recorded rather than counted as missing walls.
4. **Culling ambiguity removed for structural skins.** All400 wall/roof meshes have `cityShell:true`, `keepVisible:true` and stable diagnostic names `city-walls/city-roof`; native frustum remains. Details retain their distance/tiny culling. This implements S04's request without importing or editing its culler.
5. **Backwards signs.** Facade sign atlas U direction now follows the outward face frame, fixing mirrored Vietnamese shop text after winding is corrected.

Existing continuous terrace/shophouse facade detail becomes visible coherently: shutters, grilles, painted portals, striped awnings, floor ledges, balconies and roof utility detail. The district retains Cầu Rồng, APEC, museum, M Landmark/Courtyard, Novotel, city hall and bridge silhouettes from the coherent city. This is a geometry/closure repair with existing licensed/procedural architecture, not newly downloaded photogrammetry or selected character art.

## Matched visual proof / GPU handoff

`node tools/miquang-city-visual.mjs` PASS. Base algorithms come from e153ad0; before-control replays its raw rings, shared-edge/winding/roof order and DoubleSide shell. Both controls use the same V2 level/neutral .85 dawn diagnostic lighting/camera, with common diagnostic tags and sign-UV fix. This isolates city geometry, not whole production gameplay. Five matched cameras per variant plus24 headings at a collision-clear street point; zero page/shader errors, finite shell bounds. Before211,710 shell triangles / after196,307; lower count is reduced redundant wall geometry, not a measured FPS result.

Primary reproduction camera **(158,12,817)** looking at **(166,6,836)**, source building example above. Both camera feet are outside solids. [Before](S01-evidence/before-repaired-house.jpg) / [after](S01-evidence/after-repaired-house.jpg) show fake hanging walls replaced by closed, detailed street facades. Also [street before](S01-evidence/before-street.jpg) / [street after](S01-evidence/after-street.jpg), [roofs before](S01-evidence/before-roofs.jpg) / [roofs after](S01-evidence/after-roofs.jpg), [bridge/APEC](S01-evidence/after-bridge-apec.jpg), [skyline](S01-evidence/after-skyline.jpg). Exact cameras, source identity, counts and every heading in [visual.json](S01-evidence/visual.json).

The geometry defect is reproducible independently of postfx and tiny culling. This does not prove the previously reported device-specific moving black panel had only this cause; S04 retains that separate gate. No phone FPS, physical device, active chase or new item-art acceptance claim.

**GPU released to S04:** `S01-GPU-DONE.json` written after final check; browsers closed and no more GPU work planned by S01. The later anchor/query work is CPU only.

## V2 world and anchor contract

`generateMiquangLevel(seed)` gives a fixed coherent city across seeds, removes Night1 overlay/carts/altars/ferry containers/old quest drops. Historical generator remains for archived references, does not define V2 gameplay. S02 must call the V2 generator explicitly; current branch's old main is not claimed to be V2 integrated gameplay.

`buildMiquangAnchors(level)` returns the exact frozen-contract envelope:10 distributed shops on both banks, six nearby cash sites, six tourist sites, two4×4m kitchen setup areas, a4×4m altar apron before Cầu Rồng at **494,628** (approach491,631), five party respawns, road-only vendor and two convoy polylines. No lives/economy/quest mutation. No old soul/Cô-Ba identity, name-book, egg actor or story selection is added.

`createMiquangWorldQueries(level)` supplies host-only swept collision/LOS/verified sidewalk escape callbacks. Never serialize functions into snapshots. Routes21/119/371 points are open and must brake/reverse at ends; S05's current implementation supports this. S07 kind mapping/mobile vendor ID and exact S02/S08 calls are in [S01-INTEGRATION.md](S01-INTEGRATION.md). These modules use stable IDs and current colliders; final C2 station/shop prop footprints must respect the approved approaches when root adds dynamic collision.

## Actual CPU/build checks

- `node tools/miquang-city-verify.mjs` PASS: coherent pair SHA, deterministic ring cleanup, frontage indices, same/opposite-side fixtures, quad winding fixture, new version, no V2 legacy overlay. **40 spawn-offset samples** (5 sites×8), **243 setup-grid samples**, **11,473 rider-envelope samples** and **41 nearby reachable sidewalk escapes**. All shops/cash/tourists/kitchen/altar/respawns connected to the spawn component and outside buildings/water/traffic. Six distinct cash positions; no duplicated pile coordinates. [cpu.json](S01-evidence/cpu.json) includes all actual anchors and IDs.
- `node tools/verify-s01-map.mjs` PASS via explicit V2 dispatcher. Raw Unity/Night1 occupancy byte equality is no longer asserted for intentionally repaired V2 geometry. Coordinator should update old CI step wording; the V2 suite checks its replacement contract rather than skipping map validation.
- `node tools/verify-streets.mjs` PASS: 0m² carriageway/sidewalk invasion, minimum clearance3.094475m,277 building and178 sidewalk samples; original baked parcel overlap residuals inside prior millimetre tolerances.
- Existing S05 corridor test and S04 CPU bounds/ownership suite PASS; these are compatibility checks, not old gameplay being retained as the V2 objective.
- Existing S02 quest-logic, game-regression, main-lifecycle, input-reset and warmup suites PASS for compatibility with the historical entry.
- Vite build with worktree-local cache config PASS (bundle-size warning remains), `git diff --check` PASS. No installs; node_modules is a read-only shared symlink. Standard build still compiles the base main entry; actual V2 generator/world was compiled and exercised in the diagnostic browser fixture, anchor/query ESM imported and tested by CPU suite.

## Sources, limits and next checks

Coherent on-disk pair remains SHA256 `18b66482b257d518675bd4ef42070bd4a82dc63e38e54ee955129e17bdd81838` (map) and `250129a4ff15da434021d433e3fbc5e93f68dbf386aefdc66d8454543b8975b3` (streets). Map version **danang-6-miquang-city-3362b5ec7800-f6ad839a3605** signals new derived geometry/collision. Web coordinates remain x east/z south.

The city photo reference in BRIEF, [Đà Nẵng city portal](https://danang.gov.vn/web/dng/-/pho-phuong-da-nang-yen-binh-trong-buoi-sang-dau-nam-moi), returned403 on this attempt; no claim to have inspected or shipped its images. Existing architectural references/provenance in repository and actual source geometry were used; final landmark likeness/art polish remains a visual-review boundary. No copyrighted street photograph is bundled.

Root must integrate S01 exact head with S02/S04/S05/S06/S07/S08/C2, adapt shop kinds, keep vendor ID `street:banh-bao`, add final prop colliders while preserving approaches, and run the active chase/economy/cooking/altar loop plus rider/convoy interception. Physical-device performance, selected models, intelligible licensed vendor call and completed props are other-stream acceptance gates. No merge/deploy here. Only owned city files, test tools, reports and selected evidence are staged/committed.

## CPU follow-up: fuel and selected vendor route

Fuel anchors are a separate additive export with four approved finite wood/coal pickups; see [S01-FUEL.md](S01-FUEL.md). Existing envelope/action protocol remains. S07/S03/root integrate seeding/proximity and optional snapshot locations.

Selected vendor default is now the **790.16m /21-point bridge route**, actual S05 CPU round trip158.6s, maximum12m/s, not the rejected5.5km citywide patrol. Original352m local route remains explicit fallback. See [S01-VENDOR-ROUTE.md](S01-VENDOR-ROUTE.md) for route-option distinction, bottlenecks, full swept collision/grade proof and cross-owner runtime source hashes. Raw map/road files and city mesh source are unchanged by this follow-up; no GPU run.
