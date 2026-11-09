# S06 CPU audit — the +42 fallback-player textures are expected bone palettes

**Conclusion:** the S04 delta is exactly consistent with seven additional fallback player actors, six cloned skeleton palettes each. These are tiny animation data textures, not 42 new copies of the image maps. The delta alone is not evidence of a leak and does not establish the cause of the reported High 8-torch p95≈18ms/max≈38ms. No runtime/asset optimization was applied.

## Evidence and boundary

Actual `public/assets/models/realism/player.glb`: 8,625,104 bytes, SHA256 `fae1ddbcc272ffef1bdbf7362032ccb3f9307fa2c39b7274ad1213fe3f9791d3`. It contains **six** skinned mesh nodes (body, brows, low-poly, clothing, shoes, hair), all referencing **skin 0 with 53 joints**, and 8 embedded images. Three installed is 0.186.1. The actor adapter inspected here has SHA256 `e66f8d360186d734ed851afe462feb9026083f71dbb6e91ba5f3e6b186fbfa0f`, identical to the adapter at root's frozen `a3242aa`.

The S04 fixture really creates seven extras with `createMiquangActor({kind:'player',appearance:{index:i+1},...})`; it does not pass `appearance.color`, so this path does not even enter the optional per-instance clothing tint clone. SkeletonUtils/Mesh cloning preserves geometry/material references, and MeshStandardMaterial.copy preserves map/normalMap references even when the optional tint material is cloned.

A small CPU-only probe parsed the actual GLB geometry/skin/clips, removed image references solely to avoid DOM decode, cloned **two** independent actors and inspected object identities. No renderer/WebGL context, browser, GPU upload, Blender, performance benchmark or full verifier rerun was used. It completed in about 0.15 s process wall time; that is an audit execution observation, **not** a skinning/frame-time benchmark. JSON: `s06-evidence/bone-texture-cpu-audit.json`. The disposable probe script is retained only in ignored local staging at `raw/miquang-actors/bone-texture-audit.mjs`.

## Why six palettes per actor

GLTFLoader caches skin 0 and binds the original six meshes to **one** Skeleton. `SkeletonUtils.clone()` then iterates every SkinnedMesh and calls `sourceMesh.skeleton.clone()` separately. The observed clone therefore has **six Skeleton objects**, each with 53 bones, but only **53 actual Bone objects** in that actor. All six palettes reference the same ordered cloned Bone objects and shared immutable inverse-bind matrices. Another actor gets a different set of 53 Bone objects.

The WebGL renderer lazily calls computeBoneTexture when a skinned mesh's skeleton has none. `renderer.info.memory.textures` counts these GPU texture resources; it is not a byte counter. Seven extra visible actors with all six submeshes submitted therefore predict **7×6=42** extra bone textures. This matches the reported count without assuming any image-map duplication. GPU counters were not remeasured in this audit.

## Payload arithmetic — not physical RAM measurement

For 53 joints, initial boneMatrices is 53 × 16 float32 = 3,392 bytes. Three's computeBoneTexture rounds the palette to 16 × 16 RGBA float texels: 16 × 16 × 4 channels × 4 bytes = **4,096 bytes**. It replaces the initial array, and texture.image.data aliases that same replacement boneMatrices array. **Do not count a second 4 KiB CPU image array or add the old 3,392 bytes as retained steady-state data.** DataTexture has no mipmaps here; WebGL maps RGBA/FloatType to RGBA32F.

| Scope | Palette count | CPU array payload | GPU texel payload estimate |
|---|---:|---:|---:|
| One fallback actor now | 6 | 24 KiB | 24 KiB |
| Seven added actors | 42 | 168 KiB | 168 KiB |
| All eight actors now | 48 | 192 KiB | 192 KiB |
| Eight actors, one palette each, if implemented | 8 | 32 KiB | 32 KiB |

The seven-actor delta is 336 KiB **logical CPU+GPU payload**, not a measured 336 KiB physical-RAM increase. JS wrappers/reference arrays, driver bookkeeping/alignment, transient upload copies and browser allocations are excluded. On unified-memory hardware, summing logical CPU/GPU storage is not a reliable physical-RAM measurement. No heap/VRAM profiler ran. The eight image maps remain bundle-shared; their separate decoding/storage is not multiplied by this 42 count.

## Can one actor's six meshes share a skeleton safely?

**For this exact fallback: yes, it is a plausible optional cleanup.** CPU inspection found identical ordered Bone references, inverse-bind values/array, bind matrices, mesh world matrices and attached bind modes within each actor. In temporary in-memory fixture clones only, reusing that actor's first Skeleton for all six meshes produced identical palettes and max sampled vertex error **0** at idle 0.3 s, walk 0.2 s and run 0.25 s (18 sample vertices per pose, three per submesh). Actor B's Bone objects were disjoint, and its pose stayed unchanged while actor A advanced. This is a limited functional probe, not a GPU/material/full-animation acceptance test.

If an owner later implements it:

1. Group only within one freshly cloned actor, preferably by original source-skin identity, and require matching ordered **Bone object references** plus inverse-bind compatibility. Matching names alone is insufficient. Do not coalesce across actors or blindly across separate High/Low rig trees.
2. Preserve each mesh's bindMatrix/bindMatrixInverse and bindMode. This GLB needs no arbitrary switch to DetachedBindMode. Its bind/world matrices already match; other future assets may not.
3. Coalesce before first render/palette upload. Dispose any already allocated superseded palettes; otherwise the optimization can introduce the very lifetime issue it is trying to avoid. Keep a per-actor Set of owned unique Skeletons and dispose once at teardown. Never dispose or reuse a live template/another actor's palette. Inverse-bind arrays are currently shared read-only; do not recalculate/mutate shared inverses in place.
4. Verify independent poses, sampled deformation/all important clips and teardown on a later authorized run before claiming it shipped. None of this source change was made now.

Potential saving at eight actors is **160 KiB CPU arrays + 160 KiB GPU texels**, and palette flattening/update/upload resources could drop 48→8. Skeleton.update matrix products could drop 2,544→424 per frame when all six submeshes of eight actors are submitted. Bone hierarchy objects and AnimationMixer work are already once per actor, not six times; draw calls, vertex count and vertex-shader skinning remain unchanged. No frame-time benefit has been measured, so this is **low priority for memory alone**, to consider only if a later profile shows Skeleton.update/palette uploads worth addressing. Do not promise removal of p95/max spikes.

## Lifetime / leak statement

Current animatedClone teardown traverses the cloned meshes and calls skeleton.dispose. Skeleton.dispose disposes its boneTexture and sets the reference null. A CPU DataTexture-event check on the six allocated palettes emitted six disposal events total even when dispose was repeated. This confirms the source-level release path/event behavior; it is **not** a repeated-round GPU memory test. Calling the +42 population delta a leak would require separate evidence of resources retained after actors/rounds are disposed, which this measurement does not provide.

## Installed primary-source pointers

- `src/miquang/actors/index.js:37-43`: per-actor clone/mixer and skeleton teardown; 59-61 optional tint.
- `node_modules/three/examples/jsm/utils/SkeletonUtils.js:392-423`: per-mesh Skeleton clone, reused Bone mapping within the actor.
- `node_modules/three/src/objects/Skeleton.js:199-221,232-264,dispose`: palette flattening, clone and padded DataTexture creation/release.
- `node_modules/three/src/textures/DataTexture.js`: nearest filtering, no mipmaps, image.data storage.
- `node_modules/three/src/renderers/webgl/WebGLObjects.js:46-54`: update once per Skeleton identity per render frame.
- `node_modules/three/src/renderers/WebGLRenderer.js:2696`: lazy bone-texture creation.
- `node_modules/three/src/renderers/webgl/WebGLTextures.js`: RGBA/FloatType→RGBA32F; texture resource counter.
- `node_modules/three/examples/jsm/loaders/GLTFLoader.js:4255-4297`: cached skin dependency and identity bind.
- `node_modules/three/src/materials/MeshStandardMaterial.js:418,433`: image map references retained on material copy.
- S04 `tools/s04-render/miquang-game-frame.mjs:27-29`: seven player render fixtures.

Only this report and its CPU JSON evidence were added. No runtime/model/manifest, GPU marker or benchmark source was changed.
