# S06 readable selected-ghost motion candidate

Based on integration `6151694` (the actor code is identical to actual-video source `588b78c`). CPU-ready candidate addressing the rigid advancing silhouette in guest video ~85.28–85.85 s. **Actual-Game visual acceptance remains pending.** Review documentation is separately delivered in PR #58 / `e840e6d`.

## What changes on screen

The selected model now alternates short calf/foot lifts, transfers weight over the opposite planted side, counter-swings the arms, bends the elbows, and leans the chest/hands forward more during chase. The head follows the body's weight transfer and retains the earlier turn lead. These movements affect the actual skin, not an extra mesh, whole-actor position wobble or a counter/test-only representation.

The source has 21 bones including calf/foot and shoulder/arm/forearm chains. The upper thighs remain on the restrained original clips because the tight, co-weighted thigh/front-cloth region cannot support a large running stride safely. New calf flex is bounded at 0.30 rad (~17 degrees), foot pitch at 0.14 rad (~8 degrees); hip shift is +/-18 mm and added lift 0–8 mm. Moving arms add at most ~9 degrees alternating swing plus ~10 degrees of chase anticipation. The head's extra slow roll is at most ~2.6 degrees. There are no facial/finger controls, foot-ground IK, new mocap or cloth physics claims. This is a deliberate short supernatural shuffle/glide, not physically planted human running at the authoritative 4.5 m/s chase speed.

Only `pursuer-motion.js` and the actor's local travel observation change runtime behavior. World root x/y/z/yaw, AI/colliders/capture distance, host speed/lives/rules, Game binding, model/clip/weight files and render budgets remain identical. Player/tourist/vehicle animation stays on its existing path. Per-frame observed travel damps the added shuffle if the rendered root stops despite a nonzero intended AI speed; no observation feeds back into simulation. Both LODs share the presentation clock. Capture/death suppress the overlay, and regression tests preserve all authored capture bone rotations **and translations** after blending. Restore-before-evaluate covers added translations as well as rotations to avoid accumulation when Three skips unchanged tracks.

## Evidence of a visible-size change — CPU projection, not visual acceptance

The measurement uses actual CPU-skinned body vertices with >0.5 influence from the named hand/foot/head bones. It measures their centroids over 20 samples across two steady-state seconds per motion/LOD, removes world-root travel, and projects through the Game landscape FOV of 72 degrees at a fixed 6 m / 1000×700 viewport. The baseline is the exact frozen actor/helper/vehicle source extracted from Git `6151694`, not a guessed static pose. JSON records both source hashes. Pixel ranges below are full peak-to-peak centroid excursions; they do not predict the exact rasterized video or establish perceived naturalness.

| Low, frontal camera at 6 m | Frozen baseline | Candidate |
|---|---:|---:|
| Walk: left foot vertical excursion | 0.75 px | 4.25 px |
| Chase/run: left foot vertical excursion | 1.19 px | 4.78 px |
| Walk: left hand vertical excursion | 1.29 px | 2.89 px |
| Chase/run: left hand vertical excursion | 2.48 px | 6.23 px |
| Walk: head lateral excursion | 0.60 px | 5.67 px |
| Chase/run: head lateral excursion | 0.60 px | 5.87 px |

High gives comparable motion (foot vertical ~5.05–5.57 px, chase hand ~6.31 px, head lateral ~5.72–5.94 px). The read-size regression deliberately rejects the old baseline; it is separate from skin safety and remains a heuristic until the Game capture.

## Skin/floor and integration checks

Four focused tests pass, including the existing interrupted blend, shortest-arc/rate-independent yaw, independent actors, LOD agreement, no accumulated zero-delta overlay, and exact authored capture pose checks. New checks evaluate complete triangle edges over 2 mm and the existing front-cloth envelope, using actual runtime poses for walk/run at both LODs. Each case adds six combined sharp-turn/gait samples. All safety gates pass: max edge stretch <3x, p99 <1.15x, front-thigh depth <=5 mm with >=99% envelope coverage, and sampled soles no lower than -5 mm.

For the straight-cycle measurements, worst High edge stretch is 2.025x / p99 1.063x, Low 1.323x / p99 1.050x, with no edges above3x. Maximum sampled front-thigh penetration is <0.8 mm; minimum envelope coverage is 99.43%. Lowest sampled foot vertex is approximately -1.3 mm. These bounded CPU probes cannot rule out every visible crease or contact issue.

Commands passed:

- `node --test tools/miquang-actors/pursuer-motion.test.mjs tools/miquang-actors/readable-motion.test.mjs` — four tests.
- `node tools/miquang-actors/verify.mjs --report /Volumes/ChillNightDev/tmp/s06-readable-motion/existing-verification.json` — existing geometry/robe/capture/lifecycle checks, with the reusable cloth probe refactor.
- `npm run build` and `git diff --check`.
- Byte comparison to base confirms unchanged Game, MonsterAI and both selected GLBs (High `252f7142…`, Low `17f296b3…`). No browser/GPU/benchmark launched; no main merge or deploy.

Evidence: `s06-evidence/before-readable-motion-6151694.json` and `s06-evidence/readable-motion-cpu-comparison.json`. Reusable measurement: `tools/miquang-actors/readable-motion.mjs`. The frozen baseline extraction and local logs are retained only on SSD at `/Volumes/ChillNightDev/tmp/s06-readable-motion/`; it does not ship an alternate runtime.

## Next root-owned check

When a separate GPU slot is granted, inspect the integrated candidate in actual Game at roughly the same Low frontal approach distance as the reviewed clip, plus a side/three-quarter approach and a patrol corner. Verify that the new calf rhythm, hand anticipation and body/head transfer are readable without looking like a dance; watch soles, robe front, cuffs and the already-wired capture transition. Include a short High/24 m LOD check. Keep normal AI/root/lives and record served module/model hashes. CPU read-size and deformation passes do not close that sensory acceptance gate.
