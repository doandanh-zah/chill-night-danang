# S06 suspended pursuit — authored motion candidate

Base `ee47be9b77dd9d3891c4194468f2b05df3921045`. **CPU-ready; no native/browser/GPU run, no sensory acceptance.** The PR71/77 observations are retained: correct Low calf ownership and small procedural changes did not establish a convincing cadence. This candidate deliberately changes the movement language instead of enlarging that stride.

## Art decision and concrete change

The chosen ghost is suspended and pulled forward: buoyant torso, dangling legs, chest leading direction, head maintaining gaze then tilting after the body, and asymmetric hands gathering/reaching/hanging. It does not pretend to plant human running steps inside the tight robe. Six authored poses form a closed 3 s patrol cycle and 1.8 s chase cycle; chase adds chest/arm anticipation. Hand opening, elbow flex and delayed head orientation are authored changes to the skeleton, not only a whole-model bob.

`authored-glide.js` interpolates the fixed poses once into ordinary Three AnimationClips at bundle load. Only walk/run/chase replace the corresponding runtime clip entries. The model files and their original animation buffers are untouched; idle/portrait, turn, capture and death stay original. No external motion library, new model, mocap or rig/weight edit. Both LODs use the same named bone pose data. The prior cyclic procedural calf/arm/sway layer is removed; only bounded direction response remains additive.

The skeletal Hips lift is constrained to 3–15 cm, with actual steady sampled sole clearance about 3.4–3.5 cm at the low end. Legs hang with a small ankle pendulum, not alternating stride. Chest/head rotation and one leading hand versus one trailing hand produce distinct silhouettes. Choreography stays asymmetric rather than flapping both arms together. Catmull-Rom interpolation and matching first/last keys close the loops.

The animation tempo follows observed rendered travel, with existing bounded cadence easing. Confirmed stops blend back to original idle rather than run in place. Walk/run retain normalized phase during their 0.26 s pose transition. World root position/yaw, AI path/speed, collider, life/capture rules and live camera are unchanged. Visual holders retain shortest-arc turn follow-through; head leads and arms drag briefly into the turn. The separate static capture portrait still uses original idle at delta 0.

## CPU evidence and limits

Twelve focused tests pass across authored glide, motion, actual skinned readability/deformation, loader and Low calf regressions. Full existing actor verifier and production build pass. Important checks include:

- deterministic closed quaternion/position loops and meaningful authored head orientation; pace response; no mutation of source clips;
- exact simulation roots, independent actors, High/Low agreement, normalized interrupted fades, no additive accumulation and stop-to-idle;
- complete LOD edges above 2 mm, actual front-thigh/cloth envelope, sampled soles, combined sharp turns and hover-to-capture transition;
- original capture bone rotations/translations after blending; loader lifecycle/retry and unchanged 45-vertex Low calf repair.

Current steady/turn gait skin results: High max stretch 2.52x / p99 1.14x, Low 1.55x / p99 1.12x (existing gates 3x / 1.15x). Thigh/front-cloth depth 0 with 100% sampled coverage. Hover-to-capture High max 3.86x / p99 1.32x and Low 2.08x / p99 1.28x, within the existing capture-specific 4x / 2x limits. These are bounded probes, not proof of every visible crease/contact.

At a synthetic frontal 6 m / 72-degree 1000×700 projection, the leading hand moves about 26–29 px vertically and the trailing hand 12–15 px; head/body rise is about 8 px. Arms also change relative to Hips, so the result is not only an elevated rigid scan. This is movement-size evidence; it neither measures rendered pixels nor proves that the choreography feels eerie/natural. Head centroid is intentionally fairly centred; a separate orientation regression checks the head's authored rotation.

The cloth probe subtracts **common Hips translation from both surfaces**, retaining the original relative 5 mm / 99% gate. Its new regression still detects a 30 mm body-only penetration. Absolute sole clearance is checked separately. Actual terrain/slope contact and game lighting remain for the root-granted Game observation.

Evidence: `s06-evidence/suspended-pursuit-cpu.json`; local logs `/Volumes/ChillNightDev/tmp/s06-hover-motion/`. All GLBs, geometry/UVs/materials/weights/binds, texture budgets and triangle counts match the base. Manifest records `suspended-pursuit-v1`, unchanged GLB clips and `visualAccepted:false`; old runtime visual markers cannot accept this authored version. No main merge or deploy.

## Prepared visual handoff

The existing studio accepts frontal 0° or three-quarter 45° at 3 m/6 m. The matched travel capture now declares the angle and verifies the authored-glide module's served source hash. CPU `--prepare` remains before any browser launch and requires exact committed runtime bytes. A new matching root grant and unique output directory are still mandatory for native capture.

Proposed sensory sequence: matched continuous Low at 3 m and 6 m frontal, then three-quarter 45°, watching hand shape/negative space, chest/head lag, suspended soles and cuff/robe integrity. Follow with actual Game normal-AI approach, a corner and a real stop/capture; include a short High / 24 m LOD boundary check. Reject a dancing/rigid bob or clipping even if CPU gates pass. Do not call this movement accepted from sparse contact sheets or a successful life ledger.
