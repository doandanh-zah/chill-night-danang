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

`inspect.mjs` uses sharp to decode every embedded image; outputs structural inventory, not rendered appearance. `ghost-probe.py` and `geometry-map.py` are optional CPU diagnostics. `build-ghost.py` uses Blender 4.5.7 CPU geometry operations (21-joint geometric skin, authored motion, collapse decimation with separately solved Low weights) and exports uncompressed GLB. `package.mjs` preserves all animation/skin/geometry buffer views while repacking only images, then restores attribution metadata. `manifest.mjs` writes actual final hashes and dimensions. Estimated texture bytes are RGBA8+mips, not measured peak VRAM.

`verify.mjs` parses exact geometry/skin/motion buffers with GLTFLoader on CPU, excluding only image references (decoded separately with sharp). It checks budgets, finite weighted deformations, real hand/foot motion, light vectors, first-person visibility and idempotent/deferred lifetime. After a studio capture exposed sleeve fans, `stretch.mjs` adds full-edge capture checks at five times: max≤4x/p99≤2x on edges≥2mm, with tiny-edge omissions reported. It rejects the real-before metric fixture and tests both actual committed LODs. `skin_geodesic.py` uses surface sleeve/body regions, bone-chain seeds and CPU NumPy inverse-edge harmonic smoothing on each final LOD; it needs no GPU or downloaded dependency. The portable default never probes raw/SSD paths, even when staging exists. It reports `originalSourceVerified:false`, `recordedSourceHash` (historical provenance only), `actualSourceHash:null`, `sourceAuditMode:"not-requested"`. An explicit source enables a strict streaming SHA256 audit; missing/mismatched source fails, rather than silently skipping. No WebGL render, FPS, audio, real-map or network acceptance is implied. `verify-street.mjs` never edits S05 sources; records hashes of the files it actually imported and explicitly labels its synthetic road/collision fixture.


## Portable CI versus explicit original audit

Run in a clean checkout after normal project dependency installation. Only committed `public/` assets are required:

```sh
node tools/miquang-actors/verify.mjs
node --test tools/miquang-actors/source-audit.test.mjs
# Optional report destination (parent directory must already exist):
node tools/miquang-actors/verify.mjs --report /tmp/s06-runtime-check.json
```

To verify an actual owner-provided original, opt in with a path. Every explicit-source audit is strict; a missing file or SHA256 mismatch exits nonzero. No 56MB original is committed for CI.

```sh
# Runtime checks plus strict original-source audit:
node tools/miquang-actors/verify.mjs --source 'raw/miquang-actors/originals/ghost_3d-inktober2019.glb' --report /tmp/s06-runtime-with-source.json
# Source-only streaming audit, no runtime/model image parsing:
node tools/miquang-actors/source-audit.mjs --source 'raw/miquang-actors/originals/ghost_3d-inktober2019.glb'
# Equivalent explicit environment option, supported by both CLIs:
S06_ACTOR_SOURCE='/Volumes/Extreme SSD/ChillNightDanang-realism/glb new/ghost_3d-inktober2019.glb' node tools/miquang-actors/source-audit.mjs
```

A successful strict audit reports `originalSourceVerified:true`, `actualSourceHash`, `sourceBytes` and `sourceAuditMode:"explicit-strict"`. The committed `source-sha-audit.json` is historical evidence from this owner's actual original; portable runs never present that old audit as fresh verification. Programmatic `verify({source,reportPath})` likewise audits only an explicitly supplied source; `auditOriginalSource(path)` always requires a path.

After S04 writes `docs/miquang-v2/S04-GPU-DONE.json` (absolute S04 worktree path checked by capture.mjs), or the root explicitly grants an earlier slot with `S06_GPU_GRANTED=1`, run the **isolated art gallery**, not a simultaneous game benchmark:

```sh
npm run dev -- --port 5266 --strictPort
S06_URL=http://127.0.0.1:5266/tools/miquang-actors/studio.html node tools/miquang-actors/capture.mjs
```

The gallery loads selected ghost High/Low plus the existing MPFB development fallback player, assembles vendor/convoy views, captures normal/torch lighting and motion poses, checks first-person self-hide and disposes. Every screenshot labels its scope and fallback status. The capture harness hashes the actual three GLB response bodies and compares them with disk, recording assetHashes to prevent stale screenshots being attributed to a new model revision. The close face fixture checks 0.55m stand-off plus the minimum camera-to-triangle surface distance against its near plane. Review face, hand/cloth/leg deformation and vehicle recognition manually; structural tests do not establish final art quality. This fixture owns its own isolated lights and is not the S04 pooled-light implementation or combined game acceptance.


## CPU robe/island regression

`verify.mjs` also imports `robe-checks.mjs`. It compares actual current High/Low assets with the committed c7c9bb0-before fingerprints: head/hand triangle+UV geometry and all capture track bytes must be identical. Root-approved glide replaces the former human-stride assertion with real full-cycle foot motion>4mm/≤8cm and body bob>2mm. Capture reach and full-edge gates are unchanged. The actor root must remain visible and at its injected world pose.

The front-robe probe is narrowly scoped: pose-local +Z front half,9 phases of each locomotion clip, upper-thigh skin vertices and barycentric XY cloth depth. A missing front cloth projection is recorded, not substituted with the robe's back surface. Every phase needs≥99% coverage and≤5mm front-depth excess. This is not a full 3D cloth-collision or visual proof. Correct same-side arm ownership is checked on all tiny cloth-only cuff islands in the bounded source region. Recorded-before locomotion is rejected by the same gate. No original/raw file is needed for these portable checks.

Old screenshot references are preserved under before-robe-* / before-island-* names. New runtime hashes require a fresh root GPU grant and actual recapture before claiming appearance acceptance. No GPU is used by these probes.


## Narrow visual profiles

Default/profile `robe` captures six affected poses only: walk/chase/late capture at High/Low, with a fresh actor for matched clip time. It creates only the pursuer and writes robe-studio-verification.json; full vehicle/gallery capture requires explicit profile `full` and a corresponding coordinator grant.

After a new root grant, `S06_GPU_GRANTED=1 S06_CAPTURE_PROFILE=cuff-low node tools/miquang-actors/capture.mjs` captures exactly one Low late pose and writes robe-low-verification.json. This checks the four-vertex residual-island correction without rerunning unrelated art. No browser is launched without the gate.

The cuff audit now extends to0.90m after CPU projection identified the missed Low island's actual upper bound0.8906m. The captured-before c536 Low fixture passes glide but must fail specifically on torso-owned cuff; current Low non-skin geometry/UV/normal/index/bind buffers and all seven clips must match its fingerprints exactly. The four owner changes are recorded separately; High blob is unchanged. No physical or capture-stretch threshold was weakened.


The final one-shot result for current17f Low is recorded in robe-low-verification.json and robe-cuff-capture-late-low.png; its actual response hashes match the manifest. The manifest generator selects the newest matching scoped report (single Low, six-pose robe, then historical full gallery) and requires matching GPU-marker hashes; it does not infer overall art acceptance from automated capture success. Browser/Vite were closed and GPU released to S04 after the target. Further browser work still requires a fresh coordinator grant.


## Matched synthetic travel review (root GPU grant required)

`studio.render()` adds only `cameraMetres:6|3` and `travelFrame:{x,y,z,yaw,speed,state,dt}`. The actor root actually translates; one update consumes the supplied frame dt, bypassing cumulative static-pose stepping. Chase state uses positive speed4.5 and the Game-equivalent run animation. Reset creates the real Low actor and passes the true camera distance. Tool camera follows at6m/3m, FOV72; both sources use the same existing neutral studio lighting. No runtime/skin change is made by this tool patch.

Paired tool-worktrees: `/Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261109/s04-asset-visual-old588` (runtime588b78cc08a78957963b4d8145e6898cd7dbc1b1) and `s04-asset-visual-new90` (runtime90d0e250ea66acb9aa785bdd64e9c2437e2c2c20). The tool overlay/data are identical; each source's212 runtime/asset/lock files are checked against its own Git object. Only actor index/pursuer-motion runtime files differ between baselines; selected GLB/skin bytes are identical and separately hashed from browser responses during native execution. Since GLBs are identical, the native profile also verifies actor/tool source text served by that same origin via Vite raw imports and records the actually loaded transformed module hashes; a wrong old/new server is rejected.

Shared fixture: `tools/miquang-actors/fixtures/matched-travel-90d0e25.json`, SHA2560772673687662654ff8651b5a46b0b81b82d95e63832efe11085b4547df3239a. It interpolates the recorded guest ghost XZ path, recentres the first root at origin and uses a flat studio floor (not observed terrain).94 frames at24fps span3.875s and translate16.6016m. Yaw follows the path tangent; speed/animation use the observed chase state and source MONSTER/Game mapping. This is a matched synthetic asset input, not a reconstructed Game or normal-rAF proof.

CPU preparation opens no server/browser/GPU:

```sh
S06_CAPTURE_PROFILE=motion \
S06_MOTION_SOURCE_REF=<that worktree's full runtime SHA> \
S06_MOTION_POSE_FILE=tools/miquang-actors/fixtures/matched-travel-90d0e25.json \
node tools/miquang-actors/capture.mjs --prepare
```

After root grants a native slot, reuse the existing Vite studio server, set `S06_URL` to that worktree's studio URL, set the existing `S06_GPU_GRANTED=1` **and** new `S06_MOTION_GPU_GRANT` equal to the runtime SHA, and supply a unique `S06_CAPTURE_OUT`. Run the same command without --prepare. The legacy GPU gate remains; no old release marker substitutes for the new matching motion grant. The tool worktree must be committed/clean; runtime bytes are never overlaid or relaxed. No new server/browser is started during preparation.

The motion profile renders only Low at6m and3m, capped120s per source, and saves94 explicit PNG frames per distance (`motion-6m-000.png` etc). Its fixed24fps playback dt is synthetic time, not wall-clock FPS. Awaited screenshots avoid relying on screencast timing to retain the poses. The native report records every root/camera/LOD/frame, runtime/tool/pose/GLB hashes and Metal string; it rechecks runtime/tool bytes after closing and writes GPU-DONE. Partial frames survive failure; exclusive ATTEMPT-STARTED prevents silent output reuse. `visualAccepted:false` always needs human cadence/clipping review.

Optional CPU assembly after capture: `ffmpeg -framerate 24 -i motion-6m-%03d.png -c:v libx264 -pix_fmt yuv420p motion-6m.mp4` (likewise3m). Label every sequence SYNTHETIC ASSET VISUAL, never Game/AI/lives/round acceptance. No High/multi-quality benchmark is added. CPU syntax, a renderer-spy VM and --prepare were checked; no native appearance is established by preparation.

One granted pair completed:188 native PNG frames per source, no errors, source hashes matched and browser/Vite cleanup confirmed. The matched3m sheet shows small upper-body changes; leg cadence is still unconvincing, so natural gait/skin acceptance remains open. See [S04 synthetic comparison results](../../docs/miquang-v2/S04-SYNTHETIC-588-VS90-RESULTS.md). Further native work needs a new root grant.

## Suspended pursuit v1 — CPU-ready, new native grant required

The actor now authors three normal AnimationClips from six fixed key poses in `src/miquang/actors/authored-glide.js`. Patrol is a 3 s suspension; chase is a 1.8 s asymmetric reach/hang cycle. Source GLBs/skin and original idle/capture/death remain unchanged. The previous procedural shuffle overlay is removed. This is intentional hover, not a claim of convincing human gait.

Reuse `matched-travel-90d0e25.json` so root travel and follow-camera input are shared with previous comparisons. `S06_MOTION_VIEW_ANGLE=0` is frontal;45 is three-quarter. One declared angle per invocation keeps the prior 188-frame/source cap. Each native invocation still needs a separate root grant matching the new runtime SHA, clean source and a new output directory. No launch is authorized by this README.

CPU-only preparation (source must already be committed):

```sh
S06_CAPTURE_PROFILE=motion \
S06_MOTION_SOURCE_REF=<exact new runtime SHA> \
S06_MOTION_VIEW_ANGLE=45 \
S06_MOTION_POSE_FILE=tools/miquang-actors/fixtures/matched-travel-90d0e25.json \
node tools/miquang-actors/capture.mjs --prepare
```

The capture verifies the new authored module source as well as index/pursuer-motion. Raw and Vite-transformed response hashes remain recorded. After a source/scoped grant, inspect continuous Low at 3 m/6 m in both declared views for hand silhouette, head orientation, hovering soles, cuff/robe deformation and turn response. Actual Game still needs a normal AI approach/corner/stop/capture observation; studio stepping cannot establish that. Root retains sensory acceptance and scheduling.
