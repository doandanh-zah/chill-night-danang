# Actual V2 Game render matrix — completed on80c20f9

Frozen source **80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6**, new detached worktree /private/tmp/chillnight-miquang-v2-20261109/s04-actual-game-80c20f9. This is the single corrected12case matrix authorized after root reviewed7e63f9f and integrated approved vendor audio A. It does not reuse the invalidated be83337 attempt or the old static e153ad0 city fixture.

**12/12 cases completed and passed harness guards:** all CPU/time/GPU data finite, exact frame/interval/torch count, normal moving AI/street, same controller path hash across all cases, no GL/page/shader errors, no disjoint native GPU samples. Copies of all12 raw frame files also passed offline validation after packaging. Frozen tracked source stayed clean and all281 recorded source/asset hashes still match. No response patching, teleport, direct time assignment, forced win/lives/AI state or production/gameplay code modification.

Owned browser/Vite closed; port60422 verified closed, no benchmark/Playwright fixture process left. GPU released in S04-ACTUAL-GAME-80c20f9-GPU-DONE.json. No further GPU run planned. Boot+case wall times sum109.078s (excluding setup/artifact copying), within the480s scheduled budget.

## Backend, source and workload

Actual backend **ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)**, WebGL2. Requested desktop viewport1000x700/DPR1. Actual Low750x525/DPR.75, High1000x700/DPR1; two PostFX passes. Native EXT_disjoint_timer_query_webgl2 available:240 valid samples/case, first30excluded, **2520 accepted GPU samples** across12cases, disjoint0.

One real fresh solo Game per case, seed48271.35s natural prelude via2100 ordinary Game.update(1/60), then240 measured frames (4s); first30excluded from timing summaries. The main automatic frame/ticker/resolution adaptation is paused via reviewed DEV hook only to avoid duplicate stepping. Native rAF remains running; Game AI, authority, snapshots, world, HUD and street simulation/render view continue normally. These are controlled DEV-build frame costs with readPixels synchronization, **not reciprocal FPS**, production bundle/device acceptance or a completed playthrough.

Eight-torch cases include7 additional animated player-adapter roots as explicitly labelled kinematic render fixtures. They never enter players/network/authority/AI/economy/collision state. Their geometry/material/pose work and7remote beams are measured; this is not8network players. Normal pooled street-headlight inputs are replaced only for the exact1/8torch visual workload; street simulation/view remains active. Current player asset status is development-fallback-selected-player-missing; no new selected-player claim.

Approved A asset included in frozen source and hash manifest: src/miquang/audio/audition/vendor-maenavarro-new-10s.mp3, SHA256 **dd911fd3131451cd732f272de9529322a131d13850898e12b60ad657ed36ac5c**. Street diagnostics reported audioSpeechReady=true. Benchmark volume settings are0 and no nearby street cue was observed (seenCues0); this does not replace root's independent actual WebAudio/audition proof or prove worst-case overlapping-call/mic cost.

## Timing results (ms, p50/p95)

Total includes actual Game.update, extra render-fixture pose work, culling, renderer submission and synchronous readPixels wait. Native GPU column is measured GPU render time only, not inferred from the wait. Single bounded run, no statistical confidence/speedup claim across machines.

| Quality | Torches | Analog | Total | Native GPU |
|---|---:|---|---:|---:|
| Low |1|Off|8.0 /10.0|2.483 /3.273|
| Low |1|Light|8.9 /10.8|2.176 /3.239|
| Low |1|Retro|8.7 /10.8|2.207 /3.266|
| Low |8|Off|10.7 /12.6|3.743 /4.791|
| Low |8|Light|11.5 /14.2|4.428 /5.659|
| Low |8|Retro|11.7 /13.5|4.529 /5.463|
| High |1|Off|13.7 /16.3|6.716 /8.882|
| High |1|Light|13.9 /16.2|7.037 /10.181|
| High |1|Retro|13.8 /15.8|7.073 /10.144|
| High |8|Off|14.7 /18.0|7.558 /11.927|
| High |8|Light|14.8 /17.8|7.324 /13.173|
| High |8|Retro|14.8 /18.6|7.343 /13.130|

High8 p95 exceeds the16.7ms60Hz budget in all modes, including Off. High8Retro's largest retained sample is38.200ms (step35):2.4ms Game.update,0.2ms fixture,0.6ms cull,6.3ms submission,28.7ms sync wait; native GPU12.512ms. High8Light maximum25.700ms (step149), native GPU17.858ms. These are real sampled spikes; no driver/GC/texture-upload cause is established by this matrix. CPU medians are not summed to manufacture a GPU diagnosis.

Light versus Off changes total medians by about+.9ms Low1,+.8ms Low8,+.2ms High1,+.1ms High8 in this order-balanced single run; variance and caches remain. Further headroom review must include scene/extra-avatar rendering, since Off also crosses budget at High8. No new quality/default/resolution/gameplay setting is changed in this evidence-only handoff.

## CPU, geometry and resource observations

| Workload | Game.update median range | Game.update p95 range | Calls p50/p95 | Triangles p50/p95 | Geometry /texture counters |
|---|---:|---:|---:|---:|---:|
| Low1 |1.4–2.0ms|3.2–3.8ms|408 /514|273578 /469920|846 /100|
| Low8 |1.7–2.1ms|3.2–3.6ms|450 /556|550316 /746658|846 /142|
| High1 |1.7–2.1ms|3.2–3.7ms|486 /690|357477 /556381|1041 /115|
| High8 |1.5–1.9ms|3.0–3.4ms|528 /732|634215 /833119|1041 /157|

All cases report41renderer programs and2passes. The7fixture avatars add42draws,276738triangles and42uploaded texture entries while shared geometry counters stay constant within quality. These are observed counters, not a proven leak or an attribution to a particular asset/shader. Browser heap samples range roughly200–916MB with GC variation; this short matrix does not certify long-session memory stability or phone memory budgets.

## Loading and compilation

Fresh browser contexts per quality; assets/context reused across the6rounds of that quality. OS/browser-driver caches uncontrolled. Boot to title: Low2154.311ms, High1066.200ms,197resource entries each. Actual round construction+startup ranges1778.7–2174.8ms. Initial HDR compile waits54.0–253.2ms; extra fixture compile16.1–151.8ms. High8Retro is the first High case and has253.2ms initial/151.8ms fixture compile, while later High fixture compiles are16.3–20.4ms. No cold-driver improvement comparison is inferred. Full per-case compile arrays and resource timings are retained.

## Normal activity and matching

Each case has2340AI updates total,240measured; AI states grace1799frames/wander541frames, actual AI distance16.22999999998524m total and7.199999999993452m during measurement. All cases locally walked11.321273125892713m in the4s window. Canonical street snapshot motion is **53.724794732160035m**,2340finite motion samples,7identified vendor/tourist keys, revision2341. This uses streetSnapshot; no raw vendor-route progress subtraction.

Common actual controller path SHA256: **13a7d61b2c49742e8ffe87c55c00233789fa461bd61e2396497c396b56fd9a94**. All cases retain3shared lives and normal explore phase. No capture/win is fabricated. This window measures post-grace AI wandering, not pursuit/capture/convoy peak cost. Solo host street smoothing is0; guest100ms interpolation, real8-player networking/voice, device thermals and a real phone remain outside scope.

## Evidence

S04-evidence/actual-game-80c20f9 contains report.json (exact281source/asset hashes plus harness hashes),12full frame JSONs,12actual Game canvas images, validation.json and offline artifact-validation.txt. The invalidated be83337 evidence remains separately labelled and is never substituted into this matrix. Root owns final performance/release acceptance and any follow-up work.
