# S04 review candidate

Worktree: `s04`, branch `codex/web-demo-s04-review`, base `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7` / `codex/unity-port`. Only S04 paths are committed. Other streams' copied WIP stays unstaged. No merge/deploy.

**Draft: the exact production black panel remains OPEN.** This candidate fixes known postfx border/glow costs; it does not certify the owner's live failure or phone FPS. S01's newer canopy/320m-furniture changes are in its separate worktree and are absent from these measurements.

## Behavior

- No bloom, UV warp, synthetic black fill, always-on VHS band/grain or ambient fringe. Full-frame output retains restrained fear/hit/dead feedback; hit samples clamp to image bounds. High uses2x scene MSAA instead of4x. Current quality caps (DPR/pixels): High1.25/1,296,000, Medium1/921,600, Low.75/518,400. Actual canvas and HDR targets are capped, including repeated same-size calls. Invalid resize values cannot create NaN targets.
- Stable scene target avoids duplicate MSAA/depth storage. Resize/dispose repeat safely; disposed PostFX cannot draw a stale fullscreen pass.
- cullTiny keeps Three.js render frustum tests, preserves visible/non-default layers, handles current ancestors/camera/sprites/orthographic zoom and full dirty instance bounds. It releases its camera-layer bits on reset/opt-out/different camera layer. Skinned/additive/explicit opt-out renderables are kept. Reset never reveals gameplay-hidden objects. Call reset before an application changes layer ownership or switches to an independent camera.
- Existing ground tiling is reused; grouped/morph/interleaved/custom-instance/partial-draw geometry stays intact. Static-instance partition and opt-in visual-update cadence modules are provided; no physics/AI/network/audio update is gated by them. S01 owns their map integration.

## New walking + rapid yaw measurement

Real solo Game, fixed seed48271, W input, controller look +/-8degrees each tick reversing every6 ticks. 480 Game.update(1/60) calls =8 simulated seconds, **23.144m actually walked**, AI updated480 times in each run. No teleport, no artificially frozen AI, no render-only substitution. This first scenario is prologue: AI is naturally dormant/grace, so480 update calls do not establish active-AI acceptance. All six runs have the same path hash `7e3be74d...deebf96`, canvas and route. Main automatic loop/hidden ticker pause only to prevent duplicate simulation; Game handles collision/world/HUD/network timers.

Compare committed base PostFX (`3aa8be7`) against candidate on the **same copied combined S01–S05 WIP Game/map**, current culler in both variants. This isolates postfx/quality changes, not all stream changes or the deployed6bdc78df source. Independent fresh round per variant; one run each, first30 samples excluded. Same machine (Chromium/ANGLE Metal Apple M2),1000x700 CSSpx, DPR1 except Low.75. This is a controlled sequential comparison; load/driver noise remains.

Total means measured update + culling + render + GPU readPixels barrier in each frame. Simulation/update is reported separately. Browser scheduling intervals are in JSON; **no column is labelled FPS**. rAF median was16.7ms in all six runs.

| Quality | Update p50/p95 before->after (ms) | Total p50/p95 before->after (ms) | Draw p50 before->after | Triangles p50 before->after |
|---|---|---|---:|---:|
| High | .4/1.9 -> .5/2.1 | **16.5/18.8 -> 13.7/15.8** | 591->578 | 467339->467326 |
| Medium | .5/1.9 -> .4/2.0 | 10.8/14.4 ->11.1/13.1 | 543->543 | 466468->466468 |
| Low | .4/1.9 -> .4/1.8 | 7.2/8.9 ->7.2/9.0 | 395->395 | 413814->413814 |

High improves locally; Medium/Low are effectively unchanged (including slightly worse Medium median/Low p95). High deliberately trades4xMSAA+bloom for2x/no-bloom. Do not generalize this into device FPS or release acceptance. [Summary](S04-evidence/pr/walking-summary.json), [tested source hashes](S04-evidence/pr/source-hashes.json), [before](S04-evidence/pr/high-before.jpg), [after](S04-evidence/pr/high-after.jpg). Full per-frame rows are ignored raw artifacts, not committed dumps.

## One High seek-after-grace follow-up

Labelled initial-state fixture only: set quest.stage=seek, dreamAt=0 and time/elapsed=60s (casual grace45s expired), then normal blackout/cast update. AI position/state are not forced; no further teleport or AI freeze. The same W/controller alternating-yaw path runs8 seconds.

Both variants: AI **13.44m**, state **wander**,480 updates; three egg ghosts **18.82m** total movement; player **23.144m**. AI starts(462,612), ends(459.797,599.007), warp count0. Before/after route hash matches prologue and each other. This proves moving after-grace patrol/visual updates in this scenario; it is not chase/catch difficulty, full quest progression or phone acceptance.

High seek results (before->after): simulation p50/p95 **.4/2.1 -> .4/2.3ms**; render **15.8/17.1 ->13.2/14.4ms**; actual total **16.4/18.2 ->13.8/16.4ms**. Calls p50/p95 **591/627 ->578/614**; triangles **467339/473908 ->467326/473895**. AI/route determinism assertions pass. [Seek summary](S04-evidence/pr/seek-summary.json).

## Regressions actually run in this worktree

- `node tools/s04-render/verify.mjs`: current matrices, layers/visible/reset, moving instance bounds, static matrix/color/bound preservation, sprite/orthographic/hysteresis, tiling fallback, visual cadence/time, invalid quality dimensions. Passed.
- `node tools/s04-render/postfx-regression.mjs`: **45 full-viewport coverage cases**, zero shader-created black pixels, **90 resize/DPR-override cases** including portrait/landscape/4K/invalid dimensions, all qualities, three create/resize/dispose cycles with stable resources. Passed, zero page/shader/WebGL errors. This fixture uses only S04 modules and shared Three/Vite dependencies. [JSON](S04-evidence/pr/postfx-summary.json).
- `node tools/s04-render/regressions.mjs`:25 World cameras vs tiny culling disabled, moving marker native-frustum0 calls offscreen/1 after entry, High/Medium/Low resize and three World/PostFX replays per tier. Passed with stable geometry/texture counts (528/60,488/41,365/27). This ran on the combined copied WIP World, not the S01 latest branch. [JSON](S04-evidence/pr/lifecycle-summary.json).
- `node tools/s04-render/walk-benchmark.mjs`: prologue all three tiers and deterministic route assertions above. `SCENARIO=seek node tools/s04-render/walk-benchmark.mjs`: the one after-grace High follow-up above. Both passed on combined copied WIP.
- Exported S04-only commit5e60ed1 into a separate ignored directory (no other stream WIP), then ran Node assertions, production build and PostFX WebGL regression: all passed. Build100 modules, JS1159.76kB/333.28kB gzip. This is separate from the combined-WIP World/walking measurements.

The tools start/close their own server and use a private ignored cache. They need no particular /tmp path or manual snapshot. See [tool instructions](../../tools/s04-render/README.md). Playwright is optional external test tooling; no package/lockfile change belongs to this PR.

## Production black-panel boundary / dependencies

Reported production source is6bdc78df2ceb2def44f31bbf1cdf24f50355cb74, which has **no culling.js/cullTiny**. Earlier archived-source tests found a native dark region at camera(482,1.62,640), yaw120,pitch0: raw45.57% vs candidate45.56% near-black interior pixels. A ray hits an IcosahedronGeometry canopy (#1f3a1c) at5.336m, not a near-camera screen quad. This is real native darkness, not proof of the exact owner's invalid-looking panel. [Compact diagnostic](S04-evidence/pr/black-panel-status.json), [native view](S04-evidence/pr/native-view.jpg). No new live-production verification is claimed here.

Dependencies: S01 map/World integration and canopy/furniture work; S02 main/gameplay integration and complete camera/round/replay QA; S03 package/runtime networking; S05 content/events. PR URLs may not exist yet; root owns combined integration. S04-only clean-commit unit/build/PostFX checks passed as recorded above. Walking and World numbers above depend on the copied combined WIP and must be rerun after integration. Do not merge into main directly or close black-panel/phone-performance gates from this isolated PR.
