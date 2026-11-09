# S02 V2 central integration

Played runtime checkpoint `02effbb` on `codex/miquang-v2-s02`; draft [PR41](https://github.com/doandanh-zah/chill-night-danang/pull/41), base main. Original shared worktree and other owners' files remain untouched. Root assembles and releases; S02 has not merged main, deployed, changed providers or purchased resources.

## Authority and transport

`Game` extends `GameAuthority`: one inherited team-life writer, exactly three shared lives, full-round non-evicting action/event ledgers (16,384/4,096), terminal latch and one final complete snapshot before the end card. Capture, tourist overprice and convoy damage enter that same writer. Recovery is 2.5s plus 8s damage grace. S07 recovers cash/items at its first approved cash point; reconnect registers holdings and sends current state without rebuilding the action gate. Shop respite lasts 4s per actual entry, rearming after at least 60s.

Opaque UUID round IDs are distinct from map seeds. Authenticated start/ready/go retains early go through asynchronous compilation, preserves gates on duplicate starts, and rejects stale compile completion. Guests never run gameplay reducers. Current S03 gates, descriptor-safe cloning, section validators and snapshot receiver are mandatory bindings. Economic intents retain the revision observed by the UI; the host never silently rebases a quoted action.

Full snapshots publish periodically at no more than 5Hz; action, life, rejoin and terminal changes publish immediately. `mq_pose` is admitted guest movement input with strict keys, finite coordinates, monotonic sequence, host travel budget and swept collision. `mq_motion` is admitted host ghost presentation with its own monotonic serial, independent of snapshot revision, at the existing 15Hz envelope cadence. Neither packet grants inventory or life authority. Event IDs accept the S03 128-character bound while actor/action/round IDs retain 96. Cash-drop validation permits the 80M team pool, items 100k and fuel 20; S07 pickup already takes only the amount that fits the 10M wallet.

Internal clock and S07/S08 contexts use milliseconds; S05 street simulation uses seconds and substeps at most .1s. Ghost simulation activates at 30s independently of rendering and objectives. Waiting tourists use actual street positions plus LOS. Vendor sale plans S05 and S07 and commits both only if both succeed. S08 state and S07 inventory commit atomically; failed inventory transactions leave the ritual unchanged. Final six-second hold uses actual host-observed positions and input freshness within 500ms.

## Provider and world bindings

Vite discovery uses `import.meta.glob` directly. A runtime `typeof import.meta.glob` guard is invalid after macro transformation and was removed. The assembled probe checks all 14 providers: economy, ritual, street, network, actors, city, cityQueries, cityFuel, cityEconomy, worldFuel, render, audio, props and catalog. Missing required gameplay providers fail closed without reviving the retired quest.

S01 owns generation, raw anchors, world queries and finite fuel sites. S02 maps water shops to drinks and cookware/fuel to kitchen for S07, retaining stable IDs. S05 vendor registration uses its initial route point, but purchases always validate its live position. Approved fuel piles seed once through S08 and S07; proximity and recovery positions come from the owner helper. C2 renders the original fuel sites once through the fuel view. S01 economy view receives raw anchors (preserving fuel-shop labels), C2 visuals and `visualHeightAt`; S02 adds only its documented .65m stand circles and removes its own references on teardown.

C1's `CATALOG_BUNDLE` must pass `assertValidCatalogBundle` before construction. Its exact catalog and recipe then enter the existing S07/S08 reducers. The current candidate starts water at 4,000; no alternate engine or wire schema is introduced. Invalid supplied data throws before authority construction. The fiction notice appears in credits. Default owner fixture tests still exercise the default catalog separately.

## Presentation and interactions

Eight fixed torch slots serve players first; nearest street headlights use remaining slots, so eight-player rooms have no spare street beams. Grounded actors, shop stock, drops and ritual visuals use the visible paving height. Late roots are prepared once after owner material attachment; lease teardown precedes visual disposal. Ghost and teammate motion use S03 tracks; guest street views receive .1s interpolation plus actual world sweep checks. Model assets remain library-owned across rounds.

Main uses S04's HDR-aware `compileSceneAsync` and suppresses duplicate world renders while preparing. Loading text includes elapsed time and respects generation/cancel teardown. VHS uses numeric 0/.35/.7 presets, reduced motion and bounded threat/capture triggers; DOM HUD stays outside postprocessing. S05 audio consumes read-only local speaking state sampled once per active frame, positions and gameplay cues. No new RTC graph. Recorded vendor speech remains off pending human audition. Credits retain the selected rocco_caprio CC BY 4 source and disclosed development player fallback.

Native dialogs provide typed whole-price offers, explicit shared-life risk confirmation, counteroffers, live stock/wait state, inventory drops and cash transfer. Relevant state changes rebuild controls while preserving typed drafts and focus; unrelated snapshots retain the original quote revision. Changed tourist/holdings clear a risky-price confirmation. Recovery closes dialogs; disposed callbacks cannot affect a later round. HUD separates wallet, six slots, kitchen and altar; map supports manual destinations and resuming automatic guidance.

Automatic guidance follows carried actionable supplies, recovered required items (including cooked mì Quảng), free fuel, affordable supplies, water trades and cash. In-range interaction prefers a selected or intended target before the nearest fallback, keeping co-located recovery piles usable. A slow crossing vendor can be signaled at 9m; buying remains limited to stopped 2.8m proximity.

## Verification boundary

Current frozen composed QA source is `1eac2a54b7f339324b310fe5d0ca3c086399888b`: root `f471cd2` (latest robe/glide fix included) plus S02 `02effbb`. This is a dedicated worktree, with no moving HMR source. Build passes without missing-provider warnings. Real owner CPU gameplay/catalog tests pass 26/26; Vite imports all 14 providers. City smoke at seed31415 passes with 58/102 verified convoy probes, six passing snapshots, 21 vendor route points, 8,872-byte projection and active 30s AI. Lifecycle VM and main + HTTP readiness checks pass. These are not browser playthroughs.

`tools/miquang-gameplay-ui.mjs` is DOM-only Chromium at desktop, phone portrait and landscape, with a fixture projection and WebGL disabled. It verifies stock/wait updates, quote retention, relevant risk reset, counteroffer expiry, disposal guards, six-slot HUD separation, focus and bounds. Existing evidence is distinct from actual Game traces.

Actual browser attempt details and the latest GPU release state are recorded in `S02-REPORT.md`, `S02-GPU-DONE.json` and `s02-evidence/browser/`. Earlier `ac127a0` evidence predates the C1 trial, fuel/economy views, cadence fixes and current actor source; it must not establish current acceptance. No physical phone, WAN/forced TURN, real-microphone, human audio audition, eight-rendered-client or final appearance acceptance is implied by local contexts. Root owns remaining release review and production decisions.


## Post-playtest handoff

Played source remains `1eac2a5`. Subsequent separate commits: `2a5802b` supplies S04's requested DEV-only benchmarkV1 hooks (real seeded solo start; manual rAF/worker guards and fresh resume clocks); `5fcdafa` fixes populated recovery-feed overlap with a three-viewport DOM regression; `0be466a` retains up to16 sanitized S03 host-loss events before teardown, inspectable locally through DEV `__cnd.transportFailure`. These pass CPU/lifecycle/build checks; they have not been exercised in another whole-Game WebGL run. S04 should freeze the new composed source for its own matrix and retain that distinction. No S02 GPU processes remain.


PR41 CI caveat: its inherited workflow still calls the retired `tools/s02-quest-logic.mjs`, which fails importing `CLUE_KINDS` from the replaced quest module (run42665554260 at8ae6918). PR CI is red; later commands in that step are not evidence. Root owns the migrated V2 integration workflow and its merge gate. S02 changes no shared workflow and adds no legacy compatibility exports to satisfy this obsolete test. See the report's Individual PR CI boundary for the verified job link.

The one granted `a3242aa` attempt stopped at239.26s from controller no-progress, still three lives. Root-cause evidence identifies an unnecessary alternate-fuel target and a grid-centre shop-approach assumption; exact-seed CPU old/new comparison and raw canonical traces are in the report. Subsequent harness-only fixes are not part of that played source. No runtime/workflow patch, automatic rerun or successful full round is claimed; GPU/browser/services are released.

The later single grant on `8dfeb04` reached a canonical typed counteroffer sale (190.3534s) and finite wood, then stopped at202.55s from three failed bot routes while retaining2lives. The raw sale milestone missed deletion of the final bottle slot; the final report corrects this using canonical/UI evidence. Exact-seed CPU diagnosis isolates a blocked single-grid-endpoint connector and finds a32-point route through unchanged world queries. Post-run controller/milestone fixes are separate and unplayed. Full cooking/bun/altar/won remains blocked; GPU and all owned processes are released.

Post-8df HUD review: carried-wood/tourist targets in final screenshots were test-selected manual pins, which intentionally persist until “Follow next task”. The automatic selector returns cookware/water shops on the actual final snapshots; navigation behavior stays unchanged. A separate dialog UX patch explains missing water and disables offer/accept until a bottle is recovered, keeping reject available and recomputing gates after errors.25 CPU and three DOM/WebGL-disabled viewport checks pass; no new GPU/Game run is claimed.

The one2fb6609 grant progressed through real sale/wood/stove/pot/fuel/light, then the guest returned to title around541s after an admitted resume. Host ended672.86s with2lives, no full win. Source inspection isolates an unstamped direct reconnect-start path as a candidate application version-mismatch cause; raw guest diagnostics were lost at disposal, so the report distinguishes source reconstruction from packet capture. Do not label this as a bot-route failure. Evidence/preflight304hashes and both screenshots are pinned; all processes/GPU closed. No new capture revision or reconnect repair was overlaid into2fb.
