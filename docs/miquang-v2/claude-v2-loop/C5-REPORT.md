# C5 report: economy, cooking and altar loop

- PR: https://github.com/doandanh-zah/chill-night-danang/pull/70
- Branch: `codex/miquang-v2-claude-c5`, base `codex/miquang-v2-integration`
- Checkpoint audited: `d554c53d7d8067fc8e85d1569ea400967f9f1a10`. Findings below cite that checkpoint unless they say otherwise.
- Follow-up on top of integration checkpoint `a615635`: audit fixes `afbe249`, recovery runtime fix `c870a9b`, drop view fix `8bb80bc`.
- Evidence label: **CPU reducer simulation** (no browser, no GPU, no WebGL, no RTC). A CPU reducer win below is not a played round.
- Engines used, not reimplemented: `GameAuthority`, S07 economy, S08 ritual, S05 street, S01 level, anchors and world queries, C1 catalog, S03 snapshot validators.
- Navigation: the repo's `createNavigator` from `tools/s02-coop-v2/tactics.mjs` on the real level, shop colliders included.

## Result

The whole chain completes under CPU reducer simulation for solo, 2, 4 and 8 players, by every fuel route, with one win event and all 3 lives kept. The original audit found no concrete logic bug in `src/miquang/economy/**` or `src/miquang/ritual/**`. Two runtime changes followed: recovery now lands at a nearby cash site (C5-F1), and the drop view keeps the cooked meal drawn at a crowded site (C5-F5). Findings are low or informational and none blocking. Balance items are recommendations for the owner.

## Follow-up changes

| Change | Commit | Paths |
|---|---|---|
| Rejoin test commits state through the actual `Game.reconnect`; fuzz separates attempted, applied and refused losses | `afbe249` | `tools/claude-v2-loop/loop.test.mjs`, `fuzz.mjs` |
| Recovery picks the nearest existing cash-site apron | `c870a9b` | `src/miquang/economy/index.js`, `tools/claude-v2-loop/scripts.mjs`, `loop.test.mjs`, `fuzz.mjs` |
| Meal ranked first inside the per-site drop cap | `8bb80bc` | `src/miquang/city/economy-view.js`, `loop.test.mjs` |
| Evidence and this report | the commit after `8bb80bc` | `tools/claude-v2-loop/measure.mjs`, `evidence.json`, this file |

`src/miquang/gameplay/authority.js` was not changed. `recoverPlayer` already passes `this.context(actorId, {reason})`, which carries `playerPos` and `anchors`.

### Which position recovery sees

The selector reads `context.playerPos` and `context.anchors.cashSites`, both built by `GameAuthority.context`. No action payload reaches it.

| Path | Caller | Position available | Effect |
|---|---|---|---|
| Capture or other life loss | `loseTeamLife` | The pose **after** the move to the nearest safe respawn, because lines 117-118 move it before `recoverPlayer` runs at line 119 | The pile lands by where the victim reappears, not where they were caught. With no safe respawn anchors the pose is unchanged and the capture position is used |
| Final life | `loseTeamLife` | None | The round ends; no recovery runs, as before |
| Disconnect | `playerUnavailable` | The last pose the host accepted: for a guest, the `mq_pose` that passed `src/game.js:98-105` (schema, sequence, move budget, `canMove`); for the host, its own local pose. It can be as old as the last accepted packet | Pile lands near the last confirmed position |
| Rejoin | `Game.reconnect` | None read | `registerEconomyPlayer` gives an empty wallet and bag. The pile stays where the disconnect put it |

A capture at `cash-0-1` therefore drops at `cash-0-2` (nearest to `respawn-0`), while a disconnect at the same pose drops at `cash-0-1`. Both are asserted.

### Selection rules

- Candidates are the cash sites in `context.anchors` whose ID exists in `state.cashSites`. Client coordinates and site IDs are never read, and a drop cannot appear anywhere but an existing cash site.
- Squared distance from the pose to `site.approach ?? site`, the same point `GameAuthority.context` uses for reach.
- Exact ties go to the lower site ID, whatever the anchor order.
- Anchors with no coordinates, or a pose that is not finite and bounded, use `state.recoverySiteId`, which is still the first cash site.

**This is straight-line distance and is not pathfinding.** It knows nothing about the river, buildings or routes. It works on this map because the two cash clusters sit on opposite banks.

### Measured against real navigation

Real city, seed 31415, 40 m grid of open points. Routes come from `createNavigator` and are measurement only; the runtime does not use them. Data is `recovery` in `evidence.json`.

| Measure | Result |
|---|---|
| Sampled points | 473, of which 2 had no route |
| Selected site is on the shorter-walk bank | 466 |
| Selected site is the longer walk | 5, all on the Dragon Bridge deck at z 580, x 820 to 980, costing 41.9 to 361.7 m extra |
| Mean walk to the pile, fixed `cash-0-0` before | 841.5 m (max 1730.5) |
| Mean walk to the pile, selected site now | 548.1 m (max 1298.2) |

The bridge deck case only applies to a disconnect there, since a capture has already moved to a respawn. It is pinned by a test named as a known limit. A 40 m grid can miss other narrow cases.

| Safe respawn | Capture pile | Walk (m) | Fixed `cash-0-0` (m) |
|---|---|---|---|
| `respawn-0` | `cash-0-2` | 94.8 | 96.8 |
| `respawn-1` | `cash-0-1` | 282.7 | 280.8 |
| `respawn-2` | `cash-0-2` | 400.8 | 402.8 |
| `respawn-3` | `cash-1-0` | 8.2 | 1309.4 |
| `respawn-4` | `cash-1-2` | 686.3 | 1100.0 |

Walks from the three west respawns barely change, by about 2 m either way, because the three west sites are within 4 m of each other.

## Commands and results

Run from the worktree root.

| Command | Result |
|---|---|
| `node --test --test-concurrency=1 tools/claude-v2-loop/loop.test.mjs` | 49 tests, 49 pass, 0 fail, 116.5 s |
| `node tools/claude-v2-loop/measure.mjs` | exit 0, writes `docs/miquang-v2/claude-v2-loop/evidence.json`, including `fuzz` and `recovery` |
| Fuzz, seeds and player counts below, 4000 steps each | 5 rounds, 0 invariant failures |
| `node --test --test-force-exit tools/miquang-gameplay.test.mjs` | 14 pass, 0 fail |
| `node --test --test-force-exit tools/miquang-economy-test.mjs` | 31 pass, 0 fail |
| `node --test --test-force-exit tools/miquang-world-fuel.test.mjs` | 11 pass, 0 fail |
| `node --test --test-force-exit tools/miquang-ritual-logic.test.mjs` | 10 pass, 0 fail |
| `node --test --test-force-exit tools/miquang-catalog-injection.test.mjs` | 2 pass, 0 fail |
| `node --test --test-force-exit tools/s02-capture-game.test.mjs` | 8 pass, 0 fail |
| `node tools/miquang-claude-qa-run.mjs` | 68 pass, 8 fail, 5 note, 11 blocked. Identical to the same run on `0617eb0` before these changes |

The 8 QA failures (A05, A06, A08, A11, A12, A13, A17, A19) are not caused by this work. Seven report `incompatible_version` and A19 reports rejected snapshots, on both commits. They were not investigated further because that suite is outside C5 scope, so A13, the suite's own life-loss recovery case, gives no evidence either way.

Fuzz command for one round:

```
node --input-type=module -e "import {fuzzRound} from './tools/claude-v2-loop/fuzz.mjs'; const r=fuzzRound({seed:15,players:8,steps:4000}); console.log(r.failures.length, r.counts, r.penaltiesAccepted)"
```

| Seed | Players | Failures | Accepted | Rejected | Loss requests | Applied | Refused (damage grace) | All accepted losses | Disconnects | Rejoins |
|---|---|---|---|---|---|---|---|---|---|---|
| 11 | 1 | 0 | 693 | 2803 | 77 | 62 | 15 | 63 | 0 | 0 |
| 12 | 2 | 0 | 816 | 2697 | 80 | 66 | 14 | 66 | 51 | 50 |
| 13 | 4 | 0 | 985 | 2519 | 91 | 86 | 5 | 86 | 80 | 80 |
| 14 | 8 | 0 | 1162 | 2370 | 87 | 84 | 3 | 85 | 75 | 73 |
| 15 | 8 | 0 | 1179 | 2408 | 77 | 75 | 2 | 75 | 91 | 89 |
| Total | | 0 | 4835 | 12797 | 412 | 373 | 39 | 375 | 297 | 292 |

Loss requests are the fuzz's injected captures. Applied comes from the accepted `loseTeamLife` result. All accepted losses comes from the authority's penalty ledger and also includes losses raised by the street or economy modules, which is why it can be higher. The earlier "Deaths" column counted every request, including refused ones, and was wrong.

The fuzz checks cash conservation, item conservation, slot, stack and stock bounds, at most one meal, that every remaining requirement stays obtainable, periodic snapshot validation, and that each recovery lands at exactly one cash site, the closest to the pose by straight line. Recoveries landed on both banks in every round. The test suite runs a shorter version (1500 steps, 4 rounds).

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
- A captured or disconnected meal carrier: the meal stays singular and a teammate can offer it.
- Rejoin runs the actual `Game.reconnect` handler on the real authority state, with only `publish` stubbed. The player is connected and a live party member with an empty wallet and bag, nothing is created or moved, and a repeat changes nothing.
- On the real city, recovery is checked on both banks for disconnect (12 positions) and capture (all 5 respawns), with cash and every item conserved, snapshot validation, and a teammate retrieving the pile through real actions.
- A replayed capture event, a second disconnect and a repeated rejoin never duplicate holdings.
- Concurrency: a recovery on the east bank does not stale a take from a west pile observed earlier. A recovery that merges into a watched pile does, giving `stale_revision`.
- A captured final holder cancels the hold with no win.
- A solo player captured right after serving recovers the meal by walking and still reaches one CPU reducer win.
- Three lost lives end the round once, with no later win.
- `Game.reconnect` and its host-side state are exercised. Its transport (`src/net.js`, resume, `publish` delivery) is pending.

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

### C5-F1: recovery pile is always on the west bank (fixed in `c870a9b`)

- Path, line: `src/miquang/economy/index.js:45`, `:267-268`; disclosed in `src/miquang/gameplay/ui.js:80`
- Expected: lost items stay obtainable.
- Actual: they do, but always at `anchors.cashSites[0]` (`cash-0-0`, west). From `cash-1-0` that is 1279.9 m, 426.6 s walking or 324.2 s in the sprint cycle. From `fuel-east` it is 1661.8 m.
- Repro: `node tools/claude-v2-loop/measure.mjs`, then read `matrix["cash-0-0 | cash-1-0"]` in `docs/miquang-v2/claude-v2-loop/evidence.json`
- Severity: low (design).
- Status: fixed for the case reported. From the east bank a pile now lands on the east bank. The numbers above describe the old checkpoint. Remaining limit: straight-line selection, see "Measured against real navigation".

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

### C5-F5: the recovery site can hold more drop types than the view draws (meal case fixed)

- Path, line: `src/miquang/city/economy-view.js:4`, `:115`; merge at `src/miquang/economy/index.js:108-115`
- Expected: every recovered drop is visible as a pile.
- Actual, by code reading only: drops merge per item per site, so one recovery site can hold more than 8 distinct drops, and the view selects at most `dropsPerSite: 8` per site. The interaction list in `src/quest.js:7` still lists every drop, so reducer-level retrieval is not affected.
- Repro, now concrete: `node --test --test-name-pattern="drop view" tools/claude-v2-loop/loop.test.mjs`. One capture and two disconnects through the real reducers put 15 drop types on `cash-0-2`. Before the fix the actual view drew 8 chosen by drop ID, and the meal, in `drop_5`, was among the 7 left out, because `drop_1x` sorts before `drop_5`.
- Severity: low. Retrieval was never affected.
- Fix: the meal ranks first inside the existing cap, because no shop can replace it. `dropsPerSite` (8), the pool (32), LOD and instance reuse are unchanged.
- Still true: the other 7 types remain undrawn at such a site, and nothing on screen says so. `diagnostics().omittedDrops` reports the count.
- Evidence: actual `createEconomyView` under Node with real Three objects and stand-in prop factories. `tools/miquang-economy-view-verify.mjs` also passes with actual GLB geometry. Neither is a rendered frame.

## Balance recommendations (not changes)

1. Cash piles and tourists do not scale with party size, while the required money is fixed. Eight players see more `cash_unavailable` but need the same total. The owner can decide whether that is the intended pressure.
2. A solo round takes about 24 minutes on these scripts at walking speed with no ghost. Real solo length with the ghost is `pending`.
3. The vendor gap of about 159 s is the largest single idle wait (92 to 117 s solo in these runs). Consider whether solo should be told earlier where to wait.
4. A convoy hit on a non-dodging bot cost one shared life and moved the whole wallet to the recovery pile.
5. Pot, stove, bowl, lighter, plate and table capacity can be 1 per stall on some seeds (`src/miquang/economy/index.js:34`). A second kitchen-kind stall exists per bank, so no stall-out occurred.
6. Using `kitchen-1` (east) makes the meal carry 1146.4 m to the altar, against 22 m from `kitchen-0`.

## Could not be checked (`pending`)

- Integrated `Game`, browser, GPU, real input and rendering, including piles, shop panels and prompts.
- Networking and guests, snapshot and action delivery under latency, host migration, and `Game.reconnect` over a real connection.
- Whether players find a pile on screen. No frame of the recovered pile has been rendered in this work.
- Ghost interplay in real play. The main ghost was not simulated in these timings; capture was injected.
- Voice.
- Actual human completion time. All timings are scripted bots.

Harness and tests are in `tools/claude-v2-loop/`. No item ID, wire schema, price, recipe, life count, reward, difficulty, stock or slot limit changed.

## Copy that is now out of date (not changed here)

Both lines still say holdings return to the first cash point. Suggested meaning: holdings go to the nearest cash point.

| Owner | Path | Text |
|---|---|---|
| C6 | `src/miquang/gameplay/ui.js:92` | "trở về điểm tiền đầu tiên trên bản đồ" and "recovers holdings to the first cash point on the map" |
| Root | `src/main.js:183` (`updateV2Copy`) | "Đồ và tiền được giữ tại điểm tiền đầu tiên." and "Holdings recover to the first cash point." |
