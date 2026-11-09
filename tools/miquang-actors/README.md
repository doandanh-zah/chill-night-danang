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
