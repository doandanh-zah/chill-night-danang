# S06 actors — scoped robe/cuff retest passed; player and integration limits remain

2026-11-09 Asia/Ho_Chi_Minh. Worktree `/private/tmp/chillnight-miquang-v2-20261109/s06`, branch `codex/miquang-v2-s06`, from `e153ad058f0a7024e8dfb075e19fff33a0e41e71`. Current CPU residual-island code/assets SHA: `28e6772085c7ed9444009e0cbcfeaeda519e7a5b` (prior sleeve correction: `e425da30b348f55f18a0491a8b3ab0fa314d6097`). Draft PR: https://github.com/doandanh-zah/chill-night-danang/pull/35 . Later documentation/verification follow-ups do not change runtime/assets from this implementation SHA. Original shared WIP and SSD originals were preserved.

**Latest scoped result:** the final17f Low late-cuff retest passed after exactly one actual screenshot; response bytes matched manifest, the residual waist triangle is absent, and browser/Vite are closed. GPU is explicitly released to S04. Current High252f remains identical to its previous six-pose pass; the Low-only four-owner delta left geometry/binds and all clips unchanged. Overall S06 art acceptance remainsfalse because the newly selected player is missing and combined-game acceptance is separate. Earlier queued/failure sections below are recorded diagnostic history, not the current robe/cuff result.

## Completed

- Read BRIEF/CONTRACT/WORKSTREAMS/contract.js before code, and read correction `a1a45c2`. **No Cô Ba/N1 in V2.** Early N1 trial was stopped, retained only in ignored staging, and excluded from shipping.
- Copied source originals to local ignored staging, inspected GLB structure/metadata/textures, and compared selected ghost SHA256 with the untouched SSD file: `23213d93c92fc4dd56796d91f89497964c3af0e48a0b965cf5794a7d61d323ed`.
- Correct ghost: Ghost (3d-inktober2019), rocco_caprio, embedded CC BY 4.0 author/source/licence. Source is a **static** 56,081,920-byte sculpture, 355,584 triangles, four primitives, six 4096px images, **no supplied rig/skin/animations**.
- Added a new 21-joint skin and seven authored in-place motions (idle/walk/run/turn/chase/capture/death) to the selected mesh. Source look/texture retained; opaque material repair removes global transparent sorting, no white emissive overlay. These are original authored motions, not supplied/mocap clips.
- High: 4,462,552 bytes / 49,777 triangles / six 1024 textures. Low: 1,486,808 bytes / 12,439 triangles / six 512 textures. Estimated decoded RGBA textures with mips: 32 MiB High + 8 MiB Low; player fallback adds its existing texture budget. Both loaded for the switchable ghost LOD; this is not peak measured browser memory.
- Added frozen actor adapters; shared-resource/deferred-disposal lifetime; LOD/shadow/cull thresholds; world light vectors and on for S04; first-person self-hide and reveal/camera-clearance metadata for S02.
- Original unbranded underbone/rider assembly: spoked wheels, fork/shocks, step-through shield, saddle, engine/exhaust, mirrors/lights, helmeted clothed rider, rear rack, two-tier stainless steamer with seams/handles/lid/fasteners, cargo box, horn, Vietnamese rear sign. Convoy variant carries a fictional noninteractive prop. Original authored geometry/motion additions CC0, source ghost remains CC BY.
- Vendor geometry: High 16,744 triangles; Low 6,496; 21 CPU mesh draws / 22 with browser sign. Convoy: 10,556 / 5,360 triangles. No paid assets/software and no model downloads.
- Completed13 bounded isolated art-review captures under root GPU regrant, separated from full game and any FPS benchmark. Actual browser GLB response SHA256 values match the runtime manifest; browser and owned dev server were closed after the capture.

## Actual checks

- `node tools/miquang-actors/verify.mjs` PASS: all vehicle meshes finite/in-budget and sensible bounds; rotating wheels; both real GLB LODs parsed on CPU with real geometry/skin/motion and separately decoded image metadata; expected 21-joint skins/7 clips, normalized skin weights, sampled finite deformations; first-person hide/world light vectors; 7 actor instances including five kinds; deferred shared destruction and exactly-once geometry dispose.
- CPU GLTF test removes texture references only to avoid DOM image decode; image data and size are checked separately using sharp. This is not WebGL shading proof.
- `npm run build` PASS (117 modules); inherited main-bundle size warning remains. The base game's build does not prove S02 wired these new adapters; gallery imports and CPU imports validate them independently.
- `git diff --check` PASS; CPU Blender build and 21 deformation-bound samples recorded. Hand reaches >0.4m in capture and walk foot moves >0.1m; failed selected-asset loads reject and clean partial resources even when the progress callback throws. Same source hashes before/after. No original repo reset/stash/clean or SSD mutation.

- Portable default CPU run PASS both with staging present and in a fresh fixture without it: no raw/SSD path is probed. Report is explicitly `originalSourceVerified:false`, historical `recordedSourceHash`, `actualSourceHash:null`.
- Explicit strict source audit PASS with the actual staged original through `--source` and `S06_ACTOR_SOURCE`; SHA/bytes match the original evidence. Runtime+strict-source mode also PASS. Missing-path/hash-mismatch audit tests: 2/2 PASS. Commands/options are documented in S06-INTEGRATION and tools README; no original source was committed.
- Capture GPU gate tested: expected rejection before browser launch while S04 holds the slot.
- HTTP fixture: gallery HTML/JS, adapter JS, both ghost GLBs, fallback player and credit sidecar return200; fetched GLB hashes match disk. No browser/GPU interpretation implied.
- Actual S05 view/simulation snapshot → S06 adapter CPU boundary: 30 ticks PASS, vendor/tourist created with no missing kinds, injected ground height/headlights/cleanup work. Synthetic road/collision callbacks; exact imported S05 source hashes recorded.

Evidence: `s06-evidence/http-verification.json`, `street-cpu-integration.json`, `source-ghost.json`, `runtime-inventory.json`, `blender-build.json`, `cpu-verification.json`. Reproducible tooling in `tools/miquang-actors/`.

## Outstanding / acceptance limits

- **Missing selected player**: supplied glb new contains this ghost plus withdrawn N1, with no new player file. Old model document has proposals, no approved selection. Player/tourist stay explicitly labelled MPFB development fallback; do not claim player replaced.
- Isolated sleeve-fan regression and fixture camera clearance passed visual review. **Overall appearance is not yet accepted**: the previous capture found thigh/front-skirt overlap and floating fragments; the new CPU correction below awaits a fresh visual regrant. Low has visibly faceted shoulder/face surfaces. Rider is original **stylized** art; not photorealism or a scanned person/vehicle.
- Final root GPU regrant followed S02 marker46bbb00. Exactly13 isolated studio captures completed; browser and owned dev server closed, marker released to root/S03. No whole-game/FPS/thermal or physical-phone benchmark was run. S05 audio/interception and combined co-op remain separate checks.
- S02 integrates adapters, actual camera clearance/collision and player-accessible CC BY credit; S05 owns audio/simulation; S04 owns actual pooled illumination. Root assembles/reviews release. No merge/deploy production.


## Targeted capture found a real skin defect — correction follow-up

The first permitted isolated WebGL capture found sleeve fans: a hard arm/body partition gave neighbouring cloth vertices unrelated bones. `before-capture-skin-defect.png` preserves the actual defect. The old finite/radius checks did not establish deformation quality. The old committed High asset at `f7fd145` reaches **554.03x max / 43.13x p99** edge stretch near the end of capture; the new gate rejects this actual-before metric fixture.

The CPU correction separates sleeve/body regions along source mesh surfaces before choosing their bone chains. It relaxes complete weight vectors over the mesh with inverse-edge-length-squared springs (240 passes), retains four influences and treats small disconnected islands rigidly. Short scan edges receive stronger continuity constraints; no animation angle, capture reach, finite radius limit or source appearance was reduced to hide the fault. Low is solved again on its own final decimated topology instead of inheriting distorted collapsed weights. Implementation helper: `tools/miquang-actors/skin_geodesic.py`.

`stretch.mjs` checks all triangle edges with rest length at least 2mm at capture times .25/.5/.65/.85/.99s. Explicit fixed limits: max≤4x and p99≤2x. Sub-2mm omissions are recorded (2,975 High / 126 Low), alongside checked edge counts. Corrected results: **High max3.8577x / p991.3137x; Low max2.0748x / p991.2741x**. High has six edges above3x at the final sample; Low has none. These are skin continuity metrics, not cloth physics or final art approval.

Portable default and fresh-no-staging CPU runs now include this gate and rejection of the actual-before fixture; both PASS. New assets/manifest hashes are recorded by the package/manifest tooling. Source original remains unchanged and its prior strict SHA audit remains historical evidence.

GPU was released to root/S02 while CPU authoring continued. At that point S06-GPU-DONE recorded browser closure, CPU capture gate passed and the need for a fresh grant. The later regrant and final result now replace that queued status. No continuous browser/FPS loop was used during Blender/CPU iterations. Intermediate captures were withheld; the final corrected-asset recapture is now recorded below, with remaining findings and no overall appearance acceptance. Vehicle/fallback art is unchanged; no new selected player has appeared.


## Recorded bounded isolated recapture BEFORE robe correction — no overall appearance pass

Capture/evidence checkpoint `c7e3857ae8630fb07674eef1f36c19eb7d001edc`; actor asset checkpoint remains `e425da30b348f55f18a0491a8b3ab0fa314d6097`. Gallery Low selects the Low actor LOD within a fixed isolated renderer; it is not a full Low game-quality/performance run.

Command under explicit root regrant after S02 marker46bbb00: `S06_GPU_GRANTED=1 node tools/miquang-actors/capture.mjs`. One bounded gallery pass captured13 screenshots; no page/console/request errors. Browser GLB response bodies were SHA256 hashed and matched both disk and manifest:

- High `22e71f65d64bdab24e73d222e19af0d9a70e28e5bf5d2ada2c0c6f57de04607f`.
- Low `449afbcb9c64aecd0204ced90b18030eacdd2e736a05f0966d6dd8410dcae8aa`.
- Existing development fallback player `fae1ddbcc272ffef1bdbf7362032ccb3f9307fa2c39b7274ad1213fe3f9791d3`.

Reviewed all13 images. **PASS, scoped**: long sleeve fans are gone in capture and late capture at both LODs; selected source silhouette/materials load; the underbone/rider/steamer/cargo/horn/rear sign are recognizable in front/rear views. First-person self-model is hidden. Close capture camera stand-off0.55m; exact minimum camera-to-triangle distance0.283029m versus near plane0.1m, so that isolated fixture does not intersect the surface. These are fixture checks, not Game wall/camera collision acceptance.

**FAIL/open overall appearance**: walking/chasing thigh passes through or overlaps the lower front skirt (`selected-ghost-walk.png`, `selected-ghost-chase.png`); small detached fragments remain around the waist (`selected-ghost-capture-late-high.png`, `selected-ghost-capture-late-low.png`). Low's shoulder/face facets are a visible quality tradeoff and require review at actual gameplay distance. Do not claim the whole rig/garment is finished or that CPU stretch metrics prove cloth collision. Selected player is still missing.

The owned browser and port5266 dev server are closed. `S06-GPU-DONE.json` releases GPU to root/S03 with `isolatedSleeveFanRegressionPassed:true`, `appearanceAcceptancePassed:false`, `furtherGpuWorkPlanned:false`, exact asset hashes and remaining findings. Any additional visual retest requires a new coordinator grant. Evidence: `studio-verification.json`, thirteen named PNGs, and original `before-capture-skin-defect.png`. This concludes the requested bounded capture; remaining garment/island work stays explicit for the next art correction, without holding the relay/gameplay queue.


## Recorded CPU robe/island correction — root-authorized restrained glide

Code/assets/evidence checkpoint `dea3c5335170b6eac930444f31a099f775849ddc`.

Root requested a bounded correction while S03 owns relay: author locomotion for the robe, keep host pursuit unchanged, preserve capture reach/full-edge gates and important source face/hands, retarget only the unintended small waist island, no GPU until fresh grant. No browser/dev server was opened for this work.

Walk/run/chase now use a **robed-ghost glide**, with visible small body bob and restrained leg motion under the robe. These labels remain gameplay animation states; this is not a human sprint. Maximum foot excursion relative to hips is1.9545cm walk and2.7356cm run/chase, versus40.028/67.966cm in the recorded before asset. Actor root stays at the exact injected world pose and remains visible in tests; no host movement/AI/Game changes and no hiding/fading the model to pass.

A narrow cloth-only detached-cuff selection (.74–.88m height, .20–.32m lateral, small disconnected component) retargets the erroneous skirt-owned island to the same-side forearm. High changes one12-unique-vertex island; Low changes the corresponding5- and3-vertex rendered islands (plus unused isolated vertex records in that bounded region). Other cuff fragments already owned by the arm chain retain their correct owner. No vertices/triangles/UVs or source originals are deleted; bare-hand/face materials are excluded from this selection.

CPU checks on **both actual runtime GLBs**:

- Protected head/hand triangle+UV signatures exactly match the recorded c7c9bb0 before assets (High14,006 head/7,020 hand triangles; Low3,016/1,564). All63 capture tracks, times and values have unchanged SHA256 `975b93c8f134529681d58fad9830b5e7e8e1e06020bf5756fc732474f6f67731`. Capture reach and max4x/p992x full-edge gate are unchanged and pass.
- The new glide gate requires real foot motion>4mm and≤8cm plus body bob>2mm across full cycles; the former human-stride>10cm check was intentionally replaced for root's explicit glide direction, not applied to capture. Before locomotion fails this new gate.
- A bounded pose-local +Z **front-half robe envelope probe**, not cloth physics, evaluates1,317 High/526 Low upper-thigh vertices at9 phases each of walk/run/chase. Current max front-depth excess is0.267mm High /0.174mm Low, below5mm. Front-envelope coverage is100% High and at least99.43% Low; missing projected probes are explicitly counted (Low holes/LOD limits are not counted as collision proof). The recorded before source exceeds111mm/114mm under the same method. Gate requires≥99% coverage at every phase.
- All bounded rendered cuff islands are now owned exclusively by the correct arm chain; none by skirt/hips/spine. Source feature/UV and capture signatures match before. Portable default and fresh-without-raw fixture PASS; originalSourceVerified remainsfalse in portable reports. Old robe fixture is rejected, in addition to the existing sleeve-fan negative control.

New file hashes: High `252f7142189b078f48698157dc6620d8854be8ac2f8a70e5772b44fd5d6cf18a` (4,462,552bytes,49,777triangles); Low `c5365d990df12f2a041347737176a86abf029888eee291e6a12cacb08dc3f984` (1,486,808bytes,12,439triangles). Original source hash/licence and embedded image content remain unchanged. Authored glide/retarget changes are disclosed in licence/GLB metadata/manifest.

Evidence: `before-robe-correction.json`, `robe-correction.json`, updated CPU/build/runtime inventories, `before-robe-{walk,chase}.png`, `before-island-capture-{high,low}.png`, and recorded `before-robe-studio-verification.json`. Existing thirteen studio screenshots are **before references**, not a fresh visual pass for these hashes. Current manifest and GPU marker explicitly keep appearance acceptancefalse/currentAssetVisualCapturedfalse. Low faceting and missing selected player remain unchanged limits. Await fresh root grant after relay for a bounded visual check; no new finished human model or full cloth solver claim.


## Six-pose visual retest and the final four-vertex Low correction

Correction/evidence checkpoint `28e6772085c7ed9444009e0cbcfeaeda519e7a5b`; six-pose actor assets were dea3c53.

After the next explicit root grant, `S06_GPU_GRANTED=1 S06_CAPTURE_PROFILE=robe node tools/miquang-actors/capture.mjs` ran **exactly six changed poses**, walk/chase/late capture at High/Low. The gallery created only the pursuer, reset it for matched High/Low clip times, verified actual GLB response hashes against disk+manifest, and closed browser/server. No vehicle, first-person, FPS or whole-game suite was rerun. All six PNGs were inspected: robe motion and High cuff passed; Low retained one visible detached triangle. This was reported as FAIL/open and GPU immediately released to S02.

CPU screen projection located that exact Low fragment at screenshot centre(714.5,485.6), four unique vertices, source height0.8304–0.8906m, Material_28, owned by LeftSkirt. The original0.88m cuff audit stopped just below its top. The audit and bounded retarget now include0.90m, catching this known source island; **validation coverage expanded**, and physical/stretch gates were not relaxed. It now follows LeftForeArm. Only four Low vertex-owner records changed. High blob remains bit-identical.

`before-residual-low.json` preserves the actual captured c536 asset's metrics and non-skin buffer/all-clip fingerprints. It passes glide/front-depth checks but is rejected **specifically for wrong cuff ownership** by the expanded audit. Current Low has byte-identical positions, normals, UVs, tangents, indices, binds and all seven clip tracks; only those four joint assignments differ. `residual-low-delta.json` records exact vertex positions/before/after bones. Default and fresh-no-raw CPU verification PASS, including this independent negative control; capture max/p99 thresholds and signature remain unchanged.

Current High hash remains252f7142189b078f48698157dc6620d8854be8ac2f8a70e5772b44fd5d6cf18a. Low is now **17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817**, with unchanged1,486,808bytes/12,439triangles. `robe-studio-verification.json` and `before-residual-six-pose-verification.json` explicitly refer to the recorded-before c536 Low hash; failed Low image is preserved as `before-residual-low-island.png`. At that checkpoint no new Low GPU pass had been claimed; the final17f one-shot result below supersedes this queued status.

A fresh grant can run **one** screenshot: `S06_GPU_GRANTED=1 S06_CAPTURE_PROFILE=cuff-low node tools/miquang-actors/capture.mjs`. It writes robe-low-verification.json and retests only late capture Low, retaining strict actual-response hashes. No browser is opened until that grant. GPU remains released; source marker records High unchanged/pass, current Low not captured, four-owner CPU correction and appearanceAcceptancePassedfalse. New selected player remains missing.


## Final one-shot Low cuff recapture — scoped PASS, GPU released to S04

Proof/evidence checkpoint `94b5b53d7c81673f8d6117611232eca4ab7c353d`. Root independently opened the same PNG and agreed the limited cuff regression passes; this is not overall Game/new-player acceptance.

Root granted GPU solely for this target after S02 explicitly closed its browser/Vite/local-room fixtures. Frozen source was2a0e355eaec146842073a6b9dec238a1d6313df5; runtime asset correction28e6772085c7ed9444009e0cbcfeaeda519e7a5b. Command: `S06_GPU_GRANTED=1 S06_CAPTURE_PROFILE=cuff-low node tools/miquang-actors/capture.mjs`. It produced **exactly one** Low late-capture image at0.99s with a fresh actor and no unrelated vehicle/gallery/FPS/whole-game rerun.

The actual response body Low SHA256 was **17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817**, matching both current manifest and disk. Loaded High252f7142189b078f48698157dc6620d8854be8ac2f8a70e5772b44fd5d6cf18a and the existing player template also matched disk; only the pursuer was rendered. Page/console/request errors:0. The image was opened and inspected: the remaining waist triangle visible in `before-residual-low-island.png` is no longer visible in `robe-cuff-capture-late-low.png`; the cuff follows the raised arm, with no sleeve fan.

**PASS scope:** this final Low island regression, combined with the prior unchanged-High and walk/chase robe checks plus byte-level delta proofs. The earlier six-pose Low walk/chase images refer to c536; current Low differs only at four cuff joint owners, with geometry/binds and all seven clips unchanged. This is not a claim that six fresh frames or camera/first-person cases were rerun. No new root/AI/model hiding changes were made.

Browser closed in the harness finally block; owned Vite was stopped (port5266 no longer listening). `S06-GPU-DONE.json` explicitly releases GPU to S04 and records selectedGhostTargetedAppearancePassed/targetedRobeCuffRegressionPassed true. No further GPU work is planned; another grant is required for any additional browser work.

**Separate limits remain:** overall appearanceAcceptancePassed staysfalse for the missing newly selected player and combined-game/release acceptance. Player/tourist remain labelled MPFB development fallback; no finished new human claim. Low face/shoulder faceting remains the documented LOD tradeoff. Physical phone/FPS, integrated torch/night-camera collision and multiplayer acceptance are not supplied by this isolated target. No merge or production deploy.

Evidence: `robe-low-verification.json`, current `robe-cuff-capture-late-low.png`, `one-low-release-proof.json`, before-residual image/report, current manifest and GPU marker. Asset files themselves were not changed by this capture; this handoff adds proof/status only.
