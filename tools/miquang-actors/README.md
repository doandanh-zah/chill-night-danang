# S06 offline model tools

Sources stay on the owner's SSD. Stage copies under ignored `raw/miquang-actors/originals/`; never run an output path against the SSD source directory. N1/Cô Ba is withdrawn and must not enter this pipeline. No new model or paid software download is required.

```sh
# Read-only source inspection / compare with manifest's originalSha256.
node tools/miquang-actors/inspect.mjs 'raw/miquang-actors/originals/ghost_3d-inktober2019.glb'
'/Volumes/Extreme SSD/ChillNightDanang-realism/tools/Blender.app/Contents/MacOS/Blender' \
  --background --threads 2 --python tools/miquang-actors/build-ghost.py -- \
  raw/miquang-actors/originals/ghost_3d-inktober2019.glb raw/miquang-actors/ghost-built
node tools/miquang-actors/package.mjs
node tools/miquang-actors/manifest.mjs
node tools/miquang-actors/verify.mjs
# Optional read-only boundary check against S05's actual current module:
S05_DIRECTORY=/path/to/s05 node tools/miquang-actors/verify-street.mjs
```

`inspect.mjs` uses sharp to decode every embedded image; outputs structural inventory, not rendered appearance. `ghost-probe.py` and `geometry-map.py` are optional CPU diagnostics. `build-ghost.py` uses Blender 4.5.7 CPU geometry operations (21-joint geometric skin, authored motion, collapse decimation) and exports uncompressed GLB. `package.mjs` preserves all animation/skin/geometry buffer views while repacking only images, then restores attribution metadata. `manifest.mjs` writes actual final hashes and dimensions. Estimated texture bytes are RGBA8+mips, not measured peak VRAM.

`verify.mjs` parses exact geometry/skin/motion buffers with GLTFLoader on CPU, excluding only image references (decoded separately with sharp). It checks budgets, finite weighted deformations, real hand/foot motion, light vectors, first-person visibility and idempotent/deferred lifetime. Original staging hash is checked when present; a fresh integration checkout records it as unavailable and still validates the committed runtime assets. No WebGL render, FPS, audio, real-map or network acceptance is implied. `verify-street.mjs` never edits S05 sources; records hashes of the files it actually imported and explicitly labels its synthetic road/collision fixture.

After S04 writes `docs/miquang-v2/S04-GPU-DONE.json` (absolute S04 worktree path checked by capture.mjs), or the root explicitly grants an earlier slot with `S06_GPU_GRANTED=1`, run the **isolated art gallery**, not a simultaneous game benchmark:

```sh
npm run dev -- --port 5266 --strictPort
S06_URL=http://127.0.0.1:5266/tools/miquang-actors/studio.html node tools/miquang-actors/capture.mjs
```

The gallery loads selected ghost High/Low plus the existing MPFB development fallback player, assembles vendor/convoy views, captures normal/torch lighting and motion poses, checks first-person self-hide and disposes. Every screenshot labels its scope and fallback status. Review face, hand/cloth/leg deformation and vehicle recognition manually; structural tests do not establish final art quality. This fixture owns its own isolated lights and is not the S04 pooled-light implementation or combined game acceptance.
