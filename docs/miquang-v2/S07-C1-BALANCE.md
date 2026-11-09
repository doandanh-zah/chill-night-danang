# S07 C1 catalog candidate evaluation — 2026-11-09

**512/512 candidate sequences pass; catalog remains inactive and default prices/valuations are unchanged.** This evaluates C1 as injected game-balance data through the actual S07 reducers, not merely C1's validator. No real-market price claim and no GPU work.

Evaluated C1 source: PR #36 head `408fee2b80c890c8ba040a689676fca5aaad9461`. Catalog directory Git tree `592df014491afbc658b4864dae56f2e9e8e7ed52` is identical in the inspected integration checkout (`08f4a05e1bd6ec9c9887cfd02185ce964ea21497`, cherry-picked C1 commit `5abd4687311f123121fa94f3feab053f940acd7b`). Input fingerprint over catalog/shopping/balance exports: `50d119d759cf571870cb4940ff980876ddbf77fce958018a8803fa111b24fa6c`.

Core reducer source remains `bd46055ecf7c92012436a2d3e18cb768c680b9a7`; generic injectable balance-driver/candidate/evidence commit is `2164f134551d192f25234fb3ea253f0a494237d9`. Neither core nor default catalog nor UI was changed. Detailed numeric output: [S07-C1-BALANCE.json](./S07-C1-BALANCE.json). Published under existing S07 draft [PR #37](https://github.com/doandanh-zah/chill-night-danang/pull/37).

## Compatibility and price comparison

- `CLAUDE_CATALOG` is accepted directly by actual `createEconomy`/`normalizeCatalog`; all 21 canonical IDs match. No key/shape adapter needed. `buildEconomyCatalog()` matches the frozen VI export; English changes only labels, never prices/stock/shop kind.
- `TEAM_SHOPPING_LIST` resolves to exactly the same 19 one-unit team purchases. Resolve its one `anyOf:['firewood','charcoal']` row to ONE fuel. No both-fuel requirement. `CLAUDE_RECIPE` exactly equals current S08 `DEFAULT_RECIPE` including stage arrays and 45s/8s/6s durations.
- Required cost: **115,000 game VND with firewood; 116,000 with charcoal**, versus unchanged S07 default 199,000 for either fuel. These are costs to purchase the full fixed team bundle, including one cooking bottle, tools, bun and altar; no per-player scaling.
- Water cost is 4,000 versus default 5,000. Actual tourist valuation remains seeded **9,000–15,000**, so minimum per-sale profit is 5,000 (default 4,000). The same tourist/window holds a constant value. Risk threshold 60,000, UI ceiling 1,000,000, confirmation and centralized shared-three-life request are unchanged. C1 balance assumptions 9,000 floor / 12,000 midpoint match these rules; no valuation injection is needed.

## Actual wallet/stock/recovery simulations

Ran 32 seeds × 1/8 actors × standard/sparse anchors × firewood/charcoal × 15,000 entered offer or conservative 9,000 offer = **512 candidate runs**. Every run starts with actual cash pickup, buys trading water at the injected price, negotiates/sells through actual reducers, recovers a captured actor's holdings, transfers money and buys all 19 rows. A 15,000 offer may accept or return the seeded counteroffer, which is then accepted. A 9,000 offer accepts at the actual valuation floor. Purchases then use an explicitly fake ritual delivery sink so six-slot inventories can stage goods; no paths/ghost/cooking are simulated here. All runs finish with a deliberate 15,000 cash reserve; this is stricter than recipe-only affordability.

| Actors | Cash sites / tourists | Fuel | Entered offer | Sales | Host fixture seconds, min–max |
|---|---|---|---|---|---|
| 1 | 3 / 4 | wood / charcoal | 15,000 | 14–16 | 50.50–63.75 |
| 8 | 3 / 4 | wood | 15,000 | 14–16 | 56.50–70.00 |
| 8 | 3 / 4 | charcoal | 15,000 | 14–16 | 56.75–70.00 |
| 1 | 1 / 1 | wood / charcoal | 15,000 | 15–17 | 183.75–209.50 |
| 8 | 1 / 1 | wood / charcoal | 15,000 | 15–17 | 192.00–218.00 |
| 1 | 3 / 4 | wood | 9,000 | 23 | 77.50–95.00 |
| 1 | 3 / 4 | charcoal | 9,000 | 24 | 95.00–95.50 |
| 8 | 3 / 4 | wood | 9,000 | 23 | 83.00–101.75 |
| 8 | 3 / 4 | charcoal | 9,000 | 24 | 98.75–102.25 |
| 1 | 1 / 1 | wood | 9,000 | 25 | 305.75 |
| 1 | 1 / 1 | charcoal | 9,000 | 26 | 318.25 |
| 8 | 1 / 1 | wood | 9,000 | 25 | 314.50 |
| 8 | 1 / 1 | charcoal | 9,000 | 26 | 327.00 |

No permanent resource softlocks. Capture recovery passes all 512 runs; max completed candidate snapshot 4,857 UTF-8 bytes. **Baseline 128/128 also reran**, preserving the previous default 199,000 budget and previous timing/sales results. S07's 20 reducer/cheat/replay/concurrency tests reran and passed. No game WebGL, model capture, mic, network or phone test was run.

## Mismatches and cautions found

1. **Driver assumption exposed, not a reducer failure:** the first candidate attempt hit normal `out_of_stock` while purchasing the cooking bottle after farming trading bottles. The old shopping phase assumed all shelves had stock and stopped immediately. Driver now waits until host `nextRestockAt` (bounded <=45s) and retries once with a fresh intent, keeping the wait in its clock. Exactly 32/512 candidate runs needed this; all were charcoal + 9,000 sale-policy + standard anchors, with max wait **16,750ms**. Default runs remained unchanged. UI/central interaction must likewise show stock shortage and permit retry after authoritative restock; do not grant substitute/free water.
2. **C1's 24-sale heuristic is not every scenario's observed count.** Its arithmetic is 115,000 / 5,000 = 23 floor-profit sales (charcoal rounds up to 24). Sparse fixtures start with only 5,000 instead of 15,000 yet deliberately retain 15,000 after shopping, adding two floor-profit sales: 25/26. This does not mean recipe-only costs need 25/26; topology and retained cash differ. C1's validator alone cannot prove runtime affordability/timing.
3. **S08's ~30-minute baseline smoke is cash-wait-heavy, not an efficient trade-loop measurement.** Inspection shows it makes one negotiated sale then funds later buys only by waiting 45s per 5,000 cash pickup. Rerun unchanged-default results: solo **1,829,250ms (30m29.25s)**; eight actors **1,874,750ms (31m14.75s)**. Rerun with candidate injection passes the actual S08 stage/transaction/one-win sequence for solo and eight actors, including actual served-meal disconnect/recovery in the eight-actor case: **1,060,000ms solo (17m40s), 1,150,750ms eight actors (19m10.75s)**. Its recipe uses charcoal. This remains synthetic with no travel or active ghost; there is very little room under 20 minutes if a player follows this passive cash-only path. Neither these values nor the short trade-driver values prove the full first-round target.

The candidate is schema-compatible and passes the tested CPU affordability/recovery cases. Keep gameplay defaults in place until S02 chooses a coordinated injection and verifies the real loop; this patch does not activate C1 or change any tourist valuation. No safety bypass, ghost freeze or real-game timing claim is hidden in these fixtures.

## Reproduction

```sh
node tools/miquang-economy-catalog-candidate.mjs /private/tmp/chillnight-miquang-v2-20261109/integration/src/miquang/claude/catalog/index.js docs/miquang-v2/S07-C1-BALANCE.json
node --test tools/miquang-economy-test.mjs
```

Candidate driver accepts a catalog module path explicitly and dynamically imports only for evaluation. Actual economy code has no C1 import. To repeat the S08 cross-module check, write an isolated temporary ESM bridge (not a gameplay module):

```js
import * as E from '/private/tmp/chillnight-miquang-v2-20261109/s07/src/miquang/economy/index.js';
import { CLAUDE_CATALOG } from '/private/tmp/chillnight-miquang-v2-20261109/integration/src/miquang/claude/catalog/index.js';
export * from '/private/tmp/chillnight-miquang-v2-20261109/s07/src/miquang/economy/index.js';
export const createEconomy = options => E.createEconomy({ ...options, catalog: CLAUDE_CATALOG });
```

Then run the unmodified S08 script with that bridge as its existing first argument:

```sh
node /private/tmp/chillnight-miquang-v2-20261109/integration/tools/miquang-ritual-s07-smoke.mjs /private/tmp/chillnight-miquang-v2-20261109/s07-c1-candidate-bridge.mjs
```

Inspected S08 Git blob IDs at integration `08f4a05`: state `626ef881d0a8c9598033a13552ffd695c00781f8`, cross-smoke `aa7a12728ef4dd52d6471976a4fab9f587813e3f`. No S08 files were edited or copied into S07 production modules.
