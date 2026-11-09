# S01 approved fuel pickup sites

Additive export `buildMiquangFuelAnchors(level, anchors?)` from `src/miquang/city/fuel.js`. Existing `buildMiquangAnchors` envelope is unchanged. Based on reviewed city source `51d086facabd2e9cfc88f45843c1b687320ed31d`; isolated S01 follow-up branch `codex/miquang-v2-s01-vendor-route`. This first follow-up commit contains fuel data/test/report only; route experiments remain uncommitted and are not selected defaults.

| ID | itemId | qty | x,z | approach x,z |
|---|---|---|---|---|
| fuel:firewood:west | firewood | 2 | 455,700 | 456.6,700 |
| fuel:charcoal:west | charcoal | 2 | 395,360 | 396.6,360 |
| fuel:firewood:east | firewood | 2 | 1094,425 | 1092.4,425 |
| fuel:charcoal:east | charcoal | 2 | 1250,808 | 1251.6,808 |

S02/S07: build once from the current `generateMiquangLevel(seed)`, pass these four IDs as `approvedFuelSiteIds` to S07's internal `seedWorldFuelDrops(state,fuelAnchors,context)`. Host seeds once per round; no client creation/refill/action. For pickup, resolve the actual returned drop's `siteId` through fuelSites to validate host distance/LOS and submit existing `take_item` with `{dropId,qty}`. The site ID is not the generated drop ID. No new quest, team-life mutation or extra mission.

S03: the four IDs are valid stable S07 IDs and distinct from cash/shop IDs. Before enabling, accept/validate S07's optional `fuelSites` public section and allow drop.siteId to reference an approved fuel site. Preserve finite coordinates, allowed fuel item IDs and matching IDs; reject unknown site references. Missing support must keep host seeding disabled rather than silently discarding world fuel locations.

`node tools/miquang-fuel-verify.mjs` PASS: four deterministic positions across seeds7/48271, 36 footprint samples (1x1m footprint radius.4m), spawn-component reachability, no traffic/bridge/water/building placement, clear approaches within1.6m, swept approach and LOS. Full evidence in `S01-evidence/fuel.json`. No GPU run, selected pile rendering or final added prop collider proof. Final wood/coal props must retain this footprint/approach; S02 owns final proximity and snapshot integration.

Final safety correction: the earlier east charcoal target1250,800 overlapped the planned ingredients shop. Final target is1250,808, with a reserved-anchor guard keeping every fuel footprint/approach at least4.4m from shops, approaches, setup areas, respawns, cash and tourists. Use the latest corrected head, not fuel-only9077d57 by itself. Pass the already-built main anchors as optional second argument to avoid recomputing them.
