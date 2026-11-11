# Actual V2 Game attempt — INVALIDATED, GPU released

Frozen Game source **be83337d0a3d8da9e08fdce17238095a1c5fda4e**, detached /private/tmp/chillnight-miquang-v2-20261109/s04-actual-game. Harness **a52d146961e337ae11ddaf4accda5bd298d93175**. A fresh root grant authorized only the bounded12case matrix. Dependencies were a read-only-use node_modules symlink; no npm install/ci and no edits to frozen source or another owner. Recorded source byte hashes still match after termination; detached tracked tree remains clean.

**The matrix did not pass.** Six Low cases were stored before shutdown, no High result. On noticing street.distance=null, S04 terminated only owned PID84365 (exit143), verified Vite59563 closed, and verified no Playwright Chromium fixture process remained. No second GPU run. S04-ACTUAL-GAME-GPU-DONE.json explicitly releases the slot and marks acceptance false.

## Measurement failure

The raw S05 reducer stores vendor route progress `s/dir/state`, not world `x/z`. The harness incorrectly sampled `g.run.street.vendor` directly. Subtraction of absent coordinates produced NaN; JSON serialized it to null, and the check `distance <= 0` failed open because NaN comparisons are false. This is an owned instrumentation bug, not evidence that Game street motion or gameplay failed. It invalidates all six partial cases for matrix acceptance; none is presented as a successful played round, win,8network clients, physical phone or production FPS result.

Original report/frames remain unaltered under S04-evidence/actual-game-be83337-invalidated. The original status was still running when SIGTERM closed the fixture; INVALIDATED-summary.json and this report explicitly correct the experiment status without rewriting original samples.

## Three requested partial Low results — all INVALIDATED for whole-matrix acceptance

Backend actually recorded: **ANGLE Metal Renderer: Apple M2**. Canvas750x525, DPR.75. Total is update+fixture+cull+submission+readPixels barrier; native GPU milliseconds are EXT_disjoint_timer_query_webgl2 measurements, not inferred FPS. Values below are partial observations only; full precision and all raw frames are retained.

| Invalidated case | Total p50 /p95 ms | Native GPU p50 /p95 ms | Calls p50 /p95 | Triangles p50 /p95 |
|---|---:|---:|---:|---:|
| Low1 Off |8.4 /10.3|2.183875 /3.219083|408 /514|273578 /469920|
| Low8 Light |10.3 /13.5|3.690999 /5.783625|450 /556|550316 /746658|
| Low1 Retro |8.8 /10.7|2.169375 /3.204958|408 /514|273578 /469920|

In each of these partial cases:240 measured AI updates,7.2m actual AI movement in the4s measured interval (wander),11.321273125892713m actual local controller walking;35s natural prelude plus4s measured, no direct time/position/win injection. Native GPU summaries each use210 samples after excluding30 warm frames. Street coordinate-distance evidence is invalid; revision2341/visible actors are not substituted for that missing proof.

Round load /initial HDR compile /fixture compile respectively: Low1Off2090.5/276.5/17.400000002235174ms; Low8Light1965.5/67.60000000149012/19.300000000745058ms; Low1Retro1919.5999999977648/80.30000000074506/17ms. Context/assets were reused within Low; no cold-driver speedup is claimed. Seven extra avatars/torches are kinematic render fixtures outside players/network/AI authority. The solo host smoothing path is0; guest100ms interpolation was not exercised.

## CPU-only correction and proof

- Sample only `modules.street.streetSnapshot(run.street)`, the existing canonical projection. Typed stable keys vendor/tourist/convoy plus actor id; validate every finite x/z and unique identified key before committing any motion total. Missing/inactive gaps reset previous pose rather than count a teleport. No fallback guessing or skipping unknown positions.
- Require finite CPU/frame/compile/load/resource metrics, path coordinates, actual interval/step count, AI activity and canonical street distance. Supported native GPU samples must all be finite; unsupported GPU values remain explicitly null; disjoint/incomplete GPU samples reject the case. Deep numeric guard prevents unrecognized NaN/Infinity fields escaping. Partial/rejected frame artifacts are retained on failure.
- New pure measurement helper and harness hashes are recorded. No production/Game/world/street reducer or asset code patch. The diagnostic helper can be served read-only from its owned path; no application response rewriting.

Actual CPU command (no GPU):

```sh
S04_STREET_MODULE=/private/tmp/chillnight-miquang-v2-20261109/s04-actual-game/src/miquang/street/index.js node --test tools/s04-render/miquang-game-metrics.test.mjs tools/s04-render/miquang-game-plan.test.mjs
```

**10/10 passed**, including actual S05 create/step/streetSnapshot over2340 steps with synthetic straight roads and host callbacks: canonical cumulative motion246.6358333333284m, identified vendor+tourist keys, every sample finite. The same reducer sequence reproduces raw-state NaN and the old false `<=0` guard; new tracker rejects raw state. Tests also reject NaN/null distance, missing ids, duplicated/undefined positions, incomplete clocks, invalid CPU/native-GPU values, disjoint timers and nonfinite boot/resource timing. See cpu-correction-tests.txt. This is schema/reducer proof, not a GPU rerun or actual Game completion.

Integrated checkout test command is simply `node --test tools/s04-render/miquang-game-metrics.test.mjs tools/s04-render/miquang-game-plan.test.mjs`. It resolves its own ../../src/miquang/street/index.js by import.meta.url; no /tmp/private raw dependency is hardcoded in tests. The optional S04_STREET_MODULE override above records the exact old frozen reducer used from the standalone owner branch, where S05 files are intentionally not copied. Integrated source contains S05 and runs all10 tests without the override.

Wait for root review, a new frozen source and ONE new GPU grant before any corrected matrix. The previous grant has ended. No performance acceptance, release/deploy or gameplay changes are implied by this CPU fix.
