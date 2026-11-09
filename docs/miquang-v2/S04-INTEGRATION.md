# S04 render integration — V2

Checkpoint e153ad058f0a7024e8dfb075e19fff33a0e41e71; implementation 3a2a249b4557daca04b2cb12eb2415ce11f9f0e5. No changes to Game, main, world, city or actors. Coordinator integrates the adapter; this branch alone does not change the active game's torches.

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
