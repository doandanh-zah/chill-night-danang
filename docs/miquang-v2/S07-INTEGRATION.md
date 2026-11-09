# S07 economy integration

Checkpoint: `e153ad058f0a7024e8dfb075e19fff33a0e41e71`. Current tested source commit: `195314c96a898e580403c228fc495db8b26e7f27` (original delivery `bd46055ecf7c92012436a2d3e18cb768c680b9a7`). Owned branch: `codex/miquang-v2-s07`. Draft PR: [#37, base main](https://github.com/doandanh-zah/chill-night-danang/pull/37). Module version: `cnd-mi-quang-1`, shared contract revision 1. No contract IDs or central files changed. [Concurrency/fuel follow-up](./S07-CONCURRENCY-FUEL.md) supersedes the original global compare-and-swap behavior.

## Required integration decisions for coordinator/S02/S03

1. **Existing `expectedRevision` wire retained:** forward the safe nonnegative integer from the client's observed **economy snapshot revision**, alongside existing `kind`, `roundId`, `actionId`, optional `version`. It is separate from Game's run revision. S03's current payload schema already accepts it; no new action field is introduced. Never replace a stale client revision with the current host revision. Host accepts a past observed revision only if it is within the bounded replay floor and every resource read by this intent is unchanged: actor wallet/inventory, exact shop SKU, tourist/quote, cash pile or item drop, plus transfer recipient. Different actors buying different resources from ONE snapshot now both succeed; shared-resource/owner conflicts remain `stale_revision` and require an explicit refresh/new intent. Private resource stamps plus a monotonic cache-eviction floor preserve old-replay rejection; Game's full-round ActionGate/ID ledger must remain unchanged.
2. **Anchor/kind adaptation:** pass S01's real stable IDs, mapping shop kinds to `drinks`, `ingredients`, `kitchen`, `altar`, `vendor`. Coordinator reports S01 uses `water`, `cookware`, `fuel`: map `water→drinks`, `cookware/fuel→kitchen`; same-kind shops carry the same kitchen assortment by default. Include a shop entry with the S05 moving bun vendor's stable ID and `kind:'vendor'`. No coordinates are guessed by economy. Runtime must reject/flag `fixtureAnchors:true`; omission intentionally selects labeled CPU fixture IDs, never a claimed runtime world setup. Need at least one shop of each kind, one cash site and one tourist; limits: 32 shops, 8 cash sites, 32 tourists.
3. **Host context additions:** `dropSiteId` is an approved reachable cash-site ID for manual drops; `stoppedVendorIds` is the S05-validated set of stopped vendors. These additions are host-only. S02 computes proximity from the authenticated sender's host pose. IDs in a client payload never prove proximity or vendor state.
4. Call lifecycle hooks after central capture/disconnect, and use the atomic S08 commit pattern below. S07 never owns/decrements lives. Game gates actions/ticks by active round phase, so won/lost rounds cannot keep trading.

## Imports and lifetime

```js
import {
  createEconomy, reduceEconomy, applyInventoryTransaction, economySnapshot,
  advanceEconomy, recoverPlayerEconomy, registerEconomyPlayer,
} from './miquang/economy/index.js';
import { createEconomyUI, createEconomyView } from './miquang/economy/ui.js';

run.economy = createEconomy({
  seed: runSeed, roundId: run.roundId, playerIds: authenticatedPlayerIds,
  anchors: economyAnchors, // real host-owned S01 IDs + S05 vendor ID
  // catalog: optionalAdaptedClaudeCatalog,
});
```

Always supply a new opaque `roundId` per run; never reuse a seed as a round ID. For the exact base signature without `roundId`, the first accepted host call binds the state to `context.roundId`; action round must still equal that trusted host round. Prefer explicit round ID at creation. `now` is monotonic elapsed **milliseconds since this round began**, finite nonnegative and nondecreasing. Restart reconstructs economy and UI; there is no persisted old-quest completion state.

`reduceEconomy(state, actorId, action, context)` returns `{accepted,state,events,reason?}`. Rejections return the original state reference and no events. Input objects are not mutated. Resolve `actorId` from authenticated connection identity, never an actor field in the action.

```js
const context = {
  now: hostRoundElapsedMs,
  roundId: run.roundId,
  playerPos: hostPose,             // finite x,z
  alivePlayers: activeActorIds,    // array; excludes incapacitated/disconnected actors
  nearShopIds: hostShopProximity,
  nearTouristIds: hostTouristProximity,
  nearDropIds: hostDropProximity,  // cash-site IDs AND generated drop IDs
  dropSiteId: approvedDropSiteId,
  stoppedVendorIds: validatedStoppedVendorIds,
};
const result = reduceEconomy(run.economy, senderPeerId, action, context);
if (result.accepted) {
  run.economy = result.state;
  // Commit state before dispatching these events once in host event ordering.
  for (const event of result.events) {
    if (event.type === 'life_loss_requested') loseTeamLife(event);
  }
}
```

`life_loss_requested` has `{type,eventId,reason:'tourist_overprice',actorId,at}`. ID is `economy:<roundId>:<economyRevision>`, up to 121 ASCII chars with maximum allowed IDs/revisions; central authority must accept this length and deduplicate by current round/event ID. **Exactly three lives for the entire team**, shared with capture/convoy. S07 has no life counter. Do not redispatch events while rendering snapshots. `economy_receipt` acknowledges committed cash/stock/goods; `counteroffer` carries offer ID, actor, player price, counter price and expiry; `trade_rejected`/`holdings_recovered` are informational.

## Intent payloads

All intents additionally require `{roundId,actionId,expectedRevision}`; optional `version` must equal module version. Unknown fields (including balances, lives, stock, price ceilings, position and client clock) are rejected. IDs use `[A-Za-z0-9_.:-]`, 1–96 chars, excluding prototype keys. The entire JSON action is limited to 2048 UTF-8 bytes. Prices/amounts/quantities must be positive safe integers; no NaN, fractions, negative values, strings or Infinity.

| Kind | Payload | Host authority required |
|---|---|---|
| `cash_pickup` | **either** `{cashSiteId}` **or** `{dropId}` for recovered cash | Matching ID in `nearDropIds` |
| `shop_buy` | `{shopId,itemId,qty}` | Matching shop in `nearShopIds`; vendor excluded |
| `vendor_buy` | `{shopId,itemId:'banh_bao',qty}` | Shop near AND present in `stoppedVendorIds`; S05 validates stop/intercept first |
| `offer_water` | `{touristId,price,confirmRisk?}` | Tourist near, available, actor has water |
| `trade_reply` | `{touristId,offerId,reply:'accept'\|'reject'}` | Same actor's live offer; tourist still near |
| `drop_item` | `{itemId,qty}` | Host `dropSiteId` resolves to reachable cash-site apron |
| `take_item` | `{dropId,qty}` | Drop near; grant respects remaining quantity and six slots |
| `transfer_cash` | `{recipientId,amount}` | Both active authenticated players; intentional team bank transfer, no range requirement |

Per-actor accepted-action cooldown is 250ms. Stock/cash expire/replenish from host time, never client time. Call `advanceEconomy(state,{roundId,now})` from host scheduling (e.g. 4Hz); commit accepted result. It advances time and only revises economy when resource/offer availability changes. Reducer also performs maintenance inside an accepted transaction; rejected intents never commit maintenance side effects. No callbacks, timers or global state live inside reducers.

## Transactions and recovery

`applyInventoryTransaction(state,{take:[],give:[]})` is **host internal**, not a wire action. Entries are `{ownerId,itemId,qty}`; at most 128 total legs. Validate every take (including duplicate total takes) and all final slots/stacks before any change. Slot reuse in the same batch works. Successful transaction increments economy revision. Game owns cross-module action deduplication and phase/timer/actor/proximity validation.

```js
const ritualPlan = reduceRitual(run.ritual, actorId, ritualAction, trustedContext);
if (!ritualPlan.accepted) return reject(ritualPlan.reason);
const inventoryPlan = applyInventoryTransaction(run.economy, {
  take: ritualPlan.consume, give: ritualPlan.grant,
});
if (!inventoryPlan.accepted) return reject(inventoryPlan.reason);
// ONE host commit: do not publish ritualPlan.state before inventory succeeds.
run.economy = inventoryPlan.state;
run.ritual = ritualPlan.state;
// Dedup ritual action and then publish any win/events under Game authority.
```

On a nonfinal central capture, commit `recoverPlayerEconomy(state,actorId,{roundId,now})`: empties wallet/inventory into consolidated public drops at `state.recoverySiteId` (first supplied cash-site apron); releases that actor's counteroffers. S02 separately handles grace, incapacitation and respawn. On disconnect, pass fourth argument `{disconnect:true}` to also remove player slots. Empty repeated recovery never duplicates goods/cash. Central capture/disconnect event deduplication remains S02's responsibility; do not apply an old capture again after the player has acquired fresh holdings. `registerEconomyPlayer(state,actorId,{roundId,now})` adds an empty wallet/inventory for authenticated join/rejoin (at most 8 concurrently), without granting duplicated starting money. All actors can disconnect; drops survive for the next join.

Map each drop's `siteId` to S01's host anchor coordinates for visuals and pickup proximity. Drops have `{id,siteId,itemId,qty}`; `itemId:null` denotes cash. Manual and recovery drops merge per site/item; at most 8×22 pools, plus 16 optional finite world-fuel pools if explicitly enabled after the S01/S03 integration request. Maximum world holdings of an item: 100,000, all wallets+cash drops together: 80,000,000 game units. Full resource caps prevent new grants/money creation while preserving transfers/recovery. A player can take at most 20 items per pickup and keeps up to 20 per stack, six distinct item IDs. Required purchases remain repeatable from replenished stock/cash; cash and item drops never expire.

## Catalog and balance

Default complete catalog uses all frozen item IDs; `mi_quang` is cooked-only. Full fixed team purchases (one each, firewood OR charcoal) total **199,000 game VND**; recipe quantities belong to S08. Water costs 5,000; tourist value is seeded 9,000–15,000 per tourist/window, constant during that window. Price at/below value accepts immediately, ordinary higher price returns a stable counteroffer expiring after 15 seconds. One transaction per tourist followed by 12-second cooldown. Above 60,000 emits a single central-life request only after `confirmRisk:true`; water is retained on punishment. UI bound 1–1,000,000. Cash piles grant 5,000 then respawn after 45 seconds; stock capacity is catalog stock minus a seeded 0/1 (minimum 1) and replenishes within 45 seconds. Six-slot inventory requires staged delivery/placement, so S08 must allow placing/consuming equipment and altar parts incrementally.

Claude data is injected as `{items:{[canonicalItemId]:{label,shopKind,price,stock}}}` with every ID present. `mi_quang` has `shopKind:null,price:null,stock:0`. Other rows need known shop kind, price 1..1,000,000, stock 1..20. Water kind must be `drinks`, water price <=7,000 for positive minimum margin; bánh bao must be `vendor`. Invalid data throws at trusted setup. Labels are textContent, no injected HTML. S07 imports no Claude module. A differently shaped C1 export requires a coordinator adapter and rerunning balance with its prices/recipe; default simulation is not evidence for an arbitrary injected catalog.

## Snapshots and UI

`economySnapshot(state)` returns detached, primitive-only public data: version/round/revision/time, wallets, inventories, shop capacity/stock, cash-site availability, drops, public offer state, last 8 receipts, item display catalog and price/stack limits. Host retains 128 receipts + 256 processed IDs internally. Seed/hidden valuation function/internal replay cache are omitted. 1/8-player fixture snapshots measured <=4,845 UTF-8 bytes at completed shopping; packet bounds must still be checked against real anchor counts and populated inventories/drops. Render data does not grant authority.

`createEconomyUI({actorId,sendAction,nextActionId})` is the headless HUD controller. `.update(snapshot)`, `.model()`, `.buy(shopId,itemId,qty)`, `.offer(touristId,inputText)`, `.confirmRisk()`, `.cancelRisk()`, `.hasRiskConfirmation()`, `.reply(touristId,offerId,'accept'|'reject')`, `.drop(itemId,qty)`, `.take(dropId,qty)`, `.pickup(cashSiteId)`, `.recoverCash(dropId)`, `.transfer(recipientId,amount)`, `.dispose()`. `nextActionId()` is a unique bounded ID from central UI/network; `sendAction` transports only, never updates balances/lives. Root handles async transport failures/host acknowledgements. Risk confirmation is invalidated by round/actor wallet+inventory/selected tourist changes, not unrelated team updates; confirmation preserves the revision at which the quote was shown instead of silently rebasing it. Offer/cancel alone never sends a risky action. `model()` provides wallet text, six slots, shops and actor-owned counteroffers.

Optional owned DOM view: `createEconomyView({mount,actorId,sendAction,nextActionId})` → `.update(snapshot,{shopId,touristId})`, `.result(hostResult)`, `.dispose()`. Mount only when S02 opens interaction; release pointer lock/route keyboard through S02. Near IDs supplied to view are hints only; reducers recheck host context. View uses native buttons/forms, numeric keyboard, inline announced errors, counteroffer accept/reject and explicit risky-price cancel/confirm. No global stylesheet or scenes. Updates to unrelated players/resources preserve button focus and pending risky confirmation. Teardown removes owned DOM; headless controller teardown clears pending confirmations. Host result updates status, authoritative snapshot updates goods/cash; no optimistic spending.

Production integration/real chase/cooking/visual item assets/network packet changes/phone performance remain owned by S02/S03/S08 and other streams, not verified by these CPU/DOM fixtures.

### C1 candidate status

The reviewed C1 PR #36 catalog (`408fee2b80c890c8ba040a689676fca5aaad9461`) matches the injection shape above without an adapter; its language-only helper preserves price/stock/kind, and its recipe matches S08. **Candidate only, not activated:** 512 actual-economy candidate cases + 128 default baselines pass, both fuel choices, both floor/counteroffer sale policies, 1/8 actors, normal/sparse anchors, capture recovery. Budget becomes 115,000 with wood or 116,000 with charcoal, water 4,000; tourist values stay 9,000–15,000. S02 must still decide activation and verify actual routes/chase/timing. See [candidate evidence and mismatches](./S07-C1-BALANCE.md); normal `out_of_stock` after trading needs authoritative restock/retry, never a free cooking bottle. No core C1 import was added.

### Optional world-fuel integration request (not activated)

`seedWorldFuelDrops(state,fuelSites,{roundId,now,approvedFuelSiteIds})` is host internal. Sites are `{id,itemId:'firewood'|'charcoal',qty:1..20,x,z,approach?:{x,z}}`, <=16 total per round, finite coordinates within ±1,000,000. S01 must approve reachable positions and S02 must supply the allowlist; absent authority/invalid/mixed duplicate batch rejects atomically. Each stable site seeds once, never respawns/refills, and remains recorded after pickup so helper retries cannot grant free resources. Existing `take_item` plus host `nearDropIds` collects these goods without spending cash. Capture/disconnect moves collected fuel to existing safe recovery drops; purchased-fuel fallback remains unchanged.

When this helper is used, public snapshot adds `fuelSites:{[id]:{id,itemId,x,z,approach}}` only when nonempty, and a fuel drop's `siteId` references it. **Explicit S03 request:** validate the optional dictionary (<=16, known fuel IDs, valid finite points, no cash-site ID collision), permit a drop site in `cashSites` OR `fuelSites`, and require a fuel-site drop to match that site's fuel item with quantity <=20. Current S03 section validator rejects these world-fuel drops because it only permits cash-site references; verified default snapshot=true, fuel snapshot=false. No payload changes are needed. Do not enable helper in Game until S01 locations and S03 snapshot support are integrated/reviewed. S07 did not modify S01/Game/net or silently relax its validator.
