# S02 single granted co-op attempt588b78c

Outcome: **partial; Root requested controlled stop for shopping-policy review, then the existing180s no-progress guard ended naturally**. The standalone external runner has no command channel; no attach/injection/signal/source change or retry was used to force finally. This is not a game failure, full-round pass or difficulty verdict. Source remained pristine588b78cc08a78957963b4d8145e6898cd7dbc1b1; external reviewed runner84218b419143215ed1dab965137016a9682885e1, one Root grant, one attempt. Source/harness/fixture hashes were verified and retained. Seed2498119448, roundbdea07ca-0c16-4b96-bbce-9b01d2495295.

## What actually completed

Both Apple M2 Metal contexts booted in9.571s using normal S03 service60441/frontend60440, app requireRelay=true and relayReady=true. Approved vendorA/horrorReady/captureHasScream were true at baseline; no human listening or continuous audio/video recording is claimed. Actual candidate pair was host↔host/UDP, not relayed/WAN acceptance. The only life event was guest ghost_capture at84.4624s, leaving2 shared lives. No resumed admission/reconnect event appears in either final trace; this is stable local transport for this duration, not a live proof of resume repair. Both counters show rejected0/backpressure0/stateThrottled0; independent pageerror and consoleError arrays are empty.

| Canonical milestone | Game seconds |
| --- | ---: |
| Finite wood | 56.596 |
| Typed20000 offer + actual counteroffer acceptance | 194.696 |
| Stove placed | 324.162 |
| Pot / fuel / light | 474.495 /474.876 /475.278 |
| Water ingredient | 475.578 UI intent, accepted projection immediately afterward |
| Pork bought / added | 650.676 /792.377 UI intents, accepted item/wallet/kitchen projections afterward |
| Shrimp bought / added | 967.576 /1108.474 UI intents, accepted projections afterward |
| Altar table bought / placed | 912.910 /1010.609 UI intents, accepted projections afterward |

Driver ended at1291.572s wall since Start click, last controller status1288.702s; final projections were collected sequentially at1288.755/1289.988s. Both retain phase explore/teamLives2, kitchen stove/pot/firewood/lit with ingredients water/pork/shrimp, stage setup, not served; altar contains only altar_table, no offerings. Chef has lighter and3000; provisioner has48000 and empty inventory. No seasoning, stock cook, garnish, served meal, complete altar, bun, final hold or won proof. A1500s maximum budget was never extended.

## Confirmed controller bottleneck

Actual chef route target sequence: wood→cookware→kitchen→recovered-water→kitchen→ingredient shop→kitchen→ingredient shop→kitchen→ingredient shop. After stove placement the old recovered-item priority left held pot/fuel/lighter to detour for water, delaying pot until474s. After buying pork at650.676s with15000 remaining and only lighter+pork occupying2/6 slots, old selectIntent immediately chose add_ingredient before any next purchase. It travelled141.701s to deposit pork, then made another shop/kitchen cycle for shrimp (967.576→1108.474s,140.897s). Shrimp+seasoning were affordable together from the same store in that recorded pork state. The old altar path likewise delivered its first table before buying the other supplies despite ample funds. These are demonstrated harness policy inefficiencies, not game balance defects.

No-progress ultimately covered the whole team for180s. Final chef was still routing to seasoning, while provisioner repeatedly sought cover/backoff near an observed ghost en route to altar supplies. The log does not prove batching is the only remaining obstruction or guarantee that another attempt wins. Batching will be a separate unplayed tool change; do not rewrite this attempt as having used it.

## Corner/collision audit boundary

Only one recorded chef route-stall:909.774s,count1. Samples900–909 stay at approximately367.157/501.877, then910–915 move away following replan; shrimp purchase follows at967.576. Root's725s corner observation was on a kitchen route; it subsequently completed and deposited pork. Post-run CPU audit reconstructs the exact seed/approved shop radius.65/player radius.3 with unchanged source world queries and actual LocalPlayer: samples725.077,900.074 and910.076 have53/38/38-point swept-clear recomputed routes; standing LocalPlayer fixtures arrive in53.8/46.73/46.5s with zero extra collision correction. This shows available paths and no reproduced canMove/LocalPlayer mismatch in those probes. Cached waypoint lists, velocity, scan/dialog/threat input are not fully recorded; this is not exact control replay or a proof that all live corner handling is correct. No runtime collision, world, movement or AI change is justified by this evidence alone.

## Retention and release

Both raw actor traces (1289 samples each) remain unchanged only at /Volumes/ChillNightDev/artifacts/s02-coop-588b78c-attempt1; their Git copies were removed by a later cleanup commit without rewriting history. Original report/source hashes, complete driver log, both final screenshots, audited summary, a small selection-only pork replay fixture and immutable-copy SHA256 remain committed under s02-evidence/full-round-588b78c/. SSD originals and latest screenshots are retained. GPU-DONE.json confirms browserClosed=true,viteClosed=true,both admitted leases DELETE204; frontend60440 no longer listens and CLI exited1 for partial result. S03's service remains owned/running externally; S02 did not stop it. No owned application browser/server/test process remains. Root was notified of GPU release before any policy follow-up.

CPU audit tool: S02_AUDIT_SOURCE_ROOT=<exact played SSD freeze> S02_AUDIT_OUT=<external SSD output> node tools/s02-coop-v2/audit-full-round.mjs. It reads the committed report/manifest and raw traces from the manifest SSD path (or explicit S02_AUDIT_RAW_ROOT), verifies both raw SHA256 values, refuses a source SHA different from the actual report, and creates only labelled post-run geometry output. No Game/AI/browser/GPU or live room is instantiated. Future batching changes require a newly composed source because runner policy/controller hashes must match the served freeze, plus separate Root review and a new grant. Runtime, C6 UI/text/style, recipe/prices, AI, authority, networking, audio, render and actors remain unchanged.

## Separate post-run controller change — unplayed

On new SSD worktree s02-coop-batching, the browser-safe policy now completes held stove/pot/fuel/light setup before leaving for recovered ingredients. For stock/garnish/bowl it buys further missing, stocked, affordable items while capacity remains, using the existing one-item normal UI actions; only after no further purchase fits does it return to add/serve carried supplies. It can choose an affordable item from another shop instead of waiting behind an unaffordable first item. Empty funds/full slots/absent stock fall through to delivery when an ingredient is already held. Altar shopping uses the same principle: buy the affordable remaining batch before carrying the first table home, but place held items when further batch funds are unavailable. The normal six-slot inventory limit, prices, recipe, UI transaction validation, AI, lives, time and win rules are unchanged.

27 CPU policy/config/lifecycle checks pass. New cases cover the stock load, six-slot garnish+bowl load, full bag/zero funds partial delivery, finishing held setup before a water-recovery detour, altar batch/partial delivery, affordable cross-shop choice, and an actual recorded650s projection: after the12000 pork purchase, remaining15000 with lighter+pork correctly chooses12000 shrimp then3000 seasoning before returning. Existing grant/no-browser, stale-Game evidence, broker configuration, route and canonical sale guards continue to pass. Node syntax checks pass. The CPU audit is also rerun using the frozen source's own navigator/LocalPlayer and refuses tracked source changes; its JSON remains byte-identical.

This policy has **no browser/GPU playtest** and does not establish a complete round, subjective difficulty, solved threat/backoff or flawless route following. Original588b source/artifacts remain untouched and must not be relabelled. Runner's source/policy hash equality means a future attempt must use a new Root-composed freeze containing the changed plan.mjs; simply pointing this external runner at old588b correctly refuses a policy mismatch. Root must review the tool PR and issue a separate new grant. Budget remains1500s, no-progress180s, with no artificial changes made to obtain a win. CPU logs are under s02-evidence/post-588b-batching/.


Review cleanup: two large raw actor JSON files are excluded from the current PR net diff; SSD originals and historical Git commits remain intact. The27-case suite reads a small, explicitly reconstructed selection-only fixture with source/raw hash/provenance instead of importing an entire raw trace. No policy/runtime behavior or actual evidence bytes changed in this cleanup.
