# S02 actual co-op win — source972ed1f

One newly granted attempt on pristine972ed1f8ae17b115bbae21f7db154b171e9a604b, using the runner/controller inside that freeze. **Both actual Games reached won at1225.3671s (20:25), with2 shared lives remaining.** Driver wall time since Start was1228.956s; CLI exited0. Seed2543071047, round86d70347-2a30-4f0f-aad6-9627ef53de51. No retry, source/harness change, injected resource/life/pose/time/win, manual Game.update or simulated authority extension occurred. This is one successful scripted Input/DOM local co-op round, not general production/difficulty acceptance.

## Completed path

| Accepted milestone | Game seconds |
| --- | ---: |
| Finite fuel collected | 56.697 |
| Typed20000 water offer / accept actual counteroffer | 192.008 /192.408 UI intents; canonical sale192.707 |
| Stove / pot / fuel / light | 320.568 /320.970 /321.369 /321.770 |
| Buy pork/shrimp/seasoning together | 516.579 /516.979 /517.379 UI intents, canonical wallet/inventory changes afterward |
| All stock added / stock cook | 706.871–708.071 UI intents /708.571 canonical cooking |
| Buy four garnishes in one visit | 883.097–884.297 UI intents |
| Buy bowl | 1025.775 UI intent |
| Five altar items bought together / full altar | 910.080–911.680 UI intents /1011.174 canonical complete |
| Actual moving-vendor bun purchase | 1110.605 UI intent; canonical held bun1110.672 |
| Bun offering | 1122.906 UI intent; host bun/altar observation1122.971 |
| Garnish cooking / served meal | 1200.568 /1209.066 |
| Meal offering / both offerings | 1219.101 UI intent /1219.201 canonical complete |
| Sustained final hold / won | final reducer hold6034.9ms /1225.3671 |

Snapshots retain the served kitchen with all eight ingredients, all five altar items, both banh_bao and mi_quang offerings and final.requested=true. Both final outcomes, round/time/lives, economy, ritual and street are equal. Full projection equality is **false only for the host player's holding flag**: host false, guest true. Source order explains this: Game.checkEnd publishes the terminal state then GameplayUI.close(false) calls cancelHold locally. This source-backed explanation is not extra packet instrumentation; both raw final projections are committed unchanged, without normalizing that flag or concealing it.

The only life loss is the guest's accepted ghost_capture at84.4126s, leaving2 shared lives. The round therefore does not test final-life capture. Batching actually held stock+lighter in5 slots and garnish+bowl+lighter in6; retained existing runner screenshots show those inventories. One chef route-stall was recorded at824.366s,count1, later recovered; no path-unavailable/controller-error/UI-error event was recorded. There was no post-run control change or difficulty adjustment to obtain won.

## Source, transport and evidence boundary

Both existing native contexts identified Apple M2/ANGLE Metal. Boot10.060s. Both baselines used the ordinary S03 service60441/frontend60440 with app requireRelay=true, relayReady=true and vendorA/horrorReady/captureHasScream=true. The fixture SHA256 was08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555. After cleanup, all320 recorded source/asset hashes, all6 harness files and fixture bytes were recomputed and match. Git HEAD remains the expected SHA, with no tracked changes. No served-source overlay or Net prototype override was used.

Final transport on both sides was managed/admitted/connected, host↔host/UDP, approximately1ms RTT. Both counters show rejected0,backpressure0,stateThrottled0; pageerror and consoleError arrays are independently empty. Transport traces contain only initial admission, not a resumed link. This is evidence of a healthy local direct candidate path through the normal relay-ready broker for this round; it does not establish WAN/TURN traffic or reconnect/ICE-expiry acceptance. No microphone permission, real/fake microphone or voice test was requested. Videos/audio were not recorded. Readiness and life counters do not prove what a person heard or capture face contrast, and this is not eight rendered clients, physical-phone, trusted public pointer-lock, representative human difficulty or performance acceptance.

## Retention and cleanup

Original artifacts: /Volumes/ChillNightDev/artifacts/s02-coop-972ed1f-attempt1. Both raw actor JSON files remain **SSD-only** (1226 samples each,349/365 events), alongside the untouched driver log/report/final images, latest images and retained existing review stills. Git contains report/source hashes, compact timeline/diagnostic summary, both full final projections, final screenshots, selected actual guide/batch stills, verification and SHA256 manifest; it contains no raw actor JSON. The stills were copied byte-for-byte from images the runner had already recorded, not newly requested or modified screenshots. Each has source-image mtime and a timing boundary; report elapsed is not silently relabelled as exact image time. Both final screenshots visibly show the normal win panel and20:25.

All game evidence was collected before ordinary UI quit. BrowserClosed=true,ViteClosed=true,both lease DELETE204 confirmed; frontend60440 no longer listened and the owned CLI exited0. GPU-DONE.json releases the GPU; S03's externally owned service was left intact. Root received release before this report/CPU follow-up. No more application browser/GPU/full-round work was run after the grant's single attempt. This evidence PR changes only owned documentation/artifacts; Root owns integration, visual/audio review and release. No main merge/deployment by S02.
