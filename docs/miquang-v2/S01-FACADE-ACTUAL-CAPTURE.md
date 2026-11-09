# Actual Game facade and heading capture — GPU released

Approved new freeze **8dfeb0476515f70495fa73d6bd892683ee763293** versus baseline **80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6**, each in a newly created pristine detached worktree. Among all recorded served source/assets/package hashes, only **src/city.js** and **src/miquang/city/facade.js** differ. No response patch, production-source edit, teleport, clock/life/AI injection or map/actor/asset substitution.

Capture harness was committed BEFORE launch as **df8e5df4a5c9d1a1a46ba0d0837c13000475e420**. Its two file hashes plus the unchanged S04 normal-driver/metrics hashes are in the report. Actual runtime used native **ANGLE Metal / Apple M2**, High1000x700/DPR1, one active torch, Off/Light. Batch completed in **35.959s**, below the120s cap, with exactly2sources and36PNG captures. No GL/page/shader errors.

## Result and matched movement

The six affected actual frontage rays have0 street-side wall hits in baseline and1 in corrected Game at every retained capture. The control3596 stays visible; it has1 intersection before and2after because the now-visible thin appendage also overlaps its frontage. This is retained source topology/coplanarity evidence, not a new collision or geometry-count change. No topology cleanup is claimed.

Visual review of all36 images through CPU contact sheets, plus full-resolution0°/+45°/+90°/180° frames, shows the formerly see-through left ground facade replaced by a continuous plaster skin with the existing windows/ledges. In particular:

- Original pose Off: [before](S01-evidence/facade-capture-8dfeb04/before-0-off.png), [after](S01-evidence/facade-capture-8dfeb04/after-0-off.png).
- +45° Light, direct view of the former opening: [before](S01-evidence/facade-capture-8dfeb04/before-4-light.png), [after](S01-evidence/facade-capture-8dfeb04/after-4-light.png).
- Corrected +90° Light: [facade](S01-evidence/facade-capture-8dfeb04/after-6-light.png); 180° Light: [return street](S01-evidence/facade-capture-8dfeb04/after-7-light.png).

Both actual Games followed the normal S04 input prelude (seed48271,2100+240updates at1/60) and matched controller path hash **13a7d61b2c49742e8ffe87c55c00233789fa461bd61e2396497c396b56fd9a94**. Original capture camera is exactly `(445.9258713,1.5882473,475.0497904)`, including real walking bob. Exact view/world/projection matrices and poses match between sources for all18 paired captures.

From there, the normal player look API and ordinary Game.update/render executed the requested **0,-15,15,-45,45,-90,90,180,0°** sequence. Each source rendered **175 actual intermediate turn frames**, max yaw step.08rad with normal1/60 elapsed increments. AI moved another5.25m; street revision advanced2341→2516. Normal coasting after releasing movement shifted the foot0.22583m; this exact shift and the entire turn trace also match between sources. No forced alignment or position reset hid that motion. Off/Light images at each heading share the same Game pose and clock.

## Canopy and rotation boundary

The approved3309 canopy's actual four world vertices are retained in both sources and identified as `city-awnings` in every frame record. The overhead dark shape remains at the original pose; it moves with the perspective when turning toward/away from the facade. It is not removed as a workaround. No separate disembodied black panel is visible in the retained heading samples.

This is now a real rendered camera-turn sequence, not the old twelve same-pose images. **However, only the9heading keyframes per mode/source were saved as pixels.** The175intermediate frames have exact camera/pose traces, not a continuous video or pixel recording. Therefore a transient single-frame artifact between keyframes, other routes/devices, and the historical broad black-panel complaint are NOT certified resolved. No full-playthrough/phone/FPS/mic acceptance is inferred.

## Cleanup and artifacts

Both solo Game instances ran their normal beforeunload teardown: `gameDestroyed=true`, `netClosed=true`. Each browser context and Vite server closed, and both ports were independently confirmed closed. Browser.close completed and `GPU-DONE.json` records **released-to-S02**. No capture/browser/Vite process remains; no more GPU work is planned by S01.

`S01-evidence/facade-capture-8dfeb04/` contains36original PNGs, report.json with exact source/asset/harness hashes and camera/ray/turn metadata, validation.json with independent pair/clock/matrix checks and PNG hashes, and GPU-DONE.json. Temporary Vite caches and derived CPU contact sheets are outside the packaged evidence. Root owns acceptance/release and S02 may use GPU immediately.
