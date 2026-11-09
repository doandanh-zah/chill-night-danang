# S01 read-only visual audit of actual Game freeze80c20f9

Historical diagnosis before the authorized CPU fix. Follow-up implementation/evidence is in S01-FACADE-NORMAL-FIX.md; the observations and limits below describe the unchanged frozen80c20f9 reference.

Reviewed all12 PNGs plus final controller path/harness source in S04-evidence/actual-game-80c20f9. Frozen source **80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6**. Ten relevant source/data hashes independently match S04's manifest. No runtime source changes, generateLevel/World build, browser, renderer or GPU. Only JSON reads, a small local-footprint subset and projection math (<1s audit process); S02's co-op run was not used or controlled.

All12 images end at the same recorded `(x,z,yaw)=(445.9259,475.0498,3.16671)`, facing approximately+Z. They vary quality, torch count and analog mode; **they are not12 camera headings or a camera-rotation reproduction**. The upper dark polygon and open-looking left facade persist in Off as well as Light/Retro, Low/High and1/8torch cases. Old shell-winding checks are not visual acceptance of this actual Game frame.

## Upper dark polygon: strong match to a legitimate canopy

`infill/216/3309`, frontage edge0, runs from `(445.321,474.955)` to `(445.291,481.919)`, length6.964m. Source `city.js:541–568` creates an awning when the first seeded RNG is below.42; this building gives **0.2498270671**, so the canopy is present. It projects0.85m outside the wall, from inner height3.2m to outer height2.8m. Awning material is DoubleSide (thin fabric); roof proper is FrontSide at building height16.5m. The camera's foot is0.6053m outside that wall and about0.15m before the canopy's near longitudinal end; the0.85m overhang reaches beyond its wall-offset. The lowest fabric height remains~1.18m above the nominal eye, not intersecting it.

Exact predicted far outer corner is **(446.142069,2.8,481.672664)**. Projecting through the recorded yaw and Game's72° camera at1000x700, nominal eye1.62m/zero roll, gives **pixel(496.38,264.21)**. The screenshot's pointed edge is approximately **(497,263)**. Predicted outer edge crosses screen top atx441.57; observed roughlyx436. Walking eye bob can vary±.04m and roll±.006rad, and exact final camera matrix was not retained. These small differences are compatible with the missing bob/roll metadata.

Conclusion: the shape's position, height and projected edge are strongly explained by this intended canopy underside. No evidence here establishes a bad roof normal/collision or the historical moving black-panel defect. Its dark underside may still be an art/readability concern, but removing it or changing postfx is not justified by this frame. A later authorized same-pose isolated mesh-ID/normal capture can close identity/lighting uncertainty.

## Left facade: real source-level closure defect reproduced

The source/data counterexample is **`infill/231/3594`**, a clipped procedural footprint with a very thin long appendage. After the current4mm ring cleanup, edge3 is still:

`a=(463.559,535.209)`, `b=(463.849,468.302)`, length **66.9076m**, midpoint **(463.704,501.7555)**.

`city.js:379–382` starts with left normal **(+0.999990607,+0.004334334)** in x/z and flips it only if a point0.1m along that normal is inside the footprint. At this midpoint:

| Probe offset | +normal inside | -normal inside |
|---|---|---|
| 0.00001m | true | false |
| 0.0001m | true | false |
| 0.001m | false | false |
| 0.004m | false | false |
| 0.1m used by source | false | false |

The10cm test overshoots the submillimetre strip and **retains the inward/east-facing normal**. Camera-side dot product is **-17.893684**, so that wall is backface-culled by the actual FrontSide material. This is a normal-versus-footprint failure; its triangle indices can still agree perfectly with the supplied wrong normal.

Meanwhile `exposedBuildingEdges` trims ground-level frontage walls of neighboring **3595,3597,3598,3599,3600,3601** against the appendage's opposing edge6; their frontage spans emit no wall. The appendage's outward/west-facing edge6 is retained only above neighbor height+.8m in those spans. Thus below those heights there is no front-facing plaster skin for the camera, while double-sided window/decorative planes can remain visible through it. Building3596 is a useful control: its street frontage still emits frombase0. Exact exposed spans and normals are recorded in the audit JSON.

This reproduces an actual missing exterior-skin chain in the source geometry matching the left-side visual suspicion. It does not by itself measure every visible pixel or prove all other houses defective. Rendering and colliders still consume the same footprint list, but correct collision occupancy does not ensure the visible exterior normal is correct.

## Proposed next gate; no patch yet

The current `cleanBuildingRing` removes collinear local backtracks, but this long appendage contains a small non-collinear jog near its tip; it survives. Raising a global cleanup tolerance or setting all walls DoubleSide would be an unreviewed workaround. A normals-only change could turn the appendage into an incorrect67m-long frontage at this building's16.5m height and still misrepresent neighboring height steps.

After S02 releases a CPU slot: isolate these exact footprint/edge IDs; inspect/normalize the clipped thin branch with an area/frontage/topology-preserving method; choose outward normals using ring orientation/local interior evidence rather than a fixed10cm probe. Recompute shared-wall spans and verify exterior visibility against occupancy, not only triangle-normal agreement. Recheck affected render/collider boundaries, frontage mapping, shop/cash/route clearances and building-height transitions. Any footprint/occupancy change needs root review and an explicit map-version decision.

After a separate GPU grant: compare the exact actual Game pose and a short controlled heading sweep, Off/Light with both facade and canopy IDs distinguishable, preserving normal gameplay. Check both street-side face visibility and overhead clearance. Keep old static shell CPU checks as supporting regression evidence only. No map/avatar/other-owner assets changed in this review; remediation waits for root's CPU/GPU slots.

Evidence: `S01-evidence/80c20f9-city-audit.json` contains verified source hashes, final poses for all12 cases, canopy world/pixel corners, local polygon/probes and emitted party-wall spans. This report is local evidence only; no code commit/deploy/GPU work was triggered.
