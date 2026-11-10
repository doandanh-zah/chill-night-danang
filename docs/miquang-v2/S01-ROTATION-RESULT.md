# S01 native rotation attempt 1 — partial, overall acceptance remains open

Exactly one granted native attempt ran with runtime **ee47be9b77dd9d3891c4194468f2b05df3921045**, harness **b0e56c303f5ca831680b6f8afd8106330b4aff1b**, scope `one-solo-high30-three-stations-240s`. Original report, video and traces are unchanged on SSD. No retry, reload or second native/render job occurred. No runtime fix was made.

**Outcome:** 4 turns at 2 stations were recorded; 3 pass the reviewed decoded-video coverage gate. The canopy torch-on turn fails continuity. The two bridge-station turns did not run. The live pursuer captured the player while walking to station 3, and the harness stopped exactly as planned. This does not close full city/flashlight/black-panel acceptance.

## Observations and timing boundaries

- Wall **99.074 s including cleanup**, below 240 s. Ordinary UI Solo, random seed **2390742103**; High/30 fps/analog light, fixed video **1000x700**, native **ANGLE Metal / Apple M2**. Real main rAF, AI, clock, lives and collisions were active; only normal Input was scripted. This is not human/public pointer-lock evidence.
- The stop is `Capture/recovery interrupted inspection`, on `west-bridge-approach:walk`. Last sample ID 2742 records recovery active, observed game time **91.4592 s**, page perf **96100.2 ms**. These are different clocks from wall time and video PTS; no offset between them is assumed.
- **2742 observed renderer samples, 2445 decoded video frames.** Video PTS spans 0–97.76 s; first decoded marked frame is PTS 4.600 / ID 2. All marked frames join to samples; no internal invalid marker or ID regression. Initial 115 unmarked boot frames are reported separately.
- GL error/context-loss observations are zero across all samples. The report contains one runner interruption, no page/console error. The exact VT323 request used the recorded local empty-CSS fallback; HUD font appearance is not assessed.

## Decoded per-segment coverage

All PTS/IDs below come from video pixels joined to the original trace, not game-clock labels or inferred fps offsets. Pass means only the reviewed coverage/continuity gate, not automated visual acceptance.

| Station / local torch | Video PTS | First–last ID | Decoded / unique IDs | Observed camera rotation | Coverage gate |
|---|---|---|---|---|---|
| Spawn / on, clockwise | 6.280–16.280 s | 53–353 | 251 / 250 | +6.28268 rad | Pass |
| Spawn / off, counterclockwise | 16.880–26.880 s | 371–671 | 251 / 251 | −6.28237 rad | Pass |
| Thin facades + canopy / on, clockwise | 59.520–69.520 s | 1650–1946 | 251 / 241 | +6.28319 rad | **Fail: 280 ms hold, 0.18787 rad step** |
| Thin facades + canopy / off, counterclockwise | 70.040–80.080 s | 1962–2263 | 252 / 250 | −6.28319 rad | Pass |
| West bridge approach / on | Not run | — | 0 / 0 | — | Incomplete |
| West bridge approach / off | Not run | — | 0 / 0 | — | Incomplete |

Canopy-on video repeats ID **1889** at **PTS 67.480–67.720 s**; next changed ID 1891 is at 67.760 s (280 ms gate interval). The subsequent camera step to ID 1894 at 67.800 s is 0.18787 rad. These fail the previously fixed 200 ms / 0.13 rad limits; thresholds were not relaxed. The cause of this hold is not established, and it is not presented as a black-panel repro or an FPS benchmark.

**Native timing concern, not attributable only to video encoding:** in the same `thin-facades-canopy-3309:on-cw` segment, trace ID **1890 → 1891** has a **266.6 ms page-perf gap**, **100.0 ms observed game-time gap**, and renderer frame-counter delta **2**. Thus a native observer/rAF sampling gap is present as well as repeated video pixels. These observations do not identify an encoder, GPU, CPU, shader or scheduling cause, and do not establish constant lag.

| Sample ID | Decoded video PTS | Page perf | Observed game time | Renderer frame counter |
|---|---|---|---|---|
| 1889 | 67.480–67.720 s, repeated | 67503.0 ms | 63.0274 s | 3794 |
| 1890 | Not present in decoded video | 67536.8 ms | 63.0606 s | 3796 |
| 1891 | 67.760 s | 67803.4 ms | 63.1606 s | 3798 |
| 1894 | 67.800 s | 67835.9 ms | 63.1960 s | 3804 |

The PTS/ID association remains pixel-derived. In particular, ID 1890's perf time is not assigned an invented video timestamp. Coverage gates remain unchanged and the segment remains failed; no GPU repeat was run.

## Selected-pixel review, not a claim of continuous visual review

S01 inspected 32 heading samples (8 from each recorded turn) and all 13 frames across/adjacent to the failed hold. Those are **45 selected decoded frames**, not inspection of every intervening pixel or watching the entire video continuously.

In those samples, spawn house walls and river/bridge scenery remain readable as the camera turns. The façade/canopy station retains wall surfaces, the roof-edge canopy and shutters. No detached black screen-sized panel is established in the selected images; this is not proof that no transient panel exists elsewhere in the video. The dark overhead shape appears attached to the canopy edge, consistent with the retained canopy geometry; pixel-to-mesh attribution was not instrumented.

**Flashlight observation to retain:** at PTS **60.760 s / ID 1688**, and the nearby wall-facing headings, the close torch footprint is nearly white and loses much plaster texture. This is a concrete visual limitation in this run, not a validated lighting fix. Across-street surfaces retain more texture. No global lighting/style change was made, and the nearby wall frames should be reviewed before calling flashlight appearance accepted.

Lossless contact sheets on SSD keep each decoded **1000x700 RGB tile byte-identical** to its source PNG; captions live in separate 34px gutters. No brightness, colour, interpolation or tile resizing was applied. Thumbnails also exist for quick screening, but the native sheets and original video are the evidence.

## Cleanup, integrity and handoff

- `contextClosed=true`, video saved, **all 5 recorded owned processes exited**, final owned survivors `[]`, Vite closed. An independent post-cleanup check finds the recorded port **64469 closed** and no recorded PID alive. `GPU-DONE.json` says **released**; the slot was explicitly returned before CPU decoding.
- Exact runtime and harness heads remain unchanged; all recorded runtime/assets and harness file hashes match after cleanup. The runtime freeze is `/Volumes/ChillNightDev/verification/s01-rotation-ee47be9`.
- **Normal UI quit was not confirmed** (`uiReturnedToTitle=false`). Context/process teardown is recorded separately. No microphone permission/action occurred; tracks/PeerConnections/private Net teardown were not instrumented and are not marked passing.

## Artifacts (kept off Git)

Raw directory: `/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1`.

- [Original continuous video](/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1/solo-continuous.webm): **11,896,022 bytes**, SHA256 `20c38072fd26d9560ffd7e78adad7c2a2db22d0a0bf87b1e1d3e258ecea2199c`.
- [Spawn torch-on native sheet](/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1/contact-native-1.png), [spawn torch-off](/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1/contact-native-2.png).
- [Thin facades/canopy torch-on](/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1/contact-native-3.png), [held interval](/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1/contact-native-4.png), [torch-off](/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1/contact-native-5.png).
- `report.json`, `trace.json`, `trace-streamed.json`, `video-mapping.json`, `selected-frames.json`, `decoded-selected/*.png`, `GPU-DONE.json`, `post-cleanup-verification.json` remain in that raw directory.

The compact committed [manifest](S01-evidence/rotation-ee47be9/attempt1-manifest.json) contains exact heads, per-segment gates, cleanup/integrity observations and artifact hashes. The only post-run verification was CPU decoding/contact-sheet construction and integrity/process/port checks. No new native grant is assumed. No merge main or deployment occurred.
