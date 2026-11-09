# S02 next full-round controller — CPU preparation only

This plan was prepared before the single granted `a3242aa` attempt. That grant has now been consumed: the round stopped from controller no-progress at239s, and browser/GPU/services are closed. See S02-REPORT.md and its exact-source canonical traces. The post-run controller fixes below are CPU-checked only; no second attempt has been launched or granted. Full cooking/altar/vendor/win acceptance remains incomplete.

## Proposed source freeze

The original proposal used root's declared `80c20f9541b7e5fecb1fe0d9b8522eaaf6c5a8b6` (approved vendor call A / S05 `eecbe44`, credit `52f25e3`) as the candidate base, then merge this separate S02 controller-preparation commit. Root must select the resulting new **full composed SHA**, a pristine dedicated worktree and a later GPU slot after S04. Do not run on the moving integration worktree. That resulting SHA, not80c20 alone and not the older played source, must populate both `S02_COOP_SOURCE_REF` and the root-issued `S02_COOP_GPU_GRANT`. The runner checks HEAD, tracked changes, untracked served source and source/asset hashes before/throughout/after the attempt. No source response patching, automatic deployments or provider changes.

CPU geometry evidence uses a separate detached read-only source worktree at `b4a884d4320a0701b46ca6ace9b12988acc6c64f`, seed31415, with documented .65m shop circles. That source predates the final default-A audio change. It establishes geometry only; it does not validate new audio or the future composed source.

## Roles and ordinary actions

Host is chef. Initially walk south to finite wood, then obtain one cookware batch (stove10k + pot10k + reusable lighter2k under the current candidate) before returning to kitchen-0. Waiting for transferred funds avoids repeated one-item trips through the first patrol. Place stove/pot/fuel, light normally, buy and add stock ingredients, start the45s stock stage. Use that cooking window to obtain four garnishes plus a bowl: with the retained lighter these fit exactly six distinct slots. Return for garnish/8s finishing/serve, carry the meal to the built altar, then hold ordinary E for6s only after both actual offerings are present.

Guest is provisioner. Complete at least one typed20,000 water offer/counteroffer acceptance through the actual dialog. Raise remaining funds using available cash and additional normal water trades as needed; transfer money through the inventory form while keeping4,000 for another water bottle. Required funding is derived from public prices, current held items and already committed recipe/altar progress. Buy the five altar items as a batch, build them in order, then intercept and buy a real bun, place it and watch for the pursuer. Neither role picks up the other role's recovery meal/bun unnecessarily; a held fuel unit suppresses another fuel pickup. No artificial balances/items/stock, recipient bypass or alternate reducer.

Only DOM buttons/forms, map destination selection, mouse-look and ordinary Input keys are written. Main's normal rAF/worker and Game updates retain their clocks and AI/street simulation. No call to benchmark manual frames, direct Game.update, player x/z assignment, life/time/AI overwrite or fake victory. UI request intent and canonical progress are separate trace events: a sent action is not treated as a completed transaction. Final success requires both contexts to observe won in the same round plus recorded typed sale, finite fuel collection, served meal and actual bun milestones.

## Observation, movement and escape

Ghost knowledge is admitted only after the model's active30s threshold, within40m, camera horizontal FOV and actual world LOS. The controller never refreshes remembered coordinates from a hidden/behind-camera pose. Eight ordinary look steps scan360 degrees every4 simulated seconds; they cost real movement time. Scans pause during the local final hold so they cannot clear E before6s; AI and threat reactions continue normally. Shared test-side callouts relay only camera/LOS observations, with timestamps/provenance and a12s freshness bound. These callouts model player cooperation; no real microphone/voice-transport claim is made.

Remembered danger weights the actual navigation graph; every edge and final approach is swept through S01 world.canMove, including shop circles. A nearby observed pursuer preempts shopping/dialogs. Try a short route behind actual geometry with at most60m path and first LOS break within35m; sprint only when threatened, then crouch and wait8s after reaching cover to let footsteps expire. Ordinary travel saves stamina. If such cover is unavailable, retreat along a short route that gains separation; otherwise take a local swept-clear step away. Do not keep following an objective toward a known nearby ghost. If no safe-looking exit exists, retain that failure in the trace; no invulnerability or magic hiding is granted. Collision-free/occluded candidates are not a guarantee that an active pursuer cannot catch the actor.

The actual-city preflight rejected three of four sampled shop situations as short cover. It found one bounded occluded route, two separation-retreat candidates and a local-backoff option for the remaining water-stall case. This explicitly avoids treating every shop as a safe hiding spot. Chasing dynamics, scan timing and real survival remain untested.

Public convoy warnings send the player toward an actual off-road escape within the official swept query and wait for clear. Vendor pursuit uses a reachable off-road staging point at a real route crossing, then normal movement toward the slow rider's front. A signal is attempted only at driving/crossing speed<=4.5, front within the S05 braking-distance bound and9m, side<=1.1. Buying remains stopped and within2.8m; the UI/host may still reject a stale or unsafe window. Missed passes are retained, not repaired by stopping the vendor or injecting a bun.

## One bounded attempt

- One fresh two-context round, at most25 real minutes /1,500 simulated seconds, no automatic rerun. Startup/readiness max60s; frame stepping stays automatic. Normal Low/light analog, actual Metal renderer, approved vendor audio must report ready. No fallback to SwiftShader timing or silently disabled vendor speech.
- Stop on team defeat, controller error, three stalls on the same segment,1,500 replans,180s without canonical economic/ritual/life progress, trace capacity or the wall/simulation cap. Canonical funding/inventory progress by either teammate counts; position-only walking does not count as a completed objective. Three controller ticks above250ms stop the driver to avoid hiding heavy automation overhead inside the game clock; max tick time is recorded.
- Save each role's1Hz path/observations/stamina/intent/counters, UI intents/errors, canonical milestones, recovery/escape decisions, final projection and network diagnostics. Capture console.error and pageerror independently, periodic and final screenshots, exact source/asset hashes and the source/renderer boundary. Preserve partial progress on failure.
- Require terminal win delivery to both contexts within5s; no host-only success. Local managed PeerJS is an explicitly direct fixture, not WAN/TURN,8client, phone or real-mic proof. Browser/Vite/room cleanup results are separate flags, including timeout/failure instead of unconditionally reporting closure.

## Prepared tools and checks

`tools/s02-coop-v2/{plan,tactics,browser-controller,run,preflight}.mjs` are S02-owned test tools; no owner runtime/workflow files are modified. `node tools/s02-coop-v2/run.mjs --prepare` emits the plan without importing Playwright/Vite or creating any server/browser. Running without the exact grant fails before those imports. Actual launch remains forbidden until root grants the later slot.

Completed CPU checks:10/10 policy/tactics tests; syntax checks; grant-denied and prepare-only paths; seven real-city/LocalPlayer collision legs completed (about1,619m total fixture travel); real off-road vendor stage reachable. The movement fixture has **no Game, AI, economy, browser or GPU** and is not a playthrough or FPS/balance result. Scanning, live ghost/convoy reactions, UI timing, transfers, real interception and future full-round completion remain untested. Evidence: `s02-evidence/coop-controller-{cpu.json,tests.tap,prepare.json}`.

After root's new freeze/grant only, use `S02_COOP_SOURCE_ROOT`, `S02_COOP_SOURCE_REF`, identical `S02_COOP_GPU_GRANT`, and optional output directory `S02_COOP_OUT` with `node tools/s02-coop-v2/run.mjs`. Do not set those authorization variables from this preparation task. Root still owns the merge/deploy gate and GPU scheduling.


## Post-a324 controller fixes — unplayed

The next candidate must be a fresh root-composed SHA including these post-run fixes, never the consumed a324 grant. A held firewood/charcoal suppresses the other alternative pile. A direct swept-clear world-space endpoint can bypass a clipped nearest grid-centre connector only when sampled remembered-threat risk is low. Three unavailable paths5s apart stop with endpoint details instead of retrying every100ms. Cleanup calls the service close API and explicitly exits the standalone CLI only after evidence/cleanup completes. None of these source changes was patched into the played freeze.

Twelve lightweight CPU tests pass. Exact played-seed CPU diagnosis reproduces the water approach as old0/new1point despite world.canMove=true, and changes chef's unnecessary coal pickup to an existing50-point cookware route. The unwanted coal grid route still has no route; a universal route/AI/whole-round fix is not claimed. Evidence: `post-a324-controller-diagnosis.json` and `post-a324-controller-tests.tap`. A new browser run requires root's separate grant; this preparation does not authorize one.


## Post-8df fixes — unplayed

The second separate grant has also been consumed on8dfeb04: canonical trade succeeded, but return navigation stopped after three unavailable paths at202.55s. The next candidate must include new post-run fixes and receive a fresh root grant; GPU is now assigned to S03. Preserve raw8df milestones as recorded, including the false-negative typed-sale flag.

Navigator now attaches real endpoints to nearby swept-clear grid nodes, retaining the direct-safe shortcut and remembered-threat costs; a blocked nearest final connector is not treated as proof that the actual shop is inaccessible. Exact recorded pose/seed produces old0/new32points, all segments checked with unchanged world.canMove. Sale confirmation now maps an absent water slot to0 and requires a recent actual trade click, wallet/water changes and completed tourist window, with recovery/expiry guards.14 CPU tests pass. No new browser/Game, owner runtime or workflow change is part of these harness fixes.
