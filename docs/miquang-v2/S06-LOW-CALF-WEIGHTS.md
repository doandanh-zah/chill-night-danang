# S06 bounded Low calf weight correction

Base integration `7d16a72b8a7d889cc0cf563de6df4030723e2fe1`. Corrects the measured Low left-calf weighting defect without changing selected model, geometry, clips, motion amplitude or world/AI behavior. **CPU-verified derivative; current-hash visual acceptance is pending.** Frontal foreshortening and the broader stiff-gait feedback remain separate sensory limits.

## Diagnosis and result

The Low build clears/recomputes weights after decimation. In the body material25 calf region (rest y 0.15–0.50 m; side x 0.04–0.20 m), its left calf followed mostly the thigh/foot instead of the knee. The right calf already agrees with High and is preserved.

| Mean knee-bone influence in sampled region | High | Low before | Low after |
|---|---:|---:|---:|
| Left calf / LeftLeg | 63.6% | 10.6% | 63.0% |
| Right calf / RightLeg | 75.7% | 75.2% | 75.2%, unchanged |

Of 45 left-calf vertices, knee dominance changes from 0 to 39. The transfer uses barycentric weights on the closest matching High **body** surface, then keeps/normalizes four influences by mapped bone name. Maximum surface separation is 2.904 mm. A 20 mm hard bound, anatomical selection, supported accessor-layout checks and affected-count bounds fail closed if the asset structure changes unexpectedly.

Only 45 Low skin tuples change: **749 bytes** in a 1,486,808-byte GLB. Every byte outside those JOINTS_0/WEIGHTS_0 entries remains identical, including other weights, geometry/UVs/normals, indices, binds, all seven clips, images and JSON. Triangles stay 12,439. High remains byte-identical at 49,777 triangles.

- Low before SHA256: `17f296b39a021f6474cd6bedbc1294a484af05edff37c2859573bb1eea5e3817`.
- Low after SHA256: `6e4f4dc444677c4dd13d74f0cb6e570b2d35b86aac099aae10a1a8b9e7e9a023`.
- Unchanged High SHA256: `252f7142189b078f48698157dc6620d8854be8ac2f8a70e5772b44fd5d6cf18a`.

## Pipeline and regression

`tools/miquang-actors/repair-low-calf.mjs` applies the bounded CPU transfer after the normal High/Low packaging step. It neither invokes Blender nor rebuilds the rig. It is idempotent and preserves first-repair provenance on a no-op rerun. The evidence records original byte blocks, so portable tests reconstruct the exact prior GLB and reproduce the shipped result without ignored/SSD source dependencies. Manifest/hash and derivative licence disclosure are updated. Prior hash visual gates are explicitly false for the new Low; no GPU release marker is rewritten.

Passed:

- Five tests across `low-calf.test.mjs`, `pursuer-motion.test.mjs`, `readable-motion.test.mjs`: exact/reversible byte scope, reproducible/idempotent repair, left/right anatomical profiles, and an independent 0.3-rad knee-flex probe proving the actual left-calf skin response improves >30% while the right calf is not dragged. Existing tests cover exact roots, independent actors, LOD clocks, capture pose, steady gait and sharp-turn full mesh edges/cloth/soles.
- Full existing `verify.mjs`, now also guarding anatomical calf ownership for both LODs: geometry/skin/robe/capture/lifecycle checks pass. The old Low fails the new ownership gate.
- Existing skin safety gates pass: complete edges above 2 mm, max stretch<3x/p99<1.15x in runtime gait/turn probes, front-cloth depth<=5 mm with>=99% envelope coverage, sampled soles>=-5 mm.
- Production build and `git diff --check` pass. Logs: `/Volumes/ChillNightDev/tmp/s06-low-calf/`.

Evidence: `s06-evidence/low-calf-repair.json`. No runtime actor/Game/AI edit, amplitude change, sideways gait, GPU/browser, merge or deploy. This fixes a rig/LOD inconsistency; a matched render at 3–6 m is still required to judge the leg rhythm and overall naturalness. No full Blender rebuild or new art acceptance is claimed.
