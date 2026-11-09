# S01 exterior-facing facade repair — CPU handoff

Follow-up source branch `codex/miquang-v2-s01-facade-normal-fix`, parent `ee213cdbb40b00bd00f2286eca8b022e3392a657`. The failing actual Game reference is freeze **80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6**. The frozen `city.js` hash matches the baseline loaded by the regression. Root can pick this fix commit independently of other streams; no main/Game/avatar/asset/provider changes or GPU launch.

## Fix and preserved contracts

`src/miquang/city/facade.js:exteriorWallNormal(points,a,b)` classifies both sides near the edge at0.1mm down to0.1micron, with quarter/midpoint samples; indistinguishable zero-width spans use ring orientation as a deterministic fallback. This replaces the10cm one-sided point probe for walls and business sign orientation in `src/city.js`. A10cm probe can leap across a submillimetre clipped appendage and retain an inward normal. Wall/roof materials remain FrontSide; there is no global DoubleSide workaround.

**Footprint coordinates, collider inputs, building heights, frontage indices and party-wall trimming remain unchanged.** Their data/span hashes are preserved byte-for-byte in the CPU regression. MAP_VERSION is unchanged because there is no occupancy/layout/protocol change. The residual thin appendage in the baked source is still present; topology cleanup would be a separate reviewed map change. This repair makes its actual exterior skin face the street according to the current boundary, rather than hiding it. It does not claim the thin source parcel is architecturally ideal.

## Before-fail / after-pass beyond winding

`node tools/miquang-facade-regression.mjs 80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6` builds actual full city.js meshes on CPU twice: frozen source versus fixed source, with shared current map and no Level/renderer. Canvas drawing alone is stubbed for texture creation. Tests use Three Raycaster against actual FrontSide `city-walls` mesh buffers, not synthetic quads or copies of the new normal formula.

Six real neighboring frontages: `infill/231/3595,3597,3598,3599,3600,3601`. For each, rays from the recorded actual Game street-camera x/z `(445.9259,475.0498)` at eye1.62 toward the frontage at height3m have **0 wall hits before →1 hit after**. Independent reverse rays from known footprint interior have **1 incorrect hit before →0 after**, proving single-sided exterior orientation. Actual point-in-footprint checks establish east interior/west street, and control3596 keeps an exterior hit in both builds. Genuine adjacent squares still trim the shared wall and preserve unequal-height upper returns.

The actual four canopy vertices for **infill/216/3309** are found unchanged in both built `city-awnings` buffers. Its legitimate overhang is not removed or labelled a bug. The earlier12screenshots are one pose, not a rotation sweep; the historical black-panel rotation issue remains unaccepted.

## Budget / geometry delta

Both CPU builds: **774 meshes,1,371,180 vertices,668,893 triangles,56,187,678 geometry bytes**. Delta: **0 /0 /0 /0**. Direction classification differs on967 outline edges across480 buildings; this is the scope of the general normal fix, not a hardcoded exception for3594. Full-build CPU observations were roughly0.52s each in the final local run, with cache/order uncontrolled; this is not a performance comparison or GPU/FPS result.

Other CPU checks PASS: `tools/miquang-city-verify.mjs` (10,786 buildings,40 party samples,243 setup samples,11,473 rider samples,41 sidewalk escapes) and S04's existing culling/bounds/ownership verifier. They support unchanged map/collision/route contracts; they do not replace actual Game visual acceptance. Standalone Vite city-entry compilation is CPU-only.

Evidence: `S01-evidence/facade-normal-regression.json` records frozen/fixed source hashes, actual ray intersections, all967 changed outline IDs, unchanged data/span hashes and resource counts. `S01-CITY-VISUAL-80c20f9.md` and its JSON retain the preceding read-only image/source diagnosis.

## Prepared actual Game capture; waiting for root freeze/grant

Capture plan is `S01-FACADE-CAPTURE-PLAN.json`. Root reviews this CPU commit first and supplies a new pristine frozen source SHA/worktree plus a separate GPU grant. No capture is started from a mutable working tree. Use the actual Game/S02 DEV hooks and S04's ordinary input controller on seed48271 to reach the old end pose naturally (35s prelude +4s measured controller window); retain normal AI/street updates and exact path/camera matrices. First reproduce the original pose, then stop movement input and turn normally through0/±15/±45/±90/180/0degrees relative to that heading, in Off and Light. Record street-side wall ray hits, canopy identity, camera matrices and paired PNGs. No teleport, time/life/AI injection, shader masking or moving canopy removal.

Compare baseline80c20f9 and the approved new freeze when granted. Recheck façade at heights below/above neighbor rooftops as well as at eye height. Report unexpected height/parcel appearance separately from normal correctness. Any black-panel claim requires the actual heading sequence, not the old twelve same-pose matrix images. Physical-device acceptance remains separate.
