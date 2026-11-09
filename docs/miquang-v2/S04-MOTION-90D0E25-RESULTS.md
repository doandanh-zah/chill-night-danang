# Native motion/capture attempt at90d0e25 — visual acceptance open

**One native attempt completed;22/22 capture structural checks passed, but the planned world-gait/skin visual acceptance is not established.** GPU is released. No retry, source edit, merge or deployment. Keep the original artifacts, including held/missing visual intervals.

Source: `90d0e250ea66acb9aa785bdd64e9c2437e2c2c20`, pristine `/Volumes/ChillNightDev/verification/motion-90d0e25`. This contains S06 readable motion candidatefac3 and S04 observer1d92. Fixture SHA256 `08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555`, unchanged existing broker/service60441/frontend60440, real issued TTL, `rotationResume:null`. Source stayed clean/frozen. Both contexts reported Apple M2/ANGLE Metal, WebGL2 without loss. Explicit Low/30fps/Light; no native reduced-motion or High case.

## What the observer recorded

Round `524ae121-8664-4d46-bfa1-5819668530f5`, observed random seed1381091723. Normal UI and Input, live AI/authority, no injected life/event/pose/clock/resources or input.locked. Matching host/guest ledgers:

| Authority time | Victim | Remaining shared lives |
|---:|---|---:|
| 30.0074s | Host | 2 |
| 68.9504s | Guest | 1 |
| 79.6450s | Guest | 0 |

Host recorded one face/capture cue; guest two. Reader routing/dedupe and terminal zero delivery passed; guest final face-active interval1104.3ms preceded its end panel with no sampled overlap. These are observed application-state/cue-count facts, not a substitute for visible footage or listening. No browser/console/controller errors were recorded.

The requested gait window opened at browser perf72601.9ms, game64.6936s, distance9.7098m. It ended at perf76661.8ms, game68.5344s, reason `window-elapsed`; observed duration4059.9ms, minimum distance3.0007m, maximum9.7098m. The normal ghost closed on the backpedalling player. It did **not** stay6–10m for the entire window. Only14 of34 active100ms samples were in6–10m; first-to-last in-band sample span1467.1ms, which is a sample span rather than an exact integrated duration or visual proof.

## Decoded video findings — use actual PTS/HUD

Browser perf time is not an interchangeable WebM seek time. The initial suggestion to seek72–78s from perf data was provisional and is superseded by direct frame decoding below.

| Guest video PTS | Directly decoded HUD/content |
|---:|---|
| 64s | HUD00:56, ordinary approach |
| 68s | HUD00:59 |
| 70s,74s,75s,77s,79s,81s | Same world composition/HUD01:01, no clear nearby gait interval.79s and81s PNGs have identical SHA256 |
| 81.2s | HUD01:12, second shared loss has already happened |
| 82s | HUD01:13, after recovery |
| 84s | HUD01:15, world actor visible farther down path |
| 86s | HUD01:16, world ghost visible |
| 88s,90s | HUD01:17, nearer world ghost; held composition again |
| 92s,94s,96s | Final result panel |

The scripted game64.69–68.53s window is not established as a readable uninterrupted gait sequence in the decoded recording. This is an evidence limitation; no recording/renderer/network/SSD cause is proven. A partial **different**, farther approach is visible around video84–88s after the second loss. Native traces near those HUD seconds report wander/walk and ghost distance roughly24→14m, with the host over170m away. It can support independent review of limited world poses, but is not the intended3–5s close6–10m gait view or proof that the revised motion/skin looks good.

Representative exact decoded frames: [79s](S04-evidence/motion-90d0e25/guest-video-79s.png), [81.2s](S04-evidence/motion-90d0e25/guest-video-81.2s.png), [86s](S04-evidence/motion-90d0e25/guest-video-86s.png), [88s](S04-evidence/motion-90d0e25/guest-video-88s.png). These were extracted with CPU ffmpeg `-hwaccel none`; no second browser/GPU run. Root/S06/S01 independent video review remains necessary. **Motion and skin visual acceptance stay open.** This run also lacks separate guest face PNGs; their logged intervals must not be mislabeled as screenshots.

## Artifacts, scope and cleanup

Original files remain at `/Volumes/ChillNightDev/artifacts/s04-motion-90d0e25-attempt1/`: untouched report.json, GPU-DONE.json, original screenshots, both full videos and CPU-decoded frames. [Committed review.json](S04-evidence/motion-90d0e25/review.json) contains source/fixture/harness/raw-report hashes, exact event timestamps, video probes/hashes, scalar assessment and explicit open visual status.

- Host continuous video:8,306,002bytes, SHA256 `563752235db2510a2d37e53b8247a20293f4678d523edd6a05e293bb74d1f62f`.
- Guest continuous video:9,041,495bytes, SHA256 `e07874f5c2f24e1dbdf0b92d8f6a291dd4de9853bec6dc4460ae474f320e4541`.
- Both containers: VP8,1000×700,25fps,98.16s, **video stream only/no audio**. Original recordings were not restarted/trimmed; continuous file duration does not imply uninterrupted fresh scene frames.
- Scenario96,941ms /180,000ms budget; cleanup10,149ms /45,000ms reserve. Both UIs returned to title, both contexts finalized, both `saveAs()` calls succeeded before BrowserServer close; BrowserServer exited and Vite closed. GPU-DONE reports `released`. S03 owns its separate broker fixture.
- English default/click-to-play remain; neither trace ever held pointer lock. No trusted public-pointer-lock, human audibility, physical-phone, WAN/selected-relay-path, eight-player or ICE rotation/resume claim. Audio ready/cue counts are diagnostics only.
