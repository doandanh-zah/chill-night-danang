# Matched synthetic actor review — small upper-body change, gait not accepted

**The new90 upper body visibly changes, but the comparison does not convincingly resolve the stiff-looking gait.** At3m the head/neck tilts, shoulders/torso sway and arm poses differ more across phases than old588. Legs remain close and fairly straight; the sampled foot/leg changes are small. Root independently inspected the same sheet and reached the same limitation. Natural-gait acceptance and whole-sequence skin/clipping acceptance remain open.

![Matched3m actor crops](S04-evidence/synthetic-588-vs90/compare-3m-contact.png)

Top row:old588. Bottom:new90. Columns:0.5,1.0,1.5,2.0 synthetic seconds. The same crop and original native caption header are used for each matched frame, without enhancement. [6m sheet](S04-evidence/synthetic-588-vs90/compare-6m-contact.png) shows subtler differences at the greater distance. Crops aid inspection; complete original PNGs remain in the artifact directory.

## Exactly what ran

One root-granted **synthetic asset** pair, Low only, FOV72, camera3m/6m and identical existing neutral studio lighting. Reused the existing studio/capture APIs with real actor/runtime/skin per source. No Game, AI, life, round, normal-rAF, FPS, public-pointer-lock or physical-device proof is implied.

| Case | Runtime baseline | Tool head used | Native output | Wall time |
|---|---|---|---|---:|
| old588 | `588b78cc08a78957963b4d8145e6898cd7dbc1b1` | `92ba982adddcb45c620f7d12b5f69c28b9617153` |94 frames per distance,188 total |10.123s |
| new90 | `90d0e250ea66acb9aa785bdd64e9c2437e2c2c20` | `f6cd699213d59d39f0074bc0e3eb9fc25c1f3c4d` |94 frames per distance,188 total |8.626s |

Both reported `ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)`. All188 paired root positions, camera positions, FOV and frame dt values match between sources. Each source's212 runtime/asset/lock files match its own original Git object; only actor index/pursuer-motion differ between the baselines. The GLB/skin bytes are identical. Browser GLB responses, served actor/tool raw source and loaded transformed module hashes were recorded, with source/tool bytes rechecked after capture. No runtime file was overlaid or modified to produce the baseline.

The shared recorded-path input contains94 frames at fixed24fps. The first pose is0s and last3.875s; the root translates16.6016m. This is **explicit frame stepping** with a tool-follow camera, not wall-clock gameplay. It recentres recorded XZ travel to the origin and uses a flat studio floor; chase uses source speed4.5 and Game-equivalent run animation. This isolates asset appearance and cadence under matched input, not terrain/contact or chase behavior.

## Retained video and provenance

All376 original PNGs, both native reports/GPU-DONE files, derived videos, sheets and manifests remain at:
`/Volumes/ChillNightDev/artifacts/s04-synthetic-588-vs90-attempt1/`.

- `compare-3m.mp4` and `compare-6m.mp4`: old588 left/new90 right, full frames.
- Each source subdirectory has individual `motion-3m.mp4` / `motion-6m.mp4`.
- CPU ffmpeg/libx264 assembled all six MP4s from the retained PNGs. Each has94 frames,24fps,3.916667s including the final frame hold, video only/no audio. No native/GPU rerun was used for assembly.
- [review.json](S04-evidence/synthetic-588-vs90/review.json) includes native report hashes, runtime/tool/pose/served-module/GLB hashes, video probes/hashes and explicit unaccepted visual status.

The comparison is sufficient to see a small upper-body change. It is not sufficient to claim the legs look naturally animated, to certify all skin/clipping phases or to close the user feedback that the ghost moves stiffly. The uniform floor and Low/no actor-shadow view also limit physical foot-contact judgments. Both sessions logged the existing studio PCFSoftShadowMap→PCFShadowMap fallback; it was common to both, with no recorded browser error. This evidence does not justify treating the new motion as accepted public gameplay.

## Cleanup

Both browser sessions closed; both reports have `sourceStillMatched:true`, no failure/errors and `browserClosed:true`. Both Vite servers5266/5267 were stopped and ports checked without listeners. Per-source and pair-level GPU-DONE files report `released`. No retry, extra native case, runtime change, merge or deployment. Further GPU work requires a new root grant.
