# S01 continuous actual Game rotation — ready for a separate native grant

Runtime source: **ee47be9b77dd9d3891c4194468f2b05df3921045**. This PR adds tools/CPU evidence only. No browser/GPU has run for this plan and no new scene defect or runtime fix is claimed. Historical keyframes are not reused as proof of a full turn. Claude's economy-view, authority recovery context and touch HUD remain outside this change.

## CPU audit on this runtime

`node tools/s01-rotation/cpu-audit.mjs` builds the actual city buffers/materials with only the texture-creation canvas stubbed. The six formerly missing exterior façade rays hit FrontSide plaster; the approved `infill/216/3309` canopy vertices remain. All city-shell triangle windings, bounding spheres and default layers are checked, with 720 camera/torch-transform steps. This is geometry/layer evidence, not drawn texture, flashlight appearance or black-panel acceptance. Eight relevant source files are hashed against `git show ee47be9:<path>`.

CPU level/navigation seed 48271 has swept-clear paths totalling about **259 m**, from spawn to the former thin-facade/canopy case, then to the west bridge approach. Native Solo uses the ordinary UI's random seed and records it; it recomputes paths with the actual Game collision service including live shop colliders. It never moves the player by assigning a pose.

Existing focused render tests (6) cover torch slots/material leases/facade culling. New tests (6) check grant refusal, font/request policy, marker corruption, missing/held/dropped/motionless video, observer boundaries and real **CPU VP8/YUV420 codec** ID/PTS decoding. No test opens a browser. CPU codec fixtures are synthetic markers, not game footage.

## Proposed bounded native attempt

- **One attempt, one browser/context, one normal UI Solo, High / 30 fps / analog light / 1000x700 DPR1.** Microphone permission remains empty; audio gains are zero and audio is not verified. Local Vite only; no room/provider/deployment write.
- The exact `GET https://fonts.googleapis.com/css2?family=VT323&display=swap` from runtime HTML receives HTTP 200 empty local CSS, recorded under `expectedFontFallback`, without a scene error. HUD uses its browser fallback font; font appearance is outside acceptance. No font bytes are fetched. Every other external request, another loopback origin, and every write remain blocked/errors. Page and console errors remain enabled; runtime HTML/scene modules are not rewritten.
- **240 s total:** scenario deadline 210 s including boot/walking/turns, 30 s cleanup reserve. Bounded PID-tree snapshots retain descendants and the browser's unique user-data-dir namespace before closing or killing; start times guard PID reuse. Fallback kills only those owned processes, then verifies every owned process exited. Unknown ownership/snapshot failure or survivors yield `cleanup-required`, never GPU released. The hard watchdog also writes `cleanup-required`. Every page evaluation and cleanup await is bounded. No reload/retry, second quality run or forced continuation after failure.
- Stations: spawn `(470.9,562)` for house/river; former thin facades and canopy `(445.9259,475.0498)`; west bridge approach `(474,600)` for bridge/river/buildings.
- At each station, settle movement; apply ordinary F Input if needed; one continuous clockwise 360° with local torch on over 10 s, then counterclockwise 360° with torch off over 10 s. Street actor torches remain real and are counted separately. Travel uses the existing S02 navigator and normal W Input, at walking speed.
- **Real main rAF, AI, clock, collisions and post pipeline stay active.** No manual Game.update/render, clock/AI edit, teleport, camera matrix write, response rewrite or renderer/culling workaround. Input keys/edges/look deltas are scripted through the DEV Game handle; this is not trusted human/public pointer-lock evidence.
- Capture/recovery, lost foreground, dialog, route failure, missing torch action, page/GL error or deadline stops the attempt and preserves partial evidence. The live pursuer can therefore make this scenario incomplete; no invulnerability or receipt suppression is added to rescue it.

## Trustworthy video/time association

The corrected PR50 recorder helper calls remote `video.saveAs()` **after context close and before BrowserServer close**. The recorder remains untested on this new native plan until granted.

A tool-only 164x16 DOM marker at the top left encodes 8 magic bits, a 24-bit sample ID and an 8-bit XOR checksum. A readable adjacent label shows ID, page perf, observed game seconds and segment. The marker is outside the scene/canvas and does not receive input. The observer samples only when the real renderer frame counter changes, recording camera quaternion/position, yaw/pitch, flashlight state, source seed, GL state and render settings. A browser-to-Node binding retains samples even if final page export fails; both original and streamed traces are saved.

After release, `decode.mjs` uses CPU ffprobe/ffmpeg on the **actual saved video**, preserving every native PTS without fps resampling. It decodes each marker from video pixels and joins that ID to its observed camera sample. It does not infer an offset from perfMs, game clock, harness start or assumed frame rate. Repeated frames retain repeated IDs. Invalid IDs inside the marked interval, timestamp/ID regression or mismatched decode counts fail closed.

Each of six turn segments needs at least 180 distinct decoded IDs, at least 6.15 signed radians (within 0.133 rad of 360°), no decoded gap over 160 ms, marker hold over 200 ms or yaw step over 0.13 rad, and correct observed local torch state. These are coverage/continuity gates, **not an FPS benchmark or automated visual pass**. Continuous video and intervening pixels still need inspection for black quads, disappearing faces, canopy behaviour and torch washout. If a panel appears, identify exact PTS → marker ID → camera/source/segment before a narrow scene fix and separately granted rerun.

## Commands and artifacts

CPU preparation from the S01 SSD worktree:

```sh
node tools/s01-rotation/run.mjs
node tools/s01-rotation/cpu-audit.mjs
node --test tools/s01-rotation/*.test.mjs tools/s04-render/miquang-render.test.mjs
```

**Do not run the following without a fresh root grant.** Root supplies a clean exact-source freeze on SSD. The harness itself runs from this PR's worktree/commit, whose hashes are retained separately from runtime source.

```sh
S01_ROTATION_SOURCE_ROOT=/Volumes/ChillNightDev/verification/s01-rotation-ee47be9 \
S01_ROTATION_OUT=/Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1 \
S01_ROTATION_GPU_GRANT=ee47be9b77dd9d3891c4194468f2b05df3921045 \
S01_ROTATION_GPU_SCOPE=one-solo-high30-three-stations-240s \
S01_GPU_SLOT=exclusive node tools/s01-rotation/run.mjs --run
```

Expected artifacts: `ATTEMPT-STARTED`, `report.json` with runtime/harness hashes, `trace.json`, `trace-streamed.json`, `solo-continuous.webm`, `GPU-DONE.json`. Report title/normal Quit separately from context/process shutdown; track/PC cleanup is not instrumented and cannot be inferred from browser exit. An exclusive marker prevents reuse of the output directory. Preserve partial/failing artifacts unchanged.

After GPU release, CPU-only mapping:

```sh
node tools/s01-rotation/decode.mjs /Volumes/ChillNightDev/artifacts/s01-rotation-ee47be9-attempt1
```

Output: `video-mapping.json`, every decoded PTS/ID plus coverage assessment. No merge main/deploy is included. Low/mobile/8-player/voice/WAN/full-round acceptance remains separate.
