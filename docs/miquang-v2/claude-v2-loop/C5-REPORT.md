# C5 report: economy, cooking and altar loop

- PR: https://github.com/doandanh-zah/chill-night-danang/pull/70
- Branch: `codex/miquang-v2-claude-c5`, base `codex/miquang-v2-integration`
- Checkpoint audited: `d554c53d7d8067fc8e85d1569ea400967f9f1a10`
- Evidence label: **CPU reducer simulation** (no browser, no GPU). A CPU reducer win below is not a played round.
- Engines used, not reimplemented: `GameAuthority`, S07 economy, S08 ritual, S05 street, S01 level, anchors and world queries, C1 catalog, S03 snapshot validators.
- Navigation: the repo's `createNavigator` from `tools/s02-coop-v2/tactics.mjs` on the real level, shop colliders included.

## Result

The whole chain completes under CPU reducer simulation for solo, 2, 4 and 8 players, by every fuel route, with one win event and all 3 lives kept. No concrete logic bug was found in `src/miquang/economy/**` or `src/miquang/ritual/**`. **Runtime fix commits: none.** Five findings are listed, all low or informational and none blocking. Balance items are recommendations for the owner.

## Commands and results

Run from the worktree root.

| Command | Result |
|---|---|
| `node --test --test-concurrency=1 tools/claude-v2-loop/loop.test.mjs` | 36 tests, 36 pass, 0 fail, 114.8 s |
| `node tools/claude-v2-loop/measure.mjs` | exit 0, writes `docs/miquang-v2/claude-v2-loop/evidence.json` |
| Fuzz, seeds and player counts below, 4000 steps each | 5 rounds, 0 invariant failures |

Fuzz command for one round:

```
node --input-type=module -e "import {fuzzRound} from './tools/claude-v2-loop/fuzz.mjs'; const r=fuzzRound({seed:15,players:8,steps:4000}); console.log(r.failures.length, r.counts)"
```

| Seed | Players | Failures | Accepted | Rejected | Deaths | Disconnects | Rejoins |
|---|---|---|---|---|---|---|---|
| 11 | 1 | 0 | 688 | 2797 | 78 | 0 | 0 |
| 12 | 2 | 0 | 806 | 2681 | 79 | 52 | 51 |
| 13 | 4 | 0 | 967 | 2503 | 92 | 81 | 81 |
| 14 | 8 | 0 | 1155 | 2359 | 87 | 75 | 73 |
| 15 | 8 | 0 | 1123 | 2424 | 77 | 92 | 90 |

The fuzz checks cash conservation, item conservation, slot, stack and stock bounds, at most one meal, that every remaining requirement stays obtainable, and periodic snapshot validation. The test suite runs a shorter version (1500 steps, 4 rounds).

## 1. Task chain

Seed 31415, walking at 3.0 m/s, no ghost, convoys active and dodged with the real `world.escapeFor`.

| Fuel route | CPU reducer win at | Water bought | Sold | Spent |
|---|---|---|---|---|
| Buy firewood | 1441.4 s | 10 | 105,000 | 151,000 |
| Buy charcoal | 1441.4 s | 10 | 105,000 | 152,000 |
| World firewood | 1441.4 s | 10 | 105,000 | 148,000 |
| World charcoal | 1600.0 s | 10 | 105,000 | 148,000 |

Spending includes the water bought to trade. The identical 1441.4 s is caused by the vendor: the run ends on the next vendor stop, so small earlier differences disappear.

Solo timeline for buy-firewood and world-charcoal respectively, in seconds: funded 310.6 (both), altar done 565.9, stove lit 713.8 / 899.3, stock cooking 991.3 / 1178.1, meal served 1280.2 / 1463.4, vendor stopped 1418.6 / 1577.2 after waiting 117 / 92.4 s at the stop.

Seeds 7, 48271, 2552276197, 2965222949, 2710392082, 1, 2 and 3 all reached a CPU reducer win at 1441.4 s (funded 308.7 to 314.1 s, walked about 3441 to 3460 m, 0 restock waits). Sprinting in the sustained sprint and recover cycle (3.948 m/s mean) gives a solo CPU reducer win at 1120.1 s.

Solo carries everything in six slots, but the order is forced (see F4).

## 2. Money and stock

- Required spend is fixed at 112,000 plus fuel: 115,000 with firewood, 116,000 with charcoal, 112,000 with gathered fuel. It does not depend on party size.
- A team cannot be stuck short of cash. Cash piles respawn after 45 s, cannot be exhausted (5,000 per site, up to 15,000 per 45 s per bank), and selling never loses money at any seeded valuation (9,000 to 15,000 against a 4,000 bottle).
- 512 seeds keep every required item purchasable from every matching shop. Selling out and the 45 s restock restore capacity once, with no over-sale.
- Solo needed no restock wait on any tested seed.

## 3. Inventory capacity

- A seventh distinct item is rejected atomically, leaving cash and stock unchanged. The 20-stack bound holds across purchases and restocks.
- A full bag can still serve the meal because the bowl swaps for the meal in one slot. An extra bowl with a full bag fails atomically and succeeds after a drop.
- No capacity dead end exists. Everything can be delivered in more than one trip, and any item can be set down at a cash site. Constraints are in F3 and F4.

## 4. Division of labour

Seed 31415, walking speed, all 3 lives kept, one win event each. Team scripts are one workable split, not an optimum.

| Players | CPU reducer win at | Walked per player (m) | Rejections worth noting |
|---|---|---|---|
| 2 | 1282.8 s | 2843, 2116 | 168 cooldown |
| 4 | 773.2 s | 1881, 677, 1401, 634 | 147 cooldown |
| 8 | 450.2 s | 879, 922, 676, 679, 678, 541, 84, 73 | 116 cooldown, 8 `cash_unavailable` |

- Eight players at eight different shops or SKUs from one revision all commit.
- Same-SKU contention from one observed revision: 1 accepted, 7 `stale_revision`, and refreshed retries then succeed until stock ends.
- Work that cannot be split: one stove and one pot, the 45 s and 8 s cooking timers, the vendor gap, one final holder for 6 s. Duplicate kitchen contributions are refused and the extra item stays held.

## 5. Recovery

All at reducer level, through the real `GameAuthority`.

- Injected life loss and disconnect across every chain state leave nothing unobtainable.
- A captured carrier's goods and cash go to one pile, conserved, retrievable by anyone.
- A captured or disconnected meal carrier: the meal stays singular and a teammate can offer it. A rejoiner starts with an empty bag.
- A captured final holder cancels the hold with no win.
- A solo player captured right after serving recovers the meal by walking and still reaches one CPU reducer win.
- Three lost lives end the round once, with no later win.
- Reconnect was only tested through `registerEconomyPlayer`. `Game.reconnect` is pending.

## 6. Map and navigation

Real navigation, seed 31415, walking 3.0 m/s, sprint cycle 3.948 m/s. Anchors are identical across tested seeds. The matrix covers 465 pairs with 0 unreachable. Every shop is usable from its approach; cash, world fuel, both kitchens and the altar are reachable. Both banks carry every shop kind, and those kinds stock the whole recipe.

| Route | Metres | Walk |
|---|---|---|
| Solo west scripted itinerary, altar goods first, two ingredient trips | 2682.9 | 14.9 min |
| The same with world firewood | 2699.4 | 15.0 min |
| Altar supply run from kitchen | 475.5 | 2.64 min |
| Ingredient round trip from kitchen | 708.8 | 3.94 min |
| Cookware to kitchen | 206.4 | 1.15 min |
| Kitchen-1 (east) to altar | 1146.4 | 6.37 min |
| Spawn to water-east to cash-1-0 | 1178.2 | 6.54 min |

Walking only; waits, shopping, cooking and selling are extra. The vendor runs a 790.2 m route with 3 crossings, passing the west stage about every 158.6 s after the first gap of 144.9 s; the signal window averages 6.99 s.

## Findings

All at checkpoint `d554c53d7d8067fc8e85d1569ea400967f9f1a10`. Each is CPU reducer simulation or code reading, as stated.

### C5-F1: recovery pile is always on the west bank

- Path, line: `src/miquang/economy/index.js:45`, `:267-268`; disclosed in `src/miquang/gameplay/ui.js:80`
- Expected: lost items stay obtainable.
- Actual: they do, but always at `anchors.cashSites[0]` (`cash-0-0`, west). From `cash-1-0` that is 1279.9 m, 426.6 s walking or 324.2 s in the sprint cycle. From `fuel-east` it is 1661.8 m.
- Repro: `node tools/claude-v2-loop/measure.mjs`, then read `matrix["cash-0-0 | cash-1-0"]` in `docs/miquang-v2/claude-v2-loop/evidence.json`
- Severity: low (design). A recommendation, not a defect.

### C5-F2: fuel and cookware stalls sell the same goods, unlike their signs

- Path, line: `src/miquang/gameplay/adapters.js:5`; signs at `src/miquang/city/economy-view.js:6-11`
- Expected: a stall sells what its sign shows ("NỒI • TÔ • BẾP", "CỦI • THAN").
- Actual: both anchor kinds map to `kitchen`, so `cookware-west` and `fuel-west` (and the east pair) each stock `pot, bowl_set, firewood, charcoal, stove_frame, lighter`.
- Repro: `node --input-type=module -e "import {createRound} from './tools/claude-v2-loop/harness.mjs'; const r=createRound({seed:31415,players:1,useCatalog:true}); for(const s of r.anchors.shops) console.log(s.id,s.kind,Object.keys(r.g.run.economy.shops[s.id].stock).join())"`
- Severity: low (UX). Nothing is blocked, and it adds a second source on each bank when capacity is 1.

### C5-F3: goods can only be set down at cash sites

- Path, line: `src/miquang/economy/index.js:226`; `src/miquang/gameplay/authority.js:38` (`dropSiteId`)
- Expected: no dead end when carrying.
- Actual: no dead end, but an item drop anywhere other than a cash site returns `unsafe_drop_site`. Handing over goods therefore means meeting at a cash site, while cash transfers work remotely. A used lighter or duplicate item holds a slot until the carrier reaches one.
- Repro: `node --test --test-name-pattern="goods can only be set down" tools/claude-v2-loop/loop.test.mjs`
- Severity: low (design).

### C5-F4: slot count forces the shopping order

- Path, line: `src/miquang/contract.js:7`; `src/miquang/economy/inventory.js:42-43`; `src/miquang/claude/catalog/items.js:21-54`
- Expected: required items can be carried without a dead end.
- Actual: they can. The ingredient shop sells 7 required items and a bag has 6 slots, so one player needs at least two ingredient visits. The altar needs 5 distinct items, which fit only with at most 1 other distinct item in the bag. This is forced ordering, not a dead end. The solo scripts handle it by building the altar first.
- Repro: `node --test --test-name-pattern="seventh distinct item" tools/claude-v2-loop/loop.test.mjs`
- Severity: info.

### C5-F5: the recovery site can hold more drop types than the view draws

- Path, line: `src/miquang/city/economy-view.js:4`, `:115`; merge at `src/miquang/economy/index.js:108-115`
- Expected: every recovered drop is visible as a pile.
- Actual, by code reading only: drops merge per item per site, so one recovery site can hold more than 8 distinct drops, and the view selects at most `dropsPerSite: 8` per site. The interaction list in `src/quest.js:7` still lists every drop, so reducer-level retrieval is not affected.
- Repro: code reading; visual effect is `pending` integrated Game.
- Severity: low.

## Balance recommendations (not changes)

1. Cash piles and tourists do not scale with party size, while the required money is fixed. Eight players see more `cash_unavailable` but need the same total. The owner can decide whether that is the intended pressure.
2. A solo round takes about 24 minutes on these scripts at walking speed with no ghost. Real solo length with the ghost is `pending`.
3. The vendor gap of about 159 s is the largest single idle wait (92 to 117 s solo in these runs). Consider whether solo should be told earlier where to wait.
4. A convoy hit on a non-dodging bot cost one shared life and moved the whole wallet to the recovery pile. In a late-game collision on the east bank, F1 makes that especially costly.
5. Pot, stove, bowl, lighter, plate and table capacity can be 1 per stall on some seeds (`src/miquang/economy/index.js:34`). A second kitchen-kind stall exists per bank, so no stall-out occurred.
6. Using `kitchen-1` (east) makes the meal carry 1146.4 m to the altar, against 22 m from `kitchen-0`.

## Could not be checked (`pending`)

- Integrated `Game`, browser, GPU, real input and rendering, including piles, shop panels and prompts.
- Networking and guests, snapshot and action delivery under latency, host migration and `Game.reconnect`.
- Ghost interplay in real play. The main ghost was not simulated in these timings; capture was injected.
- Voice.
- Actual human completion time. All timings are scripted bots.

No runtime source was changed. Harness and tests are in `tools/claude-v2-loop/`.
