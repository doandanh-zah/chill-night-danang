# S07 delivery report

Date: 2026-11-09 (Asia/Ho_Chi_Minh). Worktree: `/private/tmp/chillnight-miquang-v2-20261109/s07`. Branch: `codex/miquang-v2-s07`, based on `e153ad058f0a7024e8dfb075e19fff33a0e41e71`. Original implementation SHA: `bd46055ecf7c92012436a2d3e18cb768c680b9a7`; **current concurrency/fuel implementation SHA: `195314c96a898e580403c228fc495db8b26e7f27`** (delivery docs committed separately). Published draft PR: [#37, base main](https://github.com/doandanh-zah/chill-night-danang/pull/37). Branch pushed; no merge/deployment. GitHub connector returned repository 404; existing authenticated GitHub CLI successfully created the PR.

## Implemented

- Pure host economy exports, wallets, seeded shop capacities and stable tourist valuations; atomic stock/cash/goods receipts; strict action/context validation; scoped optimistic revision checks, owner/resource watermarks and bounded replay/receipt caches with monotonic eviction floor.
- Water purchase → entered offer → immediate accept / counteroffer accept / reject / expiry. Above 60,000 game VND requires explicit risky confirmation then requests **one life from S02's shared team authority**. No independent life counter or per-player three-life pool.
- Six distinct inventory slots, bounded stacks, aggregate batch validation, slot reuse, item drops/pickup, team cash transfers, vendor-stop authority hook, immutable snapshot data.
- Bounded stock/cash recovery; consolidated persistent safe-site drops after capture or all eight players disconnect; join/rejoin hooks without duplicated starting resources. World resource caps bound pool size while retaining recoverability.
- Complete fallback catalog using canonical contract IDs, optional injected/validated Claude data with no hard imports. All monetary values are game balance, not real shopping guidance.
- Headless HUD controller and optional isolated DOM adapter for buy/deal/inventory: numeric input, announced errors, counteroffers, reject, explicit shared-life confirmation/cancel, keyboard focus preservation, touch targets and disposal.
- No Game/main/net/life counter/other owner's module edits. Original shared WIP untouched. No merge or production deployment.

## Actual verification

1. `node --test tools/miquang-economy-test.mjs`: **20/20 pass**. Meaningful sequences include concurrent cash/last-stock/drop pickup, water double-spend, detached immutable rejection, cash conservation, missing-goods counteroffer rejection, single central-life request, strict invalid/NaN/negative/noninteger/oversize/version/round/proximity/dead-actor checks, prototype-coercion attack payloads, stale replay after cache eviction, recovery caps and all-player disconnect/rejoin. Deterministic hostile sequence: 1,200 operations across eight actors.
2. `node tools/miquang-economy-balance.mjs`: **128/128 runs pass**, 32 seeds × 1/8 players × standard/sparse cash/tourist anchors. Each run earns funds via actual pickup/buy/sale/reply/transfer reducers, recovers a captured actor's holdings, and buys all 19 fixed purchases for 199,000 game VND. Explicit fake ritual sink consumes each delivered item to model six-slot staged delivery; no ghost/navigation/cooking/network timing is simulated.

| Players | Cash sites / tourists | Sales | Fixture clock to full shopping | Max completed snapshot |
|---|---|---|---|---|
| 1 | 3 / 4 | 27–30 | 97–111.25s | 4,837 bytes |
| 1 | 1 / 1 | 29–32 | 361.25–400.50s | 4,407 bytes |
| 8 | 3 / 4 | 27–30 | 102.75–117.00s | 4,845 bytes |
| 8 | 1 / 1 | 29–32 | 369.50–408.75s | 4,415 bytes |

These are economy-only lower bounds with zero path travel, not 20-minute playable-round evidence. Sparse anchors verify even one reachable cash pile and one tourist keep positive progression; budget remains fixed across party sizes. Actual cost/timing must be revisited with S08 recipe quantities, real routes, vendor interception, chase and final injected C1 catalog.

Coordinator separately reported at implementation SHA `bd46055` that its S08 cross-module smoke passed solo, eight players and meal recovery, but simulated roughly **30–31 minutes without travel/AI**. That check was not run by S07; its time result is a concrete integration tuning concern. The shorter wallet-only fixtures above must not be presented as evidence of a 20-minute combined loop.

3. Standalone UI test command:

```sh
MIQUANG_PLAYWRIGHT_MODULE=/Users/doandothanhdanh/Desktop/ZAH_CODE/main_project/backrooms-game/node_modules/playwright/index.mjs node tools/miquang-economy-ui-smoke.mjs
```

**PASS** headless Chromium with `--disable-gpu`, 1280×800 and 360×740: keyboard invalid input, counteroffer accept/reject, focus survives same-revision update, risk cancel/confirm, exactly one life request, buying, 44px minimum button height, no horizontal overflow, no page exceptions, dispose removes DOM. This is a standalone module DOM fixture, not a whole-game benchmark, physical phone test or GPU slot claim. Portable usage in an installed checkout: `node tools/miquang-economy-ui-smoke.mjs`; environment override only locates the existing shared Playwright installation without changing package manifests.

4. `git diff --check`: pass. Node ESM imports exercise all economy modules and browser module imports exercise the DOM adapter. No new dependencies or package changes. Full game bundle/integrated quest test is reserved for the combined S02 integration; no claim it has been run here.

## Integration requirements and limits

See [S07-INTEGRATION.md](./S07-INTEGRATION.md) for payload tables and exact hooks. Coordinator acceptance required for the `expectedRevision` economy envelope extension and host-only `dropSiteId`/`stoppedVendorIds` fields; S07 deliberately did not mutate shared contract/schema. Adapt real S01 shop kinds/anchors and S05 vendor ID, use host-observed proximity and stopped state, route life events to centralized deduplicating shared-three-life authority, call capture/disconnect/join hooks, and commit S08 consumption/grants with ritual state atomically. Do not stamp a fresh revision onto an old/replayed client intent.

Final visual assets, ghost pursuit, cook/altar simulation, mic/network replication, central event ordering, real-map reachability, physical-device FPS and a full solo/co-op win/loss/replay remain unverified here. Existing production was not touched.

## C1 candidate follow-up

Separate C1 injection evaluation completed after the original delivery: [S07-C1-BALANCE.md](./S07-C1-BALANCE.md), [raw numeric evidence](./S07-C1-BALANCE.json). Actual reducers pass 512 candidate cases plus 128 unchanged-default baselines and 20 regression tests; C1 fixed team cost is 115,000 with wood / 116,000 with charcoal, water cost 4,000, unchanged 9,000–15,000 tourist valuations. Core/default catalog/production activation were not changed. Driver commit `2164f134551d192f25234fb3ea253f0a494237d9` adds generic catalog/list/offer injection and a bounded shopping-restock retry exposed by the candidate. Standalone S08 candidate cross-smoke also passes solo and eight-player meal recovery; it takes 17m40s / 19m10.75s on its cash-wait-heavy path without travel/AI. Read the addendum for the stock-shortage case, 24-sale heuristic limitation and why no full 20-minute gameplay claim follows.

## C3 concurrency/fuel follow-up

The reported independent-shop conflict reproduced on `1cca978`: two funded actors buying unrelated shop stocks from the same revision rejected the second intent. Fixed at `195314c96a898e580403c228fc495db8b26e7f27` by retaining existing expectedRevision but checking owner/resource watermarks and a bounded-cache replay floor instead of requiring exact global head. No payload changes, no blind rebasing, no removal of Game's full-round gate. Eight independent buyers from one snapshot now all commit; shared stock/owner/quote changes still conflict, and ritual/transfer/recovery/rejoin paths stamp their affected owners. UI risky confirmation preserves its original observed revision through unrelated team updates.

**31/31 tests pass**, 128-default + 512-C1 numeric regression summaries unchanged, actual S08 solo/eight-player meal-recovery cross-smoke and GPU-disabled DOM smoke pass. Optional host-only `seedWorldFuelDrops` creates finite approved firewood/charcoal drops collected via existing `take_item`, with recovery and purchased-fuel fallback. This hook is **not activated**: S01 must supply reachable approved anchors and S03 must validate optional fuelSites/drop membership before S02 calls it. Current default snapshot passes S03; seeded world-fuel snapshot is correctly flagged as unsupported pending that explicit request. Exact invariants, counterexamples and integration requirements: [S07-CONCURRENCY-FUEL.md](./S07-CONCURRENCY-FUEL.md). Prices, team lives, catalog defaults and other owners' files remain unchanged.
