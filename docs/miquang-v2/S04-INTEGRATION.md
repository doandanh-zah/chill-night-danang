# S04 render integration — V2

Checkpoint e153ad058f0a7024e8dfb075e19fff33a0e41e71; torch implementation 3a2a249b4557daca04b2cb12eb2415ce11f9f0e5; analog/source follow-up e6119d9d17329d58e5393f9989523de717c094ba. No changes to Game, main, world, city or actors. Coordinator integrates the torch adapter; this branch alone does not change the active game's torches. The compatible PostFX update supplies light analog texture by default.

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
