# S07 C3 follow-up: independent purchases and finite world fuel

Tested implementation: `195314c96a898e580403c228fc495db8b26e7f27`. Existing S07 [PR #37](https://github.com/doandanh-zah/chill-night-danang/pull/37). Original C3 issue reproduced against S07 `1cca9782fb92c31aab0497471e86bc2a1fcbd3ff`: two funded actors issue purchases for different shops from revision 4; first accepts, second rejects `stale_revision`. That is an actual team-task concurrency bug.

## Concurrency fix, existing wire payload

`expectedRevision` still means the client's actual observed economy snapshot revision. No new payload field/action ID/version and no host rewrite/rebase. Host-private resource stamps allow unrelated mutations to commute; rejected actions keep the original state reference and emit nothing.

Every action checks its actor's wallet/inventory watermark plus the resource it reads: exact `(shopId,itemId)` stock, tourist/offer, cash pile or item drop; cash transfer also checks recipient. The actor is stamped on every accepted intention (including free offer/reject), and all changed owners are stamped by inventory transactions, transfers, capture/disconnect/rejoin. Stock restock advances the relevant quote window even when the final quantity is unchanged. Tourist expiry/completion changes tourist scope. Drops are stamped on addition, removal or quantity change, preventing an old pickup from consuming a changed/replaced pool.

Counterexamples/invariants now tested:

- Eight funded actors can buy from eight independent stocks using one identical observed revision; all eight commit without changing their envelopes. Different SKUs at the same shop may also commute.
- A second buyer of the SAME stock from that revision remains stale even if stock still exists; refresh/new intent required. Same actor cannot use that old revision to spend again on another SKU because its wallet/inventory watermark advanced.
- A live counteroffer can be accepted while another actor shops elsewhere. Another change to the quoted tourist, actor inventory or incoming cash invalidates the pending intent. Internal S08 transactions and recovery are included, not bypasses.
- Risk confirmation survives an unrelated player's change, but retains the original quoted revision; relevant actor/tourist/round changes cancel it. The DOM adapter also avoids rebuilding focused controls on unrelated updates.
- The 256-entry accepted-action cache still rejects duplicate actor/action IDs. Each cached entry has its applied revision. Eviction advances monotonic `replayFloor` to the evicted applied revision, which is strictly newer than the original observed revision, so unchanged old actions remain rejected after eviction. Future revisions and anything below that floor fail closed. Resource tombstones at/below the floor are pruned to bound history. The 128-receipt limit remains.
- Legacy in-memory states missing resource history retain exact-head checks initially, then establish a fence at their legacy head before scoped acceptance. They never infer absent old stamps as permission to accept ancient actions.
- Game's full-round ActionGate/sequence/ID ledger is still required and untouched; this module's bounded cache/floor supplements it. Do not discard that authority on snapshot rendering or weaken it to accommodate retries. Client retries must be deliberate new actions after a refreshed quote; never modify old client expectedRevision at the host.

This is the per-owner watermark proposal plus resource quote checks, not blind acceptance of every old action. It intentionally still rejects legitimate competing intents for a genuinely shared resource.

## Finite gatherable fuel hook, pending integration

New host-only export: `seedWorldFuelDrops(state,fuelSites,context)`. S01 supplies approved reachable positions; context requires `{roundId,now,approvedFuelSiteIds}`. A site has `{id,itemId:'firewood'|'charcoal',qty:1..20,x,z,approach?:{x,z}}`. Maximum 16 distinct sites per round; duplicate/unapproved/invalid/oversize batches reject with no partial grant. Finite coordinate bounds align with S03. No guessed map positions, no client spawn/refill action, no local optimistic grant.

After one-time seed, existing authoritative `take_item` with that drop ID/quantity and host-observed `nearDropIds` transfers fuel without a cash debit. A claimed site remains recorded after its pool is empty, so repeated helper calls cannot replenish it. `advanceEconomy` does not respawn world fuel. Captured/disconnected carriers still drop fuel at the safe recoverable cash-site apron. Ordinary fuel purchase remains available as a no-softlock fallback. All world grants count against the existing 100,000-item cap.

**Not enabled automatically.** Default snapshot shape is unchanged. Only when helper is called does snapshot include nonempty `fuelSites` and drops referencing their stable IDs. Actual S03 validator probe: default snapshot passes, fuel snapshot fails because `drop.siteId` currently must exist in cashSites. Required integration is explicit in [S07-INTEGRATION.md](./S07-INTEGRATION.md): S01 approved location export, S03 optional fuel-site validation/drop membership, then S02 startup call/proximity/visual lookup. No S01, Game, net or S03 file was modified by S07. The hook is implemented and CPU-tested; world integration/visual reachability remain pending.

## Verification

- `node --test tools/miquang-economy-test.mjs`: **31/31 pass**. Adds independent two/eight-actor purchase sequences, quote concurrency/conflicts, internal transaction/recovery watermarks, restock ABA, legacy state fence, 300 ephemeral drop cycles with cache eviction/bounded metadata, fuel gather/recovery/fallback/authority/one-time seed checks and scoped risky confirmation. Existing 1,200-operation hostile sequence and cheat/replay tests remain passing.
- Actual balance driver rerun on changed core: **128 defaults + 512 C1 candidates pass**, numeric summary tables identical to prior evidence (costs, sale counts, timing, snapshots, restock waits). C1 remains unactivated by this stream.
- Existing actual S08 cross-smoke rerun against changed S07 core: solo one-win request and eight-player one-win + served-meal recovery pass; unchanged default fixture clocks 1,829,250ms / 1,874,750ms. These remain synthetic cash-wait-heavy paths without travel/AI.
- Existing DOM smoke at 1280/360px rerun with headless Chromium `--disable-gpu`: input/errors, counter accept/reject, risk cancel/confirm/one life request, buy, focus, touch targets, overflow and teardown pass. CPU/DOM only; no GPU frame-time/game WebGL/model captures.
- S03 existing wire snapshot validator accepts unchanged default projection; the optional fuel projection is deliberately flagged as pending schema integration rather than silently accepted. No new wire action kind or payload field.

All prices/lives/recipe defaults are unchanged by this fix. Full integrated multiplayer, approved world-fuel placement and ghost-survival balance still require coordinator verification.
