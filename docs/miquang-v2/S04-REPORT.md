# S04 V2 render, useful torches and old-tape atmosphere

Latest actual V2 Game measurement: approved frozen80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6 completed12/12cases with valid native Metal timing and matched path. See S04-ACTUAL-GAME-RESULTS.md. Light total p50/p95: Low1 8.9/10.8ms, Low8 11.5/14.2ms, High1 13.9/16.2ms, High8 14.8/17.8ms. High8 needs headroom at60Hz; no phone/8network/full-playthrough acceptance. GPU closed/released, no further run planned. Initial implementation/static-fixture evidence below remains separately scoped.

PR: https://github.com/doandanh-zah/chill-night-danang/pull/32 (base main). Runtime source: **436efd0c7edd3351e4f3598a3a3e356a6132587c**. Coordination base e153ad058f0a7024e8dfb075e19fff33a0e41e71; ATMOSPHERE.md baba01c adopted. Isolated worktree /private/tmp/chillnight-miquang-v2-20261109/s04, branch codex/miquang-v2-s04. Original and prior WIP preserved. No Game/main/world/city/actors/audio edits, production deploy or merge.

## Delivered behavior

- Native pooled local+7 remote torches on every quality, stable peer slots, intensity-zero off state, disconnect/replay teardown. Artistic profile36cd/range44m/decay0.9 vs released24/26/1.4; not a physical photometry claim. Local brightness stays unchanged by teammates. Nearby parallel remote beams share energy smoothly (full within2m/10deg, none beyond4m/30deg), preserving separate/divergent beams. No hard clustering threshold or Low remote-light removal.
- Composable r186 shader optimization skips only zero-contribution spotlight BRDF. Prior world lightmap and PBR/shadow/cookie paths retained; version/layout guard and native fallback, no global ShaderChunk edits. Shared material leases/cache keys restore on teardown; clones/late roots register through pool.prepare(root). optimizeMaterials:false is an explicit diagnostic fallback.
- Fine grain/scan/color bleed and brief tracking in the existing two-pass PostFX. Light default, Off/Light/Retro API,0.36s smooth burst/6s cooldown, no repeated high-stress spam. Low/reduced-motion use mild static texture only. Bounds-safe samples, no bloom, opaque mask or barrel warp. HUD/modal/mic DOM unaffected. Pause/resume/replay reset and live reduced-motion hooks documented.
- Transparent/alpha-tested/transmissive props bypass tiny detail culling. Facade keepVisible opt-out preserves native frustum and application layers/visibility. S01 geometry/collision/winding repairs remain S01 ownership; not claimed here.

Exact S02/S01/S06 calls and lifecycle: [S04-INTEGRATION.md](S04-INTEGRATION.md).

## Actual validation

10/10 Node tests passed:8-player slots/reorder/on-off/disconnect/3replays; current camera transforms; actual world.patchLightmap composition, cache keys, clones/shared leases/later-owner teardown; smooth spatial/angular boundaries;72 camera headings/layers;20/30/60/144fps burst/cooldown; invalid/absurd clocks and valid-frame recovery; reset/reduced/Low/off behavior. Existing render verification passed. Vite production packaging passed119modules with the existing >1200kB warning. This branch does not wire the torch adapter into active Game; root/S02 owns that integration.

After S01-GPU-DONE, sequential owned Chromium fixtures on Apple M2/ANGLE Metal:

- High960x640 and Low720x480 PBR+actual lightmap receiver: single-torch normalized display luma at12m **.198 -> .625**,20m **.047 -> .472**,30m **.0015 -> .279** (High values).1 and8 overlapping torches have zero broadly white-clipped pixels at1/3/8/12/20/30m. Near overlap was measured and corrected, not hidden with bloom.
- Native vs optimized shader with1/8 active lights: max channel difference<=1byte and zero pixels differing>1byte at both qualities. Moving peer0.05m steps across old cluster boundary: max luma step.00654; co-located disconnect luma exactly unchanged. No shader/page/GL errors.
- **48 max-effect/settings/resize/full-frame GPU cases passed**, including portrait/landscape, High/Low, reduced motion and invalid settings. Zero black/white-clipped pixels on the bounded bright gradient fixture; same2passes and stable program count through settings changes. This is not proof the historical production black panel is fixed.
- Off/Light/Retro-peak static street captures inspected: texture/geometry/torch details readable and outside-canvas controls intact. These are legacy city render fixtures, no Game/AI. See [Off](S04-evidence/off.png), [Light](S04-evidence/light.png), [Retro peak](S04-evidence/retro-peak.png).

## Controlled scene costs (ms, p50/p95)

Six fixed legacy World route cameras, same geometry/culler/PostFX dimensions within quality,20 warm samples per case/camera, two reversed case orders interleaved per camera. Four initial draws excluded. Total includes rendering+culling+readPixels GPU barrier, not gameplay FPS. All modes retain identical calls/triangles per camera. Low750x525/DPR.75; High1000x700/DPR1. Native baseline light slots are **Low1/High4**, even in the row with only1 active torch.

| Mode | Low p50/p95 | High p50/p95 |
|---|---:|---:|
| Released slots,1 active |3.4 /10.9|6.5 /13.7|
| Released slots,full old budget active |3.4 /6.6|6.6 /16.9|
| New8 slots,1 active, Off |3.5 /8.1|6.1 /10.2|
| New8 slots,8 active, Off |3.6 /5.7|6.5 /16.7|
| New8 slots,1 active, Light |3.5 /6.0|6.2 /15.4|
| New8 slots,8 active, Light |3.6 /5.5|6.4 /16.5|
| New8 slots,1 active, Retro peak |3.4 /6.1|5.9 /8.7|
| New8 slots,8 active, Retro peak |3.7 /6.3|6.0 /9.1|

These bounded results show a small Low median increase (~0.2ms for8active Light) and comparable High costs within run variance. They do not establish physical-phone performance or universal speedup. Initial unoptimized8-light shader costs were materially higher; the guarded native-equivalent early-out avoids that measured regression in this final fixture. Whole-fixture cache contains74programs after both native/optimized/material variants; receiver torch toggles/joins keep its3programs stable. Two render passes, no shadows/bloom added.

## Evidence and remaining integration

Committed S04-evidence contains raw receiver/movement/equality,48case GPU safety, world costs, captures and exact source hashes. World geometry/native PostFX baseline is committed e153ad0; **no uncommitted S01 city was copied**. GPU released via S04-GPU-DONE.json; all owned browsers closed.

Required root acceptance remains: combined committed S01 city + selected models + S02 V2 runtime, actual walking/current AI and eight moving peers, ingredient/readability/HUD/mic/replay checks, phone/device and cross-network evidence. Native torches remain unshadowed; light-through-wall behavior is not new occlusion proof. Exact historical black panel remains unverified. GPU receiver/camera fixtures do not claim gameplay completion or city repair.

CPU-only startup follow-up: audited frozen combined ac127a0 read-only after S02 entered actual gameplay. No unbounded S04 cache key established. Native parameter proof found screen-vs-HDR shader variant mismatch; added optional PostFX.compileSceneAsync target-correct warmup with immediate renderer-state restore and unchanged round/pool ownership.4/4 targeted CPU tests pass; no GPU or measured startup speedup claim. S04-WARMUP-AUDIT.md contains exact findings/counts/S02 hook. Earlier rendering/GPU evidence source remains436efd0; the new method changes warmup only.

Actual V2 Game attempt on be83337 was INVALIDATED, not accepted: old harness read raw vendor progress without x/z, producing NaN street motion that failed open. Six Low cases retained, no High result, browser/Vite closed and GPU released. S04-ACTUAL-GAME-ATTEMPT.md reports exactly three requested partial Low observations, all invalidated for matrix acceptance. CPU-only canonical streetSnapshot/identified finite-coordinate and complete CPU/time/GPU metrics correction passes10/10 tests including2340 actual frozen S05 reducer steps. No production/gameplay code patch; no rerun until root review/new freeze/new grant.
