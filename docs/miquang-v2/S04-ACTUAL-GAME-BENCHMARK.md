# Next actual-Game render benchmark — CPU preparation only

Latest status: the separately authorized corrected matrix on80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6 completed12/12 cases with finite/clock/AI/street/path guards. See S04-ACTUAL-GAME-RESULTS.md and its new GPU-DONE marker. No more GPU work planned. Earlier preparation/invalidated-attempt notes below remain historical.

Status update: the first authorized attempt on be83337 was stopped and INVALIDATED due to a street-coordinate instrumentation bug. See S04-ACTUAL-GAME-ATTEMPT.md and S04-ACTUAL-GAME-GPU-DONE.json. CPU correction is prepared/tested; a new root grant and reviewed freeze are required. Preparation notes below describe the intended matrix, not passed GPU evidence.

No new browser/GPU run. Latest assembly was inspected read-only (d6205d2 then5511a0b during preparation); these are **not** the final approved test freeze. Previous S04 static e153ad0 city measurements are not substituted for this actual V2 Game test. Wait for root's new GPU slot after S06 capture and S02 full round, and for the exact committed frozen source.

Owned prepared harness: tools/s04-render/miquang-game-benchmark.mjs; browser driver miquang-game-frame.mjs; bounded plan/statistics miquang-game-plan.mjs. `node tools/s04-render/miquang-game-benchmark.mjs --prepare` launches nothing. Actual launch requires S04_SOURCE_ROOT, full40-character S04_SOURCE_REF and S04_GPU_GRANT equal to that SHA, after explicit root allocation. An old GPU-DONE marker does not authorize this new run. Source HEAD/clean tracked files/untracked served assets/byte hashes are checked before and after; no source response patching or copying another owner's WIP.

## Precise missing DEV hook — S02 owns main.js

Current __cnd exposes Game/post/input but cannot prevent duplicate automatic updates or seed a fresh real round reproducibly. Add only inside import.meta.env.DEV:

```js
window.__cnd.benchmarkV1 = {
  version: 1,
  setManualFrames(enabled) { /* contract below */ },
  async startSolo({ seed }) { /* contract below */ },
};
```

- setManualFrames(true) is allowed only with no network session or net.solo. Keep native requestAnimationFrame running; skip automatic step/render/background ticker and adaptResolution while manual. The harness calls actual Game.update itself. No mutation to AI/time/street/lives/objective state. On false, reset last/lastFrame/nextFrame scheduling so resumption does not catch up or drop resolution from the test pause. Exposing renderer is unnecessary: actual Game already owns renderer/scene/camera/modules/actorAssets.
- startSolo validates a uint32 seed, rejects a real network room, and reuses the real solo/startRound path: cancel pending connection, destroy prior round normally, close prior solo net/voice, Net.solo, one local roster, await startRound(seed), return only once game.started with game.elapsed near0 under manual frames. Must work between benchmark cases from a running solo round, not just current=title. Do not bypass load, Game constructor, HDR compileSceneAsync, generation checks or beginRound. No fabricated win, lives or elapsed shortcut.
- Manual mode must survive these fresh solo starts. The driver checks exact seed and elapsed<=.05 before starting; it aborts if auto simulation already advanced. Controls are scripted on a private owned browser; this is not keyboard/pointer-lock UX acceptance. Public/production builds expose neither hook.

No S04 edits to Game/main/style/world/AI or root assembly. Root/S02 can adopt the hook after review; the prepared runner fails clearly if absent.

## One bounded matrix and normal simulation

12 cases: Low/High x1/8active torches xOff/Light/Retro. Fixed1000x700 desktop viewport, requested device DPR1, actual canvas/DPR/render backend recorded. One fresh actual seeded solo Game per case; asset loading context reused only within quality and reported. Case order reverses for High; no broad repeated benchmark campaign. Budget90s/case and480s scheduled batch including boot; timeout closes only owned browser/server. Cleanup and external driver stalls cannot be certified by CPU prep.

For each case, advance35simulated seconds through **2100 normal Game.update(1/60)** calls, keeping AI and street simulation/view active. Warm scene render once per simulated second to compile late visible actors. Then240 controlled frames at1/60, first30excluded. Controller follows a reachable level.path between actual shop approaches using W+smooth yaw, native LocalPlayer collision and normal capture/respawn behavior. No teleport, direct time assignment, frozen AI or forced ghost state. If round ends, AI fails to move, street motion stops or walking blocks, retain failure; do not repair the state or count terminal frames. Path hashes must match across cases or comparisons fail.

CPU route preflight on the changing assembly (not a frozen Game test) used actual generateMiquangLevel/buildMiquangAnchors/LocalPlayer and shopRadius.65 colliders:30waypoints,115.70m over39s,11.32m in final4s, longest near-stationary span1tick. No Game/AI/street/renderer ran in that preflight. Recheck the route when the final source freezes; capture/dynamic behavior remains untested until the allocated run.

Eight-torch cases add7 actual actor adapters as **kinematic render fixtures**, animate them near the camera and register final materials via flashPool.prepare. They do not enter run.players, network, authority, economy, AI targets or collisions. The final visual pool update controls exactly local+7 beams (one-torch case local only), replacing ordinary pooled street-headlight inputs only for the render workload; street actors/simulation still update normally. This measures extra-avatar+torch rendering, not8real connected players,8devices,8-player AI/economy/physics or phone FPS. Existing actor assetStatus is recorded; no replacement model is downloaded or claimed selected.

## Evidence to record after grant

Per-frame update CPU, fixture CPU, cull CPU, render submission, synchronous readPixels barrier total, rAF intervals, draw calls/triangles and active torch count. Native GPU milliseconds only if EXT_disjoint_timer_query_webgl2 is available; invalid/disjoint samples discarded, supported sample count shown. Barrier time is never relabelled GPU time or FPS. Record unmasked renderer/vendor when available, WebGL/GLSL versions, quality/canvas/DPR, shader programs, render passes, geometry/texture/heap counters, compile waits and round-load time. Boot resources and cache boundaries are explicit. Native HDR compile stays unchanged; warmup and shader cache are not skipped.

Report normal AI update counts, actual movement/states, team lives/phase and actual vendor/tourist/convoy motion. Save each real Game canvas, frame data, matched path hash and exact source/asset hashes. No win/playthrough is simulated. New results cannot be called production/physical-phone/cross-network acceptance; software renderer or timer-query absence must remain visible.

This is a solo host render benchmark. Current actual Game uses street interpolation0 on host and100ms on guests. The normal host path is retained and smoothing diagnostics recorded; guest100ms interpolation/network deserialization CPU is **not exercised** by the7fixture avatars. Existing full5Hz host snapshot work remains normal. Do not label this as the cost of8network clients or the guest smoothing path.

CPU preparation checks:4/4 plan/grant/statistics/bounded-time tests passed; runner and frame script parse checks passed; --prepare emitted12cases without Vite/Playwright initialization. The browser driver, hook compatibility, real-case duration and GPU results are **not yet run**.
