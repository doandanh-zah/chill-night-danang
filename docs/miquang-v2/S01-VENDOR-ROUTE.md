# S01 vendor route decision and CPU proof

Follow-up to reviewed city source `51d086facabd2e9cfc88f45843c1b687320ed31d`. Branch `codex/miquang-v2-s01-vendor-route`; fuel-only commit `9077d5757d0e975dc95c824d3901b410a6259d63` is independently pickable. No GPU rerun or S05/game/main/contract edits. Raw road/map/building/collider source stays the same as reviewed city; only rider route construction changes.

## Selected default versus options

`buildMiquangAnchors(level).vendorRoute` selects **bridge**, from `(478,610)` on west ramp to `(1250,574)` past east ramp, **790.1558m /21 points**. It returns via actual reverse/brake at the same endpoints; never closes a straight last→first chord. S05 source `a5b47af0e0a0b881c2115286a3249b0811779101` completes both directions in **158.6 simulated seconds (2.64min)** at maximum12m/s, 120s at >=10m/s. Full forward leg79.3s. Thus an unobstructed vendor returns to a fixed point in at most~2.64min before player stop/trade delays. This is the requested2–4min encounter cadence, not a claim under arbitrary player blocking.

Additive `buildMiquangVendorRouteOption(level,mode)` returns a vendor polyline only:

| mode | Selected? | Use |
|---|---|---|
| bridge | yes, default envelope | Compact two-bank Dragon Bridge service. Explicit heightAt hook required. |
| local | no, fallback | Historical352m /89-point west-bank route. Root can use it if final view/interception review rejects the bridge. |
| citywide | no, diagnostic only | 5506.41m /144 points, x446–1538,z210–950; ~701.8s each way and1404.2s round trip. Too slow to re-encounter in a~20min demo; must not become default simply for coverage. |

The citywide bottleneck is accumulated street-graph detours and junction/bend braking. The west210→560m section is352m; reaching a target `(1200,610)` south of the elevated east ramp adds~1916m on the original four-neighbour sampled path because approach parapets and ground road connectivity prohibit a direct sideways exit from the deck. Further east targets add long north/south street detours. Even collision-approved smoothing yields an11.7min one-way route. In contrast, choosing the actual east ramp exit `(1250,580)` removes that unnecessary off-ramp detour and gives a790m cross-bank service.

## Collision, grade and crossing semantics

Rider road planning may use the existing elevated deck/ramp height; static shops, kitchens and fuel placements still reject elevated bridge positions. Every road span sweeps at intervals<=.25m: centre disc radius.8m plus front/rear radius.35m at±.9m, checking current Level colliders and asphalt. Height change between samples is capped at50% grade to reject sideways jumps onto/off the deck; measured maximum **4.426%**. Median and parapet collisions remain active.

Four-neighbour4m grid stairs can be smoothed within8m of the sampled polyline only after the entire replacement span passes that sweep; failed spans subdivide back to original safe grid edges. Edges cap at64m, well below S05's250m segment limit;21 points fit its512 limit. This is not unchecked RDP interpolation through houses. Test fixtures retain blocked corners and direction reversals. All non-vendor anchors and convoy route coordinates remain equal to the reviewed source.

Actual S05 derives **3 slow windows** for the selected route: endpoints and the initial ramp bend (~20.94m), rather than treating every one of21 samples as a crossing. These are semantic brake/interception windows from S05, not surveyed OSM junction markers. S01 does not emit `crossing:true` at every road-grid vertex. S05 owns final crossing/turn classification and speed policy; captions should describe the bridge approach for this option. Root must pass a height callback into view/actor placement (`heightAt:(x,z)=>level.heightAt(x,z)`) or the rider would render below the elevated deck. No view/actor code was modified here.

## Reproducible checks and limits

- `node tools/miquang-city-verify.mjs`: PASS; selected default plus unchanged convoy routes total11,473 swept rider samples, deterministic anchors across seeds,40 party samples,243 setup samples,41 sidewalk escapes. SHA-coherent raw city pair and all geometry fixtures retained. `S01-evidence/cpu.json` has the full selected envelope.
- `node tools/miquang-vendor-route-verify.mjs /path/to/S05 default`: PASS;3,182 independent whole-vendor span samples,2,940 elevated samples, actual S05 centre+wheel/rotation runtime sweep in both directions, no blocked vendor. `vendor-route-default.json` records exact city/street source hashes and all timing metrics.
- Repeat with `local` or `citywide` to review alternatives; corresponding JSON evidence retained. A source-change guard rejects source mutation during the cross-owner run. This tool does not edit S05's worktree.
- S05's original city test has a fixed125s simulation window and asserts two complete route lengths. That window is too short for this new158.6s round trip; S05/root should scale it from route length/cadence rather than treating a clean route as blocked. The new independent test runs until both endpoint reversals within a bounded CPU budget.

No actors/convoys/trade delays during cadence timing; no player interception, selected assets, final station props, GPU, network or physical-device proof. Root retains final representative gameplay/visual acceptance and release authority. A failed final bridge view/intercept review should select the352m local fallback, not the rejected23min patrol.
