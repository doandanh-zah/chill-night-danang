# S04 render integration — V2

Checkpoint e153ad058f0a7024e8dfb075e19fff33a0e41e71; current validated runtime source436efd0c7edd3351e4f3598a3a3e356a6132587c. No changes to Game, main, world, city or actors. Coordinator integrates the torch adapter; this branch alone does not change the active game's torches. The compatible PostFX update supplies light analog texture by default. Final GPU measurements supersede initial pending notes below; see S04-REPORT.md and S04-evidence.

## S02 exact hooks

```js
import { createFlashlightPool } from './miquang/render/index.js';

// Game constructor: replace the old flashlight and remoteLights creation.
this.torchPool = createFlashlightPool({
  scene: this.scene, camera: this.camera, quality: this.quality, maxPlayers: 8,
});

// Each visual frame AFTER camera application and actor pose updates.
// Use the current V2 authoritative visibility/alive state; these are illustrative
// adapter fields, not new gameplay state or packet IDs.
this.torchPool.update({
  local: { on: localTorchIsOnAndActorIsVisible },
  remotes: remoteActors.map(actor => ({
    id: actor.id,
    on: actor.torchIsOnAndActorIsVisible,
    origin: actor.lightOrigin,
    direction: actor.lightDir,
  })),
});

// Game.destroy/replay: replace the old light/target removals.
this.torchPool.dispose();
```

Remove the old local intensity update and old remote light assignment loop. Do not keep both pools or modify pool light `.visible`, parents or layers; off means intensity zero. No old Math.random flicker. Local default uses current camera world transform and a small hand offset. For bike/spectator/alternate actor cameras, supply both `{origin,direction}` explicitly or turn local off; no automatic gameplay policy is inferred here.

`origin` and `direction` accept Three Vector3, `{x,y,z}` or `[x,y,z]` in WORLD space. Direction need not be normalized; invalid/nonfinite/zero poses disable that light. `on` must be boolean true. A unique string id gives stable remote slot ownership; disconnected/omitted peers release slots, duplicates ignored. Max 7 remotes plus local. Pool supports all 8 on Low/Medium/High; quality does not secretly remove teammate illumination. No shadows/cookies/extra render passes. Fixed lights are present before the coordinator's renderer.compileAsync warmup, including initially off lights.

No network authority, snapshots or gameplay version changes. Pool consumes only rendered poses; it must never gate AI, collisions, noise, capture, timers or team lives. Calling update after dispose is harmless; disposal is idempotent and removes lights/targets without reparenting/disposal of the camera or actor assets.

## S06 actor hook

After `actor.update(pose,dt)`, expose `lightOrigin` and `lightDir` in world coordinates (the existing PlayerView already does this). S02 can pass those directly. Actual illumination comes from the pool; keep any visible dust/lens beam subtle and transparent. Standard, Physical and Lambert materials receive native spots, including materials patched by world.patchLightmap. Basic/unlit materials will not acquire lighting; convert actual surface art in its owning stream if necessary. No patchLightmap/onBeforeCompile/cache-key changes are required. Do not tie actual torch updates to actor geometry LOD cadence.

## S01 facade hook

```js
import { preserveFacadeVisibility } from '../render/index.js';
preserveFacadeVisibility(finishedBuildingRoot); // once on creation, all LOD children
```

Equivalent existing `mesh.userData.keepVisible = true` is supported. This opts visible shell meshes out of subpixel detail culling. Native frustum, application visibility/layers, materials, collision and wall sidedness stay owned by S01. Transparent/alpha-tested/transmissive materials now opt out automatically, including material arrays. `resetTinyCulling(scene)` remains the camera/layer ownership reset hook. This cannot manufacture missing geometry, fix reversed normals or repair collisions; S01 owns those actual wall fixes.

## Validation boundary

`node --test tools/s04-render/miquang-render.test.mjs` and `node tools/s04-render/verify.mjs` pass CPU checks. `node tools/s04-render/miquang-light-probe.mjs` is guarded by S01-GPU-DONE marker (or explicit coordinator grant). It uses a labelled synthetic PBR+lightmap receiver fixture; its result is not V2 gameplay acceptance. Integrated before/after must use identical actual movement, current AI, scene, quality and dimensions, identify the exact combined head, and report captures/AI movement rather than freezing them. Viewport/CPU throttling is not real-phone FPS. Shader camera UV warp remains absent; existing postfx is unchanged.

## Analog/VHS addition — ATMOSPHERE.md adopted

Read owner addition baba01c at coordinator/docs/miquang-v2/ATMOSPHERE.md. Existing four-argument PostFX constructor and render(t,fear,hit,dead) remain compatible. Default is light, observable grain/scan/color bleed; no extra pass, bloom or barrel distortion. Small horizontal tracking/colored sampling stays within half-texel bounds. Only world canvas is processed, never DOM HUD/modal/mic. No gameplay or actor IDs are added.

```js
import { ANALOG_PRESETS } from './miquang/render/index.js';
// Optional fifth argument at creation; S02 owns persistence/settings UI.
const post = new PostFX(renderer, scene, camera, quality, {
  analog: { enabled: true, intensity: ANALOG_PRESETS.light, reducedMotion },
});
// Live settings change; light=.35, retro=.7, off=0 (or enabled:false).
post.setAnalog({ enabled: true, intensity: ANALOG_PRESETS[selectedMode], reducedMotion });
// Accepted event uses INTERNAL last-render clock. Do not pass game/network time.
post.triggerAnalog('threat'); // also 'capture' or 'stress'; returns accepted boolean
// Once at pause, once before resume, and on round replacement/replay if reusing
// PostFX. Clears queued events/envelope/old clock. No stale high-stress edge.
post.resetAnalog();
// Existing disposal unchanged; all analog methods harmless after dispose.
post.dispose();
```

Triggers are visual-only, no acknowledgement/network/replayed snapshot side effects. Global cooldown6s; one smooth0.36s envelope. Sustained render fear/stress >=.75 triggers only once until below.4 and a new rising edge after cooldown. A reset disarms this automatic edge until calm, while explicit fresh events remain allowed. Low quality and reduced-motion use static mild grain/scan, zero chroma offset/tracking/burst. Changing reducedMotion live is immediate. The system matchMedia preference is read at construction; S02's media-change listener should call setAnalog with the new boolean (and persist only a deliberate override). Set enabled:false/intensity:0 for completely clean output; turning off cancels a pending burst.

CPU `node --test tools/s04-render/miquang-analog.test.mjs tools/s04-render/miquang-render.test.mjs` passes8 cases including20/30/60/144fps envelope/cooldown, stress gating, bad clocks/parameters and resume/reset. GPU fixture tools/s04-render/miquang-analog-preview.html has Off/Light/Retro, reduced-motion, event and route-camera controls; it is a map fixture without gameplay/AI. GPU regression and Low/High ×1/8 light/off/light/burst benchmark remain gated by S01 marker. Earlier statement 'existing postfx is unchanged' applies only to the initial torch commit and is superseded by this owner-requested addition.

Absurd render times (<0, >1e9 seconds, NaN/Infinity) are ignored without advancing/poisoning the cooldown clock or generating a stress edge. Grain phase wraps every1024s and stays below12288; normal frames recover after invalid clocks. The unused legacy time uniform is bounded too. This hardening is not evidence about the previously reported black panel.

## Measured overlap and material optimization follow-up

Source436efd0c7edd3351e4f3598a3a3e356a6132587c supersedes the initial unoptimized pool. All8 torches stay allocated/illuminating on all qualities; local intensity stays36. Parallel remote beams share energy continuously: full sharing within2m/10degrees, smooth fade to no sharing by4m/30degrees. Distant/divergent torches retain27 each. No dt/time API change. Stable slots/reorder and co-located disconnect retain the same cluster energy. GPU receiver movement at0.05m steps has max normalized luma change0.00654 (no hard boundary step); disconnect luma identical. This is a synthetic receiver observation, not moving-avatar gameplay proof.

Native r186 spotlight BRDF now skips zero contribution only. Pool creation leases compatible Standard/Physical/Lambert/Phong material hooks already in the scene; previous onBeforeCompile runs first, original program key is retained with a version suffix, lightmap/shadows/cookies remain intact. No global ShaderChunk mutation. Unknown revision/layout or already-expanded custom shader stays native. Clones do not inherit the hook; register final late actor/LOD roots once:

```js
// S02, after attaching a final actor/loaded LOD/material replacement:
this.torchPool.prepare(actor.root);
// Optional diagnostic fallback at pool construction:
createFlashlightPool({scene,camera,quality,maxPlayers:8,optimizeMaterials:false});
// Advanced S01/S06 standalone use, if not using the central pool lease:
const lease = prepareTorchMaterials(finalRoot);
lease.restore(); // on owner teardown, idempotent
```

Pool.dispose restores its material leases automatically, and refcounts nested leases/shared materials. If a later owner replaced hook/cache callbacks, neither callback is overwritten on restore. Avoid preparing every frame. No direct world/characters edit is needed: the central pool can register roots. TORCH_SHADER_SUPPORT exports Three revision/layout status. CPU tests use actual world.patchLightmap, cache key, shared lease, clone and late-owner teardown. Native-vs-optimized receiver pixels for1/8 active lights at High/Low differ at most1byte/channel, with no pixels differing>1byte. Final geometry costs are still a labelled static basecity fixture until combined S01 source is available; do not claim actual integrated-city/V2 AI movement from these tests.

## Correct HDR shader warmup (CPU-only follow-up)

Use `const ready = await post.compileSceneAsync(scene,camera)` after final initial pool preparation, replacing the direct renderer compile call. It prewarms world shaders against composer.renderTarget1 (RenderPass readBuffer) and immediately restores caller target/cube/mip before awaiting. Keep S02's loading render guard and round/generation checks; false means PostFX was disposed. Failure propagates after restoration. This optional method preserves existing constructor/render/pool/disposal APIs. It does not cancel native driver compilation or prove faster startup.4/4 no-GPU tests passed; see S04-WARMUP-AUDIT.md for ac127a0 source findings, exact counts and validation limits.

## Pending actual V2 Game benchmark

S04-ACTUAL-GAME-BENCHMARK.md defines the next12case CPU-prepared harness and precise missing S02 DEV-only benchmarkV1 startSolo/setManualFrames hooks. No GPU launch until a fresh root grant after full-round freeze; old static city results are not actual V2 Game performance. No production source/API changes were made for this preparation.

Actual-Game attempt be83337/a52d146 was stopped and invalidated for raw street vendor coordinate sampling (NaN serialized as null, old guard failed open). S04-ACTUAL-GAME-ATTEMPT.md records partial data and CPU-only canonical streetSnapshot/finite-metrics fix;10/10 CPU checks including frozen S05 reducer sequence passed. No gameplay/source-owner patch or GPU retry. S04-ACTUAL-GAME-GPU-DONE.json releases the slot. Root must review/freeze/grant the corrected matrix separately.

The new root-authorized corrected matrix at80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6 is now completed12/12; S04-ACTUAL-GAME-RESULTS.md records finite canonical street motion, matching path, native Metal GPU timing, CPU/geometry/load/compile costs and limits. New S04-ACTUAL-GAME-80c20f9-GPU-DONE.json releases GPU; no further launch. This is solo Game plus7render-only avatars, not8network/phone/playthrough/guest-interpolation acceptance. High8 p95 total17.8–18.6ms needs headroom review; no runtime policy changes were made during the matrix.
