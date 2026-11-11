# S04 rendering checks

Current authored-glide actual Game preparation (CPU only, pending a fresh root/S03 grant): [`S04-GLIDE-ACTUAL-GAME-PREPARATION.md`](../../docs/miquang-v2/S04-GLIDE-ACTUAL-GAME-PREPARATION.md). `capture-game-run.mjs --prepare` launches nothing. Capture videos now use S01-compatible visible IDs; `capture-game-decode.mjs /absolute/attempt host|guest` decodes retained media with CPU ffmpeg. Optional 25 s CDP diagnostics are off by default and require their own exact-source grant; they do not establish FPS acceptance.

Run these commands from the repository root. Three.js and Vite use the existing node_modules; do not install into a shared symlink. Browser checks need Playwright available as `playwright`, or set `PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs`.

```sh
node tools/s04-render/verify.mjs
node tools/s04-render/postfx-regression.mjs
node tools/s04-render/regressions.mjs
node tools/s04-render/walk-benchmark.mjs
# Requires the combined S02 Night1 runtime:
SCENARIO=seek node tools/s04-render/walk-benchmark.mjs
```

Each browser command starts and closes its own local Vite server on an available IPv4 port. HMR is disabled. Its dependency cache and generated baseline source stay in this checkout's ignored `raw/verification/s04-render/` directory, never in shared node_modules. No pre-existing /tmp server, external signaling, microphone or media permission is required. Set DANANG_URL only to use a deliberately prepared compatible external dev server. Run GPU checks sequentially.

- **verify.mjs:** culling/layer/reset/current matrices, sprite/orthographic/instance bounds, static chunk matrix/color preservation, tiling fallback, visual cadence/time and quality caps. Runs without Playwright.
- **postfx-regression.mjs:** isolated WebGL fixture, uniform full-viewport coverage at fear/hit/dead/invalid-input extremes, all quality tiers, repeated portrait/landscape/4K/invalid resize, forced renderer DPR override, bounded resources and repeat-safe disposal. Can run from the S04-only commit; no other stream modules needed.
- **regressions.mjs:** real World fixture at25 cameras, compare tiny culling enabled/disabled, moving marker/native frustum, resize and three World+PostFX replays at every quality. Does not prove main.js gameplay replay or physical phone performance. Source scene.js and index.html are its fixtures.
- **walk-benchmark.mjs:** boots the real solo Game twice per quality. Scripted W input continuously walks while controller look alternates8 degrees each tick, reversing every6 ticks. Game.update advances480 ticks at1/60 (8 simulated seconds); AI/collision/world/HUD/network timers continue. Main's automatic loop/ticker pause only to prevent double simulation. First30 samples are excluded from summaries. Records simulationMs, renderMs, totalMs (update+cull+render+GPU readPixels barrier), CPU submission and browser rAF intervals, plus calls/triangles. These are controlled frame costs, not FPS. Both pipelines use the current culler; the comparison isolates PostFX. Independent fresh rounds must have matching deterministic path hashes, canvas dimensions, stage and seed. Default prologue naturally has dormant/grace AI. SCENARIO=seek runs only High by default, using a clearly labelled initial fixture at time60s after45s grace; it asserts actual AI movement and reports distance/states/egg movement. It needs S02 Night1 modules and does not prove full quest progression or chase difficulty.

The walking baseline is read from committed `BASE_REF` (default3aa8be7) into ignored raw/, not checked out over WIP. Baseline High includes4xMSAA+bloom; candidate High uses2x/no-bloom, a deliberate quality tradeoff. All runs use1000x700 CSS px, DPR1 (Low .75). `QUALITIES=high` limits a smoke run; `OUT=relative/path` chooses artifacts. Full frame rows stay in ignored raw/. The PR commits only summaries and representative images.

The S04-only commit retains the old base gameplay/map. Walking numbers in S04-REPORT.md were measured on the copied combined S01–S05 WIP snapshot and depend on those streams; they do not certify the final integrated head. The exact reported production black panel remains open. The no-warp/no-black-mask test only proves the post shader does not create synthetic borders.
