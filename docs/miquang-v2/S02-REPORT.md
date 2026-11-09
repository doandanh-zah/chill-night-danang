# S02 delivery report — Mì Quảng V2

Played S02 runtime `02effbb`, branch `codex/miquang-v2-s02`, draft [PR41](https://github.com/doandanh-zah/chill-night-danang/pull/41), base main. Original shared WIP preserved. S02 has not merged main, deployed, changed providers or used paid resources.

## Implemented

V2 authority/UI replaces the active old quest, modes, eggs and naming path. One inherited writer owns exactly three shared lives across solo–8 players, full-round replay prevention, recovery/grace, terminal order and final snapshot. Opaque round identity and readiness handling cover reconnect, early go, duplicate start and stale asynchronous compilation. Actual S03 action/snapshot boundaries and official S01 movement/LOS/escape queries are injected. Quoted economy revisions are preserved; S05/S07 sales and S08/S07 inventory commits are atomic.

Current follow-ups include direct Vite macro discovery, 5Hz complete snapshots with immediate event publication, independent monotonic ghost-motion serial, 80M pooled-cash and approved finite-fuel validation, S08 fuel seeding/recovery views, S01 stocked quayside shop/drop view with documented stand collision circles, validated C1 catalog/recipe injection, C2 prop integration, grounded visual heights, guest street interpolation and spare street headlights within eight fixed torch slots. Main uses the S04 HDR compile target, suppresses duplicate loading renders and displays elapsed preparation time. Local voice is sampled read-only once per active frame; world audio never receives the RTC graph. Vendor recorded speech stays off pending human audition.

Native live dialogs and separate HUD panels provide six-slot inventory, prices/stock, typed water offers, explicit shared-life risk confirmation, counteroffers, cooking waits, cash transfer and safe drops. Relevant updates preserve drafts/focus while clearing an outdated risky-price confirmation; unrelated snapshots preserve the original quote. Recovery closes dialogs and stale disposed callbacks are ignored. Automatic route guidance and map selection prioritize actionable/recovered supplies. In-range E now respects the selected/intended object when drops overlap. Vendor interception has a 9m slow-crossing signal range, while buying remains stopped and within 2.8m.

## CPU and DOM verification

Frozen assembled test source `1eac2a54b7f339324b310fe5d0ca3c086399888b` combines root `f471cd2` (latest robe/glide actor fix) and S02 `02effbb`. It is a dedicated worktree with HMR disabled; no other owner's WIP was copied.

- Production build passes without the isolated-branch missing-city warnings.
- 26/26 actual-owner gameplay + catalog tests pass. Coverage includes shared-life/terminal/replay rules, complete fixture recipe/altar/hold, atomic failure, stale intent, recovery pools, world fuel, cadence, vendor signal range and a recovered cooked-meal selection behind a full water stack. Fixture grants in CPU tests are explicitly separate from actual browser gameplay.
- Real Vite discovery resolves all 14 providers, including catalog, worldFuel and cityEconomy. The discovery browser disables WebGL and starts no game/RTC/audio.
- Actual S01 city smoke: seed31415, eight players, 30.1667s, active AI, 58/102 approved convoy probes, six passing snapshots, 21 vendor-route points, 8,872-byte projection accepted by S03. CPU only.
- Main lifecycle VM and real HTTP warm-up/readiness checks pass: reconnect/start/go/full snapshot, obsolete compile isolation, cancel/timeout/no room POST, language/elapsed text and audio foreground/privacy hooks. Renderer/Peer spies are identified in those tools.
- DOM-only UI checks at 1280×800, 390×844 and 844×390 pass for focus, native Escape, invalid/risky prices, original quote retention, relevant risk reset, cooking/stock/counter updates, disposed callback guards and six-item HUD separation. Those screenshots use a fixture projection with WebGL disabled.

## Actual browser evidence

The latest complete attempt and explicit GPU release marker are recorded alongside this report. The preceding `ac127a0` attempt is retained as history: real solo idle defeat and two-context cash/water purchases, followed by an unexplained guest return to title. That source predates the new transport fix, catalog, cadence, fuel and current actor source and cannot establish their acceptance.

Current `1eac2a5` Metal trace (`s02-evidence/browser/metal-game-attempt.json`, concise `metal-game-summary.json`):

- Solo: cash at21.13s, water purchase22.999s, typed20,000 offer49.798s, counteroffer acceptance50.698s, wallet11,000. Three ghost captures ended the round at117.5805s. First observed capture falls in63.10–64.10s, second98.10–99.10s; terminal is the third. No successful cooking/offering loop. This bot followed a predictable route back through the pursuer; that is a balance concern to investigate with representative play, not proof of a reducer defect.
- Co-op: two separate contexts, same round for252.00s (254.80s wall). Host bought water at23.006s, typed20,000 and accepted a counteroffer at55.906s (wallet12,000), bought stove at137.606s and placed it at190.206s. Guest collected finite world wood at35.106s, was caught twice while returning toward cash (first84.11–85.11s, second109.11–110.11s), then collected the remaining original wood at154.506s and added fuel at190.772s. Both final projections agree on one shared life, stove at kitchen-0 and firewood. Two original wood pickups consumed the finite source; recovery wood remains recoverable at the cash point.
- Host sent1,043 complete snapshots (10,151,335 serialized bytes) and3,000 motion packets (728,985 bytes) to the admitted guest. Successful application payload totals average about42.7kB/s for those two packet types over254.80s wall; this is not measured NIC throughput or eight-peer scaling. Both transport counters show rejected0/backpressure0/stateThrottled0; host remains hosting with one peer, guest remains joined. No browser pageerror events were collected. Metal console.error was not comprehensively subscribed, so this is not a console/shader-error audit. The earlier unexpected disconnect did not recur in this bounded attempt; that does not prove all disconnect/rejoin conditions.
- Renderer is actual ANGLE Metal on Apple M2, Low/light analog. Protocol readiness arrived about2.38s after co-op start; the first bot sample was about2.91s after start. These are readiness/sample observations in a reused browser, not cold-device FPS/first-painted-frame benchmarks. Earlier SwiftShader CPU attempts are retained separately in `current-software-attempt.json` and do not support hardware performance claims.
- The co-op attempt stopped at the declared bound while still exploring. Pot, cooked meal, altar, vendor purchase and final hold were not completed. No artificial resource/pose/time/AI change was used to extend progress. Browser, Vite and local room service are closed; `S02-GPU-DONE.json` explicitly releases the GPU for root/S06/S04.

Current tests use real Game, actual UI, Input/controller collision and unmodified AI; no wallet, item, pose, time or life grants establish a browser milestone. A scripted player reads projection/path data. Its navigation skill and pauses during debugging limit difficulty conclusions. Local managed PeerJS permits direct transport; this does not establish WAN/TURN, physical-phone, real-microphone or eight-rendered-client behavior. Successful `Net.rawSend` application-byte counts exclude protocol overhead and must be distinguished from measured network-interface throughput.

## Remaining acceptance

A successful entire solo and co-op cooking/vendor/offering loop remains required unless explicitly demonstrated by the final trace. CPU staged-recipe success is not a playthrough. Human audio/vendor-call audition, physical mobile controls, final actor appearance at both qualities, performance benchmarking and eight-seat/voice/relay coverage remain owner/root work. In particular S06's known Low robe island is not accepted by this integration report. Root owns source review, production merge and deployment; this PR remains draft.

## Follow-ups after the frozen browser run

These commits were **not** present in played `1eac2a5`; no additional WebGL run is claimed:

- `2a5802b`: DEV-only `__cnd.benchmarkV1` version1 with uint32 seeded real solo start and guarded manual frames. It reuses ordinary construction/compilation/begin and refuses network rooms. rAF remains alive while automatic update/render/worker/adaptive-resolution work is suppressed; normal scheduling clocks reset on resume. No AI, street, life, inventory or time grants. VM checks cover production absence, invalid seed, real-room refusal, no double stepping, restart and resume; build verifies hook strings are absent in production output. S04 still owns actual GPU execution of its prepared harness.
- `5fcdafa`: populated recovery feed moved out of the hint column after root found overlap in the actual capture. DOM-only checks and inspected screenshots cover desktop/portrait/landscape with a long multiline notice and six inventory items. The test now checks feed overlap, viewport containment and clipping. This corrects a genuine UI bug; the old actual screenshot is retained as evidence of the original defect.
- `0be466a`: host-loss handler retains S03's bounded summary before Net teardown, through an explicit enum/counter sanitizer. At most16 trace events survive; arbitrary strings/peer IDs/room codes/SDP/candidates/credentials and unrecognized enum values are discarded. Local DEV inspection: `__cnd.transportFailure`. No persistence, outbound telemetry or player-copy changes. Actual listener VM checks cover retention before close, stale-session isolation, bounded size and identity/credential exclusion; warm-up/lifecycle checks and the isolated build pass. The isolated S02 build still has its expected absent-owner city-export warning; the clean assembled build proof belongs to played `1eac2a5`.

All owned actual-game browsers, room/Vite services and the DOM-only Vite5102 server are closed. No further S02 GPU work is queued. Root may take the separate source commits without relabelling the old playtest as a newer run.

## Individual PR CI boundary

PR41 at `8ae6918` has a **red** `committed-source` check: [run42665554260](https://github.com/doandanh-zah/chill-night-danang/actions/runs/42665554260/job/129328129150). Its inherited `.github/workflows/web-demo.yml` still invokes `tools/s02-quest-logic.mjs` in “Validate Night 1 gameplay and malformed packets”. That retired test imports `CLUE_KINDS` (along with QuestState/VIEW/STAGES) from the replaced `src/quest.js`; Node fails at import because the V2 presentation module does not export it. The later commands in that shell step do not run after this failure. This individual PR check is not green and does not certify the V2 changes.

S02 did not restore retired quest exports or edit the shared workflow. Root's composed integration workflow has migrated to the V2 gameplay/city checks; root owns its current result and uses that V2 CI as the merge gate. The local CPU/DOM/build and source-pinned browser evidence above remain separate validation, not a substitute for that required gate. No integration-CI success is asserted here.

## Next full-round preparation

A new two-role controller/harness is prepared separately under `tools/s02-coop-v2`; see `S02-COOP-CONTROLLER-PLAN.md`. It adds camera/LOS-gated observation, bounded cover/retreat, batch shopping/funding, normal UI transactions, real crossing interception and explicit partial-failure records.10 CPU policy tests and geometry-only preflight pass. No new browser/GPU round ran; prior full-playthrough acceptance remains incomplete. Proposed freeze is root80c20f9 plus this preparation commit, followed by a new full composed SHA and explicit root GPU grant after S04. CPU work is finished during the S04 measurement window.
