# S06 actors — integration contract

Current CPU residual-island code/assets SHA `28e6772085c7ed9444009e0cbcfeaeda519e7a5b`, draft PR https://github.com/doandanh-zah/chill-night-danang/pull/35 . Coordination base `e153ad058f0a7024e8dfb075e19fff33a0e41e71`; latest user correction read from `a1a45c2`: **N1/Cô Ba is withdrawn from V2.** Its interrupted trial remains only in ignored local staging. No N1 runtime/tool/model is in this delivery. Selected pursuer: `ghost_3d-inktober2019.glb`, rocco_caprio, CC BY 4.0.

**Latest scoped status:** final one-shot17f Low cuff capture passed with actual response hashes and visual inspection. Browser/Vite closed; GPU released to S04. High and robe checks retain their earlier provenance; overall new-player/combined-game acceptance is still separate and false. See final result at the end; earlier pending text is historical.

## Frozen entry points

`src/miquang/actors/index.js` exports `loadMiquangCharacterAssets({onProgress,baseUrl?})` and `createMiquangActor({kind,id,appearance?,assets,quality?})`. Extra optional exports `ACTOR_KINDS`, `ACTOR_BUDGETS`. No changes to shared contract, Game or old character classes.

```js
import { loadMiquangCharacterAssets, createMiquangActor } from './miquang/actors/index.js';
const actorAssets = await loadMiquangCharacterAssets({ onProgress: ratio => {} });
const pursuer = createMiquangActor({kind:'pursuer', id:'main-ghost', assets:actorAssets, quality:'high'});
scene.add(pursuer.root);
pursuer.update({x:ghost.x, y:heightAt(ghost.x,ghost.z), z:ghost.z,
  yaw:ghost.yaw, state:'chasing', speed:5, cameraDistance:12}, dt);
```

Kinds: `player`, `pursuer`, `tourist`, `vendor_rider`, `rowdy_rider`. Vehicle kinds include their rider and complete vehicle; do not add a separate standing person. Vehicle geometry is original stylized authored art and still needs art review. Optional player `appearance.color` tints a per-instance clothing material without modifying shared materials/textures. Player/tourist use the **existing development MPFB fallback**, not a new selected player. Read `actor.assetStatus` and `actorAssets.status`; do not claim selected-player replacement completed.

`update(pose,dt)` accepts world-metre `{x,y,z,yaw,pitch,speed,state,animation,cameraDistance,visible,firstPerson,on,torchOn,headlights,steer}`; y is ground/road height, yaw 0 faces +Z, positive pitch points upward. `animation` accepts idle/walk/run/turn/chase/capture/death; recognized simulation states map capturing/attack→capture, chasing→chase, dead→death, turning→turn. Unknown simulation states fall back to a known animation or speed. No network or authoritative state is mutated. Time steps are clamped to 0.1s for view-only motion.

## S05 call site

S05 may inject the frozen factory directly, or provide assets.createActor. Keep its view-facing wrapper separate from the shared bundle:

```js
const streetAssets = {
  ...actorAssets, heightAt,
  createActor: opts => createMiquangActor({...opts, assets:actorAssets})
};
const view = createStreetView({scene, assets:streetAssets, audio, quality:'low'});
// alternatively createStreetView({scene, assets:actorAssets, createActor:createMiquangActor, heightAt, audio})
```

S05's x/y/z/yaw/speed/state/animation/headlights pose works. Vendor has recognisable two-tier stainless steamer, rack, cargo, horn and rear Vietnamese sign. Convoy has attached fictional carriage prop and helmeted rider. S05 retains routes/interception/collision/audio; this module provides no call audio and no engine simulation. No imported Claude props are required or copied. Tourist uses fallback MPFB, with no final tourist art claim.

## S04 lights and camera

After every update actor exposes stable world-space `lightOrigin` and normalized `lightDir` Vector3, boolean getter `on`, stable `id`. Pass to S04 pooled lights; vehicles expose headlight position by the same fields. All materials are ordinary MeshStandardMaterial with no custom shader hook or opaque volumetric cone. No actual light is allocated by this adapter.

`firstPerson:true` hides the entire self model while preserving light data, so local camera cannot see inside the face. `revealAnchor` is a world-space target (head region), and `cameraClearance=0.55` metres is a requested camera stand-off. S02 must place/clamp the camera outside that radius and walls; this adapter does not own camera movement/collision. Passing firstPerson only on the local player is required.

Pursuer LOD changes at 24m, low quality always uses low LOD. Visible cast shadows stop at 32m, actor visuals cull at 125m. These affect visuals only; S02/S05 must continue simulation while hidden. Call update with cameraDistance for the main ghost/remote players. S05 already applies its own distance culling.

## Lifetime, progress and errors

One bundle spans rounds. Actor dispose is idempotent, releases its skeletal clone/mixer or generated vehicle, and never disposes shared mesh/material/texture resources. Dispose all actors/views at round exit. `actorAssets.dispose()` prevents new actors and defers shared destruction until its last live actor releases; bundle disposal is also idempotent. A failed selected ghost load rejects (no silent old-ghost fallback). `onProgress` receives 0–1 for three files; callback exceptions do not strand model resources.

## Credits and outstanding hooks

S02 must expose **Ghost (3d-inktober2019), rocco_caprio, CC BY 4.0**, source and derivative-change disclosure from `public/assets/miquang/actors/LICENCE.md` in player-accessible credits. Metadata/sidecar alone is not the UI credit. Runtime hashes and budgets: `public/assets/miquang/actors/manifest.json`.

No newly selected player file was found in the supplied SSD folder. `docs/CHARACTER_MODELS.md` contains old proposals awaiting approval, not a user selection. The current source contains this ghost and an unrelated withdrawn N1 folder. This blocks claiming full selected-player acceptance; it does not block integration of the ghost/vehicle pipeline.

CPU verification, build, HTTP-delivered GLB hashes and actual S05-view/snapshot CPU-boundary fixture passed. S05 test source file hashes are recorded in `s06-evidence/street-cpu-integration.json`; roads/collision were synthetic. The bounded isolated recapture has now completed under explicit root regrant; browser/server are closed and GPU released. See final result below. Combined game integration, first-person capture collision in actual gameplay, network/phone/frame-time validation and final art/gait approval remain coordinator-owned acceptance gates. No merge or production deployment.


## Portable CI follow-up

Default `node tools/miquang-actors/verify.mjs` uses committed runtime files only. It does not probe ignored raw/SSD staging and explicitly reports `originalSourceVerified:false`, historical `recordedSourceHash`, `actualSourceHash:null`, `sourceAuditMode:"not-requested"`. Add `node --test tools/miquang-actors/source-audit.test.mjs` for strict-audit failure cases. Both passed in a fresh fixture with no raw source. No workflow/package files outside S06 ownership were changed.

Optional strict audit: `node tools/miquang-actors/verify.mjs --source '/path/to/original.glb' --report /tmp/s06-runtime-with-source.json`. Source-only: `node tools/miquang-actors/source-audit.mjs --source '/path/to/original.glb'`. Both CLIs also accept `S06_ACTOR_SOURCE`. Missing source or a mismatched hash fails nonzero; supplied source is never silently skipped. Success explicitly reports true/actual SHA/bytes. Default `--report` path is the committed CPU evidence location; CI may pass an output path whose parent exists. Original 56MB stays off Git; `source-sha-audit.json` preserves the actual local strict audit as historical evidence. Complete commands in tools README.


## Actor skin blocker and corrected CPU gate

Initial permitted studio capture found sleeve/body fans in the first asset revision. Keep `before-capture-skin-defect.png` as before evidence; do not ship the old `f7fd145` GLBs as accepted animation. The derivative was reweighted with surface-separated sleeve/body regions, bone-chain constraints and inverse-short-edge harmonic smoothing separately for High and Low. `verify.mjs` now measures every triangle edge≥2mm at five capture times and requires max≤4x/p99≤2x. Corrected High is3.8577/1.3137; Low2.0748/1.2741; actual-before fixture554.03/43.13 is rejected. Budget changed only Low:1,486,700bytes/12,439triangles. No source model change and no capture-angle/reach reduction.

S06 released GPU to root/S02 during CPU authoring, then performed the final recapture under a fresh explicit grant. Capture script continues to require **new explicit root grant** via `S06_GPU_GRANTED=1` for any future browser run. S06-GPU-DONE still records `appearanceAcceptancePassed:false` because the final review found the garment/island issues below. Do not infer final art acceptance from the CPU fix.

S04 final hook received at436efd0: after final actor/LOD/material attachment call `torchPool.prepare(actor.root)` once. Standard material cloning does not retain shader callbacks; prepare final clones, and let S04 restore leases when its pool is disposed. This actor adapter does not install a second shader patch. Optional player tint materials are already attached before the factory returns.


## Final isolated capture result and GPU release

Capture/evidence checkpoint `c7e3857ae8630fb07674eef1f36c19eb7d001edc`. Root regrant after S02 marker46bbb00 was used for exactly13 studio screenshots on corrected e425 assets. Low means the Low actor LOD in the same fixed studio renderer, not full game-quality performance. Actual browser response hashes match manifest; no page/console/request errors. Sleeve fans are gone in late capture High/Low, and camera fixture passes0.55m stand-off /0.283029m minimum surface gap /0.1m near plane. The self player model is hidden in first person. All13 images were inspected, including vehicle front/rear and ordinary/torch material response.

**Do not mark global appearance accepted**: walking/chasing thigh/front-skirt overlap and small floating waist fragments remain visible. Low is visibly more faceted close up. `appearanceAcceptancePassed:false`; `isolatedSleeveFanRegressionPassed:true`. New player still missing. See PNGs and studio-verification.json; no physical-phone, full-game camera/collision or co-op art acceptance is implied.

Browser and owned dev server closed; GPU released in S06-GPU-DONE for root/S03 relay. No further GPU work is planned in this capture grant. Additional correction/retest needs a fresh coordinator grant. S06 owns the remaining garment/island correction; do not conceal it as a fixed final model in release notes.


## Latest CPU-only robed-ghost glide and cuff correction — fresh capture required

Current correction checkpoint `dea3c5335170b6eac930444f31a099f775849ddc`; earlier c7 capture remains recorded-before evidence.

Per root's next-art-correction request, walk/run/chase now glide with restrained under-robe stride; no changes to root pose, authoritative pursuit, Game or AI. Maximum foot motion relative to hips1.95/2.74cm, with nonzero body bob. Capture's63 track/time/value bytes hash is unchanged, and the max4x/p992x full-edge capture gate remains unchanged. Head/hand triangle/UV signatures match before on both LODs. No source geometry was removed or model hidden to pass.

Only small cloth-only detached islands in the bounded cuff/waist band are reassigned from skirt to same-side forearm (High one12-vertex island; Low corresponding rendered5/3-vertex pieces). Face and bare hands are excluded, and the source SSD is untouched. CPU robe probe at9 phases per walk/run/chase: High/Low front-depth excess≤0.267/0.174mm, front-envelope coverage100%/≥99.43%. This is a pose-local front-half projection check, not full cloth physics; Low projection misses are reported.

Portable verifier now includes same-source protected geometry/UV and unchanged-capture hashes, bounded real glide motion, front-robe coverage/depth, correct cuff ownership, and an actual-before robe negative control. Default and fresh-no-raw runs pass. No new raw dependency. Existing capture/human development fallback limitations remain.

High hash252f7142189b078f48698157dc6620d8854be8ac2f8a70e5772b44fd5d6cf18a; Lowc5365d990df12f2a041347737176a86abf029888eee291e6a12cacb08dc3f984. Current asset hashes have **not** been recaptured; before images/report remain preserved. GPU remains released to root/S03; no browser opened during relay. A fresh explicit root grant is required before any additional capture, and appearanceAcceptancePassed remainsfalse. S06 does not claim a finished new player model.


## Final Low residual — one-shot retest pending

Correction/evidence checkpoint `28e6772085c7ed9444009e0cbcfeaeda519e7a5b`.

The six-pose robe profile was run and images inspected: High cuff and High/Low glide passed, but Low late capture still had one detached four-vertex triangle. GPU/browser/server were released immediately; no pass was claimed. CPU projection located it at height0.8304–0.8906m. Expanding the **audited** cloth-only cuff band through0.90m catches the missed fragment and retargets LeftSkirt→LeftForeArm. This is four Low joint-owner records only; High unchanged, all Low non-skin buffers/binds and all seven animation clips byte-identical. Physical/deformation gates are unchanged.

The actual failed Low c536 fixture is independently rejected specifically by cuff ownership; portable/default and no-raw fixture pass current Low17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817. Before screenshot and six-pose response-hash report are retained. Current Low is not yet visually captured.

Next root grant should use `S06_GPU_GRANTED=1 S06_CAPTURE_PROFILE=cuff-low node tools/miquang-actors/capture.mjs`: one late-capture Low screenshot, strict response hashes, no vehicle/full gallery/benchmark. Report robe-low-verification.json; explicit gate remains. Root/S02 currently owns GPU. High remains252f7142189b078f48698157dc6620d8854be8ac2f8a70e5772b44fd5d6cf18a and needs no repeated capture for this four-vertex Low-only change. Missing new player/full-game/phone limits remain.


## Final current Low target — PASS and release

Proof/evidence checkpoint `94b5b53d7c81673f8d6117611232eca4ab7c353d`; root independently viewed the image and confirmed the scoped cuff result. The observed post-close log, exit codes, image/report hashes and empty port5266 query are preserved in one-low-release-proof.json.

The explicit root grant was used on frozen2a0e355/28e6772 for `S06_GPU_GRANTED=1 S06_CAPTURE_PROFILE=cuff-low node tools/miquang-actors/capture.mjs`: exactly one Low late-capture shot. `robe-low-verification.json` confirms current17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817 response hash matched manifest/disk; zero page/console/request errors. The PNG was inspected and the residual waist triangle is absent. Before evidence is preserved.

Scope is targeted robe/cuff regression: unchanged High and previous six-pose robe evidence, plus the final Low-only late capture and strict four-owner delta. Six fresh images, near-camera/first-person, vehicle and whole-game tests were not rerun. Current Low geometry/binds/all seven clips match the previous six-pose asset; only four cuff joint owners changed.

Browser and owned Vite5266 are closed. GPU is explicitly released to S04 in S06-GPU-DONE; no more GPU work planned. selectedGhostTargetedAppearancePassed and targetedRobeCuffRegressionPassed aretrue; overall appearanceAcceptancePassed remainsfalse for missing newly selected player and separate combined-game/release acceptance. Keep the development fallback label; no finished human/phone/performance claim. No merge or production deploy.
