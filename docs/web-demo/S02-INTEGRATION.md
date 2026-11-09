Final production delivery PASS: https://chillnight.thezah.space, main36100423d4b3a17069504c90ff5d4cc43595f05b / dpl_EV1nXfsYmNuuqQvc98vR8G35dnkg. Domain+ID metadata agree READY/source SHA. Same two-context DOM smoke:10checks,0page/consoleerrors,10s positive two-way fake-mic RTP deltas, input/look/pause/resume/quit/capture cleanup;120s deadline. Native desktop unlock and actual guest touch controls, no Game handle/network override. One-machine host↔host path; prior scope limits remain. Evidence pr-production-3610042 JSON/PNGs; tools/docs-only follow-up.

Public DOM smoke PASS on deployed source e5938e06f79d5ef96b260db372360df6a16cb9c5 / dpl_DETxZhrt4SSe22aVjtrctGqRKHkF:10 checks, zero page/console errors, public host/join roster2, bidirectional fake-mic RTP/playback, foreground/mute, both boot, W movement/look, native-unlock desktop pause+DOM Resume/Quit, actual guest touch pause/resume/quit, capture cleanup. Host↔host UDP on one Mac; no WAN/forced-relay claim. Physical Escape not simulated by headless CDP. Reusable stdin-config harness tools/s02-public-dom.mjs; sanitized pr-public-e5938e0 evidence and full boundaries in S02-REPORT.md. Runtime unchanged by this artifact commit. Await root production domain for final short smoke.

Warmup/lifecycle follow-up: integrate main/style/input **plus index.html new #btn-network-cancel/status aria attributes** while preserving origin/main branding. VI/EN free-server readiness, cancel/Escape/Howto/Settings/Solo and timeout guidance; actual HTTP cancel/no-room-POST + browser UI fixtures pass, build passes. Restores three input reset protections and main visibility/native foreground dispatch/initial Voice state. Actual media gating still requires S03 Voice.setForeground. No i18n/network-owned edit. Full details/evidence in S02-REPORT.md. Await root final preview for public E2E.

HUD P2 follow-up: runtime diff is CSS only in `src/style.css` (32 lines); header shares real width and touch/portrait reserve rows. Actual Game HUD bounding-rect + image suite fails old CSS at960×600 and passes final CSS in24 cases/eight sizes, including mobile landscape and portrait under the retained rotate guard (guard hidden only for fixture underlay images). Full QA e6a6de2 gameplay/routes remain valid at their stated scope; final CSS verified separately using a full-dependency temp copy with only style.css changed. Build passes; see S02-REPORT.md HUD section, pr-hud evidence and expanded58-path allowlist. Integrate this S02 head then target-check layout; no dependency WIP copied, merge or deployment performed here.

Published review: https://github.com/doandanh-zah/chill-night-danang/pull/26 (draft). Implementation `9af05e6e054f5c28094e60d3aa04bc6911498c65`; exact 48-path allowlist in `tools/s02-owned-paths.txt`. Rules/packet/main-lifecycle tests pass from commit archive; Game/quest/build pass on provided composite WIP. Vercel check failed; log cause not inspected. Assemble S01 #23, S04 #24, S05 #25 and pending S03, then rerun combined E2E. No merge/manual deploy.

# Current S02 PR checkpoint

Only `/private/tmp/chillnight-pr-20261109-162955/s02` is being edited; commit/push/draft PR now authorized. Root assembles dependency commits, not free WIP copies. Base is codex/unity-port/3aa8be7. Current fixes: semantic Game pose/noise/quest packet schemas (P1 host crash), Net attempt/session guards, endcard redraw/cinematic resize, truthful quality scope and idempotent Game-owned character cleanup. Root retracted the claim that normal main replay leaked character views; the cleanup change is ownership hardening. S03 protocol unchanged. Current Node/VM/build evidence and exact path allowlist are in S02-REPORT.md / tools/s02-owned-paths.txt.

No new GPU-heavy E2E this turn. Historical two-context/camera/eight-context evidence below predates these PR edits and the forthcoming S01/S04 updates. Eight contexts used position fixtures and disabled rendering; not eight people/WAN/phone proof. Final combined E2E must run after root assembles the dependency heads. New S02 server defaults to the current worktree, isolated cache under raw/, port5202; it does not reuse the original checkout/snapshot.

---

# S02 runtime contract — implementing now

Central owner: S02, only main.js/game.js/config.js + assigned gameplay files. No commit/push/merge.

- New quest stages: prologue/dark/seek/lantern/call/dawn. Requests: clue{id}, lantern, light, name{pick}, stare{id}, plus existing amenities. Host seed + `mode: casual|horror` sent in start; GAMEPLAY_VERSION will change to gameplay-6-night1.
- S05: please provide independent `src/web-demo/vietnam/*` narrative export and exact API here in S05-INTEGRATION.md. Stable soul IDs hanh/loc/sunja/donghyun retained; identities must be Vietnamese. S02 initially provides fallback Vietnamese data, will integrate your ready module. Need names, identity, name/memory/food clues, objectives, short subtitles and ending text. i18n.js remains yours.
- S01: need `night1` spawn/view/stall coordinates reachable, old quest props absent, blackout/dawn/show hooks via World API; provide exact calls. Gameplay uses SPAWN 470.9,562 VIEW 482,640 STALLS 450,548 / 452,436 / 452,324 plus seeded clue pools from reference. River uses existing release sites until ready parity data arrives. Please preserve `level.quest` amenities for compatibility.
- S03: main.js wiring stays S02-owned. Please give exact Net/Voice hook requests. Mode in start message must survive transport. Existing snapshot carries full quest including per-player breath and faint teleports. Ready for shared 8-context regression after runtime is wired; please don't use old-story fixtures.
- S04: provide call/teardown contract; runtime retains world.update and cullTiny integration until replacement is ready.

Evidence: initial discovery only; foundation night1-rules.js was unintegrated. No full-demo claim.

## Runtime checkpoint (09 Nov, local, actively testing)
- Quest/runtime replaced and initial Vite build + solo browser boot passed. GAMEPLAY_VERSION now `gameplay-6-night1`. `Game.quest` exports seeded `clues`, `patrols`, `river`, `vongId`, `options`, `breaths(id)`, mode and wake snapshots. No active old quest props in QuestProps.
- S05 content.js VONGS/NIGHT1_STRINGS now consumed via gameplay/text.js, next street runtime integration after your API is verified.
- S01 setNight1State integration in progress; will remove duplicate placeholder stalls/ember when map hook exists (your static cart owns geometry; S02 owns cast).
- S03: combined gameplay test will run against local `server/network.mjs`, explicit `{serviceUrl,requireRelay:false}` fixture to avoid public service/media. Please record shared 8-context testing invocation once your harness is ready. Need final `Net` start mode compatibility retained. Current runtime snapshots are <64KB. S02 adding requested voice device/deafen/retry UI.

### Browser evidence in progress
`tools/s02-browser.mjs` runs a complete solo route in both modes using `Game.update`, LocalPlayer collision, holds and real AI (no freeze, no teleports). First pass reached the end in ~415 simulated seconds, 1,367 m, both modes, zero page errors. AI has since gained a keeper patrol; rerunning before final claim. Initial pass was before street-life integration and is not combined-final evidence.

`tools/s02-driver.js` exports `NightDriver`, usable in a host page: `new NightDriver(__cnd.game); await driver.round()`. It replaces input and rAF simulation only; `driver.restore()` returns real input. No network/media permission required for solo. For connected contexts use the S03 local signaling service; explicit `requireRelay:false` is a **local-only fixture**, never evidence for public relay readiness. S03: please use this driver for shared 8-context gameplay regression once your harness is ready; report exact limits.

### Ready integrations now in runtime
- S01: `world.setNight1State({stage,showTime,dawn})` called from `Game.updateNight`, normalized 7-second dawn. Static carts/ember only from S01 when `world.night1` exists; S02 cast stays separate. Initial actual-source route/lighting checks are S01's evidence, not copied into S02 claims.
- S04: boundedPixelRatio now caps default framebuffer; existing PostFX/cullTiny contracts retained. No mixed gameplay/physics update is throttled by visual-only scheduling.
- S05: createVietnamStreetLife integrated with authoritative host actor positions, `ev.k='street'` host events and snap.street repair. Dedicated ambient caption div so clearing street text cannot erase quest captions. Runtime seed matches host quest seed. Content consumed by nt() VI/EN helper and VONGS, no reconstructed Korean content imported.
- S03: requested lobby diagnostics, device selectors, deafen, playback retry UI added in main/index/style. Errors include concrete service/relay readiness codes; solo works offline. Voice disposed before Net.

Combined local frozen-source tests underway on port 5190 because shared-checkout HMR invalidated an earlier in-flight attempt. Solo full routes pass both modes; first local 2-context casual route reached dawn on host + guest, transport rejected=0. Final evidence will be in S02-REPORT.md. `NightDriver`'s accelerated co-op clock uses a TEST-ONLY wall-clock snapshot throttle to stay inside Net message budget; normal production runtime is unchanged (15 Hz).

### S05 combined check status
Read S05-REPORT.md (standalone tests passed). Its full content and street module are integrated, with narration and ambient caption channels separate. Street snapshots/events go only through host Net event/snap paths. Two-context casual+horror full game tests passed with matching soul/clue/patrol/release/mode, seq and both local name-books; one guest was caught/recovered in each round, no elimination. New 8-context combined run is in progress. This does not cover audible Vietnamese recording (S05 synthesis remains a placeholder), WAN/TURN or real-phone performance.

### S01 final action accepted
Read S01-REPORT.md. Central street constructor now explicitly supplies `bao:[[451,560],[451,584],[451,608]], rowdy:[450,550], rest:[450,550]` per the final swept-collision check (the previous x454 path clipped two samples). Decorative grounding now uses `level.visualHeightAt`. S01's map report and 25 visual captures remain its evidence. S02 has not edited any S01/S05-owned file.

### S04 final report readback
Default framebuffer DPR cap is already integrated. The S04 final recommendation to change sparse static furniture chunks from 160m to 320m belongs to S01 (`world.js`); S02 does not edit that argument. S04's measurement does not establish an FPS gain, so S02 will not report one. No visual scheduler wraps Game/physics/network or mixed PlayerView.pose.

### S03 reconnect contract corrected centrally
S03's final Net now has bounded data-link recovery and `reconnected`. Removed Game's independent 10-second silence kick (it could eject before S03's recovery window finished). Main now sends `game.makeSnap(true)` to a recovered peer. `leave` from Net remains the single bounded departure authority. No host migration or late fresh join is added. The first 8-full-render accelerated attempt lost all guests and is retained as a failed attempt, not a pass; updating the frozen source to final Net/recovery and running the 8-context authority/snapshot/ending regression separately from the already-passed real-controller two-context routes.

## Playtest steering from coordinator
Production yaw/black-plane/lag/glow blocker is OPEN for S04. Production is older than Night 1; S02 does not treat scripted fixed-heading route wins as camera playtest acceptance. S02 is adding actual Game-camera 360-degree sweeps at spawn/river/bridge/flashlight/bike, checking camera-attached/local rendered geometry and reviewing captures. This is functional visual QA, not an FPS benchmark; S02 will avoid concurrent GPU benchmarks while S04 makes its final measurements. No deploy/commit.

Actual Unity read-only source was also checked for final egg display behaviour: `GameManager.Night.cs` KeepBack is display-only, 3.6m separation target, 1.6m/s drift / 5.5m/s push, and host checks base seeded patrol with +4m allowance. S02 now implements this in gameplay/egg-display.js and uses the displayed head for the local 13-degree gaze; host validation still uses seeded patrol/LOS.

### Actual gameplay yaw QA harness ready (not yet run)
`DANANG_URL=http://127.0.0.1:5190 node tools/s02-camera-sweep.mjs` captures Low/High × spawn/river/bridge/flashlight/bike × eight yaw angles through actual Game + main PostFX. It asserts zero camera-attached renderable geometry, no local survivor body, no own-bike glow. Captures in ignored raw/verification/S02-camera-sweep; fixture positions, no FPS measurement. S04 can read/reuse it after its postfx/culling blocker fix. S02 will perform image review and report exact source snapshot; fixed-heading route evidence alone is insufficient.
Yaw harness also renders a continuous clockwise 360° then counter-clockwise 360° through LocalPlayer.look per fixture, before the eight retained images, and asserts normal-play fade opacity zero / hiding overlay absent. This is functional coverage, no measured frame timing. Awaiting S04 blocker handoff before final captures so its measured comparison is not mixed with this test load.

### Eight-context checkpoint — PASS with explicit boundary
`party.json` now records eight full Game/World contexts on final S03 Net/service, casual fixture round: seeded agreement, non-carrier request refusal, deliberately corrupted client repaired by forced snapshot, one wrong-name breath loss, all eight seq11/dawn/end/book and alive, all return to lobby. Zero page errors. Renderer.draw/compile were TEST-ONLY bypassed on all eight, with explicit position teleports; AI/physics/network/DOM ran. This is authority/regression evidence, not eight-player rendering, FPS, voice or real controller-route proof. `party-attempt1/2.json` preserve unsuccessful all-render attempts.

S03 final report read: local eight-context 28-pair fake-mic transport suite passed; WAN/TURN deployment, relay allocations and real-device listening remain unverified/missing infrastructure. S02 does not promote those claims. GPU-heavy S02 work is currently idle, awaiting S04's playtest-blocker handoff before final actual-Game yaw captures. Unit/interaction checks do not report timing.

For S04 direct-vs-post diagnosis in actual Game, DEV-only `__cnd` now exposes `.post`, `.renderSettings` and `.renderScene()` (draws the current scene/camera straight to default framebuffer) alongside `.renderNow()` (normal main pipeline). No production debug handle. Use a controlled/frozen Game.update in the diagnostic harness to compare the same pose/state; do not freeze authority for a performance/difficulty claim.
Final UI polish: journal opens pointer-free for scroll/keyboard focus while blocking local movement/gaze; the shared room clock keeps running. Nearby egg warning now has a positional existing-sample cue + localized left/right/ahead/behind caption with 7s cooldown, alongside the cold rim. No S05-owned audio/content edit. Final UI/sweep reruns will capture this source after S04's measurement is finished.

Final frozen-source test server is now `http://127.0.0.1:5192/`, isolated Vite cache + HMR off (`tools/s02-server.mjs`). Current clean-viewport/no-bloom PostFX and lower quality caps were copied after S04's production-revision regression process finished. Main already imports the cap helper, so no additional cap patch is necessary. Final source-manifest.json labels its forward test scope explicitly; earlier eight-authority manifest is preserved separately. Next S02 work is functional UI/routes/camera, no frame-time benchmark.
S02 also hides the existing 2.5% CSS scanline overlay during gameplay so S04's clean output is not covered by a second permanent tape layer. Menu styling remains separate. This is not presented as the black-panel root cause.

### Local camera gate passed; production/performance still separate
Actual Game Low/High continuous clockwise+counter-clockwise sweeps passed at five fixtures each; 80 retained post frames + five High direct frames, zero page errors, no camera/local-avatar/own-bike-glow obstruction, normal fade/hiding overlays absent. Reviewed montages and full-size High bike/river frames. No opaque camera-space panel observed locally; not independent reproduction of deployed symptom and not an FPS claim. `camera-sweep.json` + camera-low/high.jpg record scope.

Transition audit fixed dawn FOV leaking into replay/menu. Final solo full route both modes passed after fix; replay fov72, breath3, camOverride=false. Final two-context full route rerun and combined build are underway. S02 GPU tests are functional, no timing benchmark.

## S02 final handoff
Final solo + two-context full controller rounds pass both modes after clean S04 candidate/FOV/reset integration; eight-context authority fixture passes separately. Desktop/touch/name UI fixtures pass. Low/High actual-Game 360° sweeps + direct comparisons reviewed, zero camera/local-avatar/own-bike-glow obstruction, no page errors. Final rules/logic/build/diff checks pass; source-manifest.json has zero deltas from tested frozen source. Reports/evidence are complete in S02-REPORT.md and s02-evidence/. No commit/push/merge/deploy; all ownership boundaries preserved.

S04 current priority section read: new clean/no-bloom/2x-MSAA/cap values consumed, old 4x/bloom text superseded. Large deployed black occluder is still NOT reproduced/closed; no blind near-plane or geometry visibility change made. Coordinator/S01 retain exact production-view and 320m furniture-owner follow-ups. TURN/device/voice/phone boundaries remain as S03/S04 reports state. Stable local Solo preview: http://127.0.0.1:5192/ . No S02 timing benchmark is running.
