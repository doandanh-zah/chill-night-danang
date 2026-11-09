# S01 V2 city — ready for integration

Base e153ad058f0a7024e8dfb075e19fff33a0e41e71, branch codex/miquang-v2-s01. Only city/map ownership; no main/game/contract modifications.

Shell tags for S04: `mesh.userData.cityShell=true`, `mesh.userData.keepVisible=true`, names `city-walls` / `city-roof`. Native frustum remains enabled. These are the solid massing meshes, not signs/glass/details. World GeoBuilder aligns winding with normals; wall/roof use FrontSide. Ring cleanup removes zero-width out-and-back curtains for both visuals/collision, remapping frontage indices. Shared-wall trimming requires opposite interiors. Roof winding is checked after Float32 conversion. 400 shell meshes audited, 0 reversed nondegenerate triangles; exact evidence in S01-REPORT.md. GPU released: S01-GPU-DONE.json exists, owned browser fixtures closed; CPU-only work remains.

S02: call **once at level construction**, before World:

```js
import {generateMiquangLevel} from './level.js';
import {buildMiquangAnchors} from './miquang/city/anchors.js';
import {createMiquangWorldQueries} from './miquang/city/queries.js';
const level=generateMiquangLevel(seed);
const anchors=buildMiquangAnchors(level);
const streetWorld=createMiquangWorldQueries(level);
// World(scene,level,tex,quality), then inject anchors into S07/S08.
// S05 receives routes:{vendor:anchors.vendorRoute,convoys:anchors.convoyRoutes}
// and world:streetWorld in its HOST context, never in serialized snapshots.
```

Use the V2 generator explicitly. Historical generateLevel/old fixtures remain available, but V2 has no Night1 overlay/altars/safe carts/old quest drops. The navigable district is 1600×1200m across both banks and Cầu Rồng, not a west-bank quest strip. No S02-owned MAP dimensions change is needed. Do not call old setNight1State for V2. Lighting/flashlight policy is S04/S02-owned; this change supplies city geometry and anchors, no active ghost/economy/life rules.

Envelope exactly follows CONTRACT: `{shops,cashSites,tourists,kitchenSites,altar,vendorRoute,convoyRoutes,safeRespawns}`. Object points `{id,x,z}`, shop/altar approaches `{x,z}`, altar heading in radians. Actual full data in S01-evidence/cpu.json. IDs: `water-bach-dang`, `ingredients-tran-phu`, `cookware-west`, `fuel-west`, `altar-supplies-west`, `water-east`, `ingredients-east`, `cookware-east`, `fuel-east`, `altar-supplies-east`. Six cash sites, six tourists, two kitchen sites (4×4m clear), five respawn sites, altar centre **494,628**, approach **491,631** on the public apron south of the west bridge mouth. Shops are clear decorative counter footprints radius~.65m with clear 1.8m approaches; root should add matching final-asset colliders only after placement, preserving approaches.

S07 adapter (matches its report): map `water→drinks`, `cookware/fuel→kitchen`, preserve ingredients/altar. Add S05 mobile shop `street:banh-bao`, kind vendor; its moving pose is owned by S05, not a static guessed anchor. Pass IDs through unchanged. S08 accepts both kitchenSites and altar approaches directly. Root/S02 own placement-collision updates for completed station props; world queries read the current Level colliders/dynamic obstacles.

Selected vendor route21 points, 790.16m across Cầu Rồng; convoy routes119/371. These are **open** polylines. Vendor spans are at most64m after independently swept road/collider-safe smoothing; convoy edges remain at most4m. Original local route is an explicit fallback; rejected citywide option is diagnostic only (see S01-VENDOR-ROUTE.md). Reverse/brake at endpoints; do not interpolate last→first through houses. Swept rider envelope: centre radius.8m + wheel/end radius.35m at ±.9m, sampled every.25m, all on roads. Queries export `canMove(from,to,{radius})` (radius 0.1–0.8m, swept .25m), `lineOfSight(a,b)`, `escapeFor(actor,route)` returning an actually reachable off-road sidewalk within8m or null. Missing sidewalk should keep convoy disabled per S05 contract, never fabricate a safe exit. Five safeRespawns pass all eight party offsets; 243 kitchen/altar setup samples and 11,473 rider samples pass. Actual S05 CPU motion completes the selected vendor round trip in158.6s at up to12m/s, with3 derived slow windows, not every navigation point. Pass `heightAt:(x,z)=>level.heightAt(x,z)` to S05 view/actor placement for the elevated bridge; endpoint cues should name the bridge approach, not an unverified road crossing. No GPU rerun.

Fuel: additive `buildMiquangFuelAnchors(level)` in `./miquang/city/fuel.js`, four finite pickups; see S01-FUEL.md. S03 optional fuelSites validation must land before S07 host seeding is enabled. Existing take_item only.

MAP_VERSION: **danang-6-miquang-city-3362b5ec7800-f6ad839a3605**. Disk OSM/street pair unchanged and hash-verified; deterministic 4mm ring repair is signalled by this new map version. Source manifest occupancy-byte equality from old Unity/Night1 is intentionally superseded, not silently claimed. Existing `tools/verify-s01-map.mjs` dispatches to the V2 city suite for this version; root should rename the CI step's old Night1/Unity label when updating central workflow for V2.
