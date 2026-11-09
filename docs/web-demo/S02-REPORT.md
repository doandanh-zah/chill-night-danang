Follow-up on main3610042 (2026-11-09): production delivery/public smoke is already complete; canonical proof052991f is retained unchanged. Historical pending-release wording below is superseded by that checkpoint. A deterministic CPU audit reproduced missed hide/unhide snapshot recovery drift; the new fix/tests, ownership list and pending targeted browser scenario are in [S02-FOLLOWUP.md](S02-FOLLOWUP.md). This follow-up is not deployed; no browser/GPU run while S04 benchmarks.

# S02 PR delivery — isolated worktree review

2026-11-09. Current worktree: `/private/tmp/chillnight-pr-20261109-162955/s02`; branch `codex/web-demo-s02-review`; base `codex/unity-port` at `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7` (remote readback verified). The owner's newer instruction authorizes commit/push/PR and supersedes the historical no-publish direction below. No merge, production deploy, paid service or source-checkout edit.

## Free-host warmup UI and main-branch lifecycle preservation

Warmup/input/foreground implementation commit: `174dd81f43b8b6852295ff3f954f8fc57994584a`. New S03 readiness contract is read from committed `e3ad6000e8e84deb0f4a2b0c9cefa7efb711fcd2`. S02 renders warming-service in VI/EN with elapsed/budget, service-ready and connecting-signaling, startup-timeout retry/Solo guidance and concrete relay/closed errors. Cancel/Escape close the current attempt; Solo, Howto and Settings cancel before switching, and existing generation/session guards discard stale callbacks. Language changes refresh the active warmup/cancel copy. Long title content scrolls on short viewports; initial warmup scrolls its status into view once, without dragging the view again on every elapsed update.

**Integration requirement:** carry the new `#btn-network-cancel` node from `index.html` alongside main/style/input. When preserving origin/main branding/APK metadata, retain this small title-control addition and status aria attributes; taking main without that node will fail. No i18n.js edit or dependency-owned file was committed.

Also restored origin/main resetTouchState protections: clear lookDX/lookDY, queued edges and `.down` touch-button classes. Joystick mapping/semantics are unchanged. Restored main visibilitychange and chillnight:background/foreground dispatch, input reset and audio suspension/resume; initialize newly created Voice with current foreground state. It calls Voice.setForeground without changing mute preference. S03 owns the actual new Voice API/media gating; main dispatch and initial-state tests use a spy and do not establish background RTP silence by themselves.

Validation: existing main lifecycle tests pass; `s02-input-reset.mjs` passes three reset/fresh-input rounds. `s02-warmup.mjs` executes actual main handlers + actual committed S03 NetworkSession with a local readiness HTTP server: Cancel aborts GET, Solo supersedes Join, navigation cancels, timeout offers retry/Solo, and cancelled/timed-out attempts send **no room POST**. Elapsed/live language and stale callbacks pass; actual registered visibility/native hooks preserve mute, hidden Voice creation starts backgrounded. Renderer/Peer are spies in this suite.

`tools/s02-warmup-browser.mjs` passes actual browser/main/Net/NetworkSession with a local readiness-only fixture: Host cancel, VI/EN switch, Join→Howto→Back, Solo starts a real Game during warmup, and reachable ≥44px Cancel at 844×390 and390×844. Warmup status is in viewport without manual scroll. Actual timeout UI passes with a **test-only 100ms readiness budget**; normal contract remains90s. Five GETs abort; every fixture request is GET /readyz, no room allocation, mic or relay. Desktop/landscape/portrait/timeout screenshots reviewed. No page errors. Build on the full-dependency temp preview passes; large-chunk warning remains.

Evidence: `pr-warmup.json`, `pr-input-reset.json`, `pr-warmup-browser.json`, `pr-warmup-build.txt`, `pr-warmup-provenance.json` and four pr-warmup PNGs. Preview only combines S02-owned UI/input edits and the frozen committed S03 session module; original detached QA source and all17 foreign tracked WIP files remain unchanged. No copy of network/S05 WIP, merge or manual deployment. Public release host/join/mic flow awaits root's final protected-preview URL and S03 foreground implementation; local fixtures are not public/WAN acceptance.

## HUD P2 follow-up — CSS verified separately from gameplay checkpoint

The actionable clock/grace overlap observed during final committed-head QA is fixed by a **CSS-only runtime change** in `src/style.css` (32 added lines). `#rec` and `#inv` now share actual available width with flex layout; inventory can wrap without hiding time, breaths, money or the carried item. Touch actions reserve space below the header/attribution. Narrow portrait stacks the header rows. No Game/main/HTML, authority, timer values, wording, colors, scene or dependency source changed in this follow-up.

`tools/s02-hud-layout.mjs` runs actual Game.updateHud and checks rendered text Range/getClientRects and inventory pill rectangles for viewport overflow, clock/inventory collisions and collisions with objective/map/journal/navigation. It checks time, grace/deadline, breaths and currency remain present, and saves screenshots. It contains no copy of the CSS layout algorithm or expected pixel positions. The old CSS fails its first 960×600 grace case with a clock/inventory text collision; the final CSS passes **24 cases at eight viewport sizes**: desktop 960×600, 1280×720, 768×1024; touch 844×390, 740×360, 390×844, 375×812, 320×568. States are grace, post-grace and carrying a lit lantern with 9,999,999đ. No page errors. Initial mobile harness run encountered game-requested fullscreen; the harness now exits fullscreen before orientation resizing.

Portrait keeps the existing production “rotate phone” guard. Its ordinary screenshot is retained; portrait HUD measurements/screenshots hide only that guard **inside the test fixture**, then restore it. This establishes underlying header geometry, not supported portrait gameplay or removal of the guard. Reviewed desktop, landscape, portrait-underlay and guard images. The header information is readable and separated; no claim about all unrelated portrait panels.

Verification preview: `/private/tmp/chillnight-pr-20261109-162955/s02-hud-qa`, copied from full committed QA tree `e6a6de2da2e3330bbcf92cd9a69346f36d7b30b4`, excluding git/env/cache/dependency state; read-only node_modules symlink reused. **Only `src/style.css` differs** across its 237 tracked runtime/tool/config inputs. Original detached QA source remains unchanged. CSS SHA-256: `da02cdb061e814e51d09e890e366d3e2e5f59b30825e52af86417fb7eee09541`. Preview production build passes; large bundle warning remains. All 17 foreign tracked WIP files in the S02 branch worktree retain their pre-follow-up SHA-256 hashes.

Root's e6a6de2 gameplay checkpoint remains the scope of the actual both-mode solo/co-op controller routes, packet/carrier/reconnect/host-loss, camera, interactions and lifecycle evidence documented at `/private/tmp/chillnight-pr-20261109-162955/s02-final-qa/docs/web-demo/S02-FINAL-QA-e6a6de2.md`. Full routes were not repeated for this CSS-only follow-up. Root can integrate this new S02 head into assembled #28 and perform the targeted layout check; production black panel/WAN/real devices/eight rendered players remain open.

Committed evidence: `s02-evidence/pr-hud-{before,layout,provenance}.json`, `pr-hud-build.txt`, and five bounded `pr-hud-*.png` images (before/after desktop, landscape lantern, portrait underlay and normal rotate guard). Full fixture captures/logs remain under `raw/verification/S02-hud-{before,accepted}/` in the S02 worktree. Updated exact PR allowlist: `tools/s02-owned-paths.txt` (**58 files**). Nothing from the dependency streams was copied into this PR.

## Current review fixes

- **Confirmed P1:** generic transport validation accepts `{t:'st',x:1,z:2}`; previously Game copied missing yaw/pitch then `makeSnap().toFixed()` threw on the host. S02 now checks complete finite bounded coordinates/yaw/pitch/timestamp, known flags/talk types and assigned bike data before mutation. Noise radius/location/hiding index and quest request selectors are checked before AI/quest lookups. Complete genuine/legacy poses remain accepted; new packets carry the round seed and stale tagged rounds are ignored. S03 protocol files were not edited.
- Actual Game regression rejects 20 malformed/stale poses atomically, rejects 12 malformed requests, and runs **20 actual host Game.update frames plus makeSnap** after bad traffic. Valid walking/bike poses, boolean/numeric talk and legacy noise without `spot` work. No GPU/browser/mic.
- Host/join attempts and registered callbacks are tied to their Net instance/generation. A cancelled or superseded operation cannot reopen a lobby, overwrite a new connection, or let a delayed reject kick a new room's peer.
- Resize preserves active cinematic/endcard FOV. A frozen endcard redraws once after resize/post recreation; it does not keep rendering every frame. End/teardown clear the cold gaze overlay.
- Quality changes rebuild post/resolution immediately. Existing scene geometry/material tier remains round-scoped, now explicitly stated in settings; menu background is rebuilt when quality changes outside a round. This avoids pretending that live post settings rebuilt the city.
- `Game.destroy()` now owns character view disposal and is idempotent; main delegates once. **Root's initial normal-replay leak finding was retracted:** main already disposed those views after calling destroy. This is ownership/API hardening, not a claim of a reproduced normal-play leak. Three Game-level party teardown/replay spies assert 21 player-view disposals, three monster/world/street/audio cleanups, no duplicate cleanup and no traversal/disposal of shared FBX/texture handles.

## Validation of this PR revision

| Scope | Run/result |
|---|---|
| Pure S02 / commit-only candidates | `node tools/verify-night1-rules.mjs`, `node tools/s02-packets.mjs`, `node tools/s02-main-lifecycle.mjs` pass. Final archive-of-commit confirmation is recorded in the PR handoff below. Main test executes actual main handlers with DOM/render/transport spies, including known HTML IDs; not WebGL evidence. |
| Provided composite worktree snapshot | `node tools/s02-game-regressions.mjs`, `node tools/s02-quest-logic.mjs` pass; actual Game host frame and cleanup tests use dependency modules copied by root. `npm run build` passes, standard >1,200kB warning remains. Evidence: pr-game-regressions.json, pr-main-lifecycle.json, pr-logic.json, pr-build.txt. |
| Historical E2E below | Prior combined WIP: both modes solo and two connected contexts, active AI and real-controller route; UI/touch; Low/High camera sweeps. These are **not rerun on this PR revision**. The eight-context pass uses position fixtures and disabled render/compile; it does not prove eight real people, rendering, voice/WAN or phone performance. |
| Pending root integration | Reassemble committed S01/S03/S04/S05 dependencies and rerun combined gameplay, malformed-packet browser/room checks, carrier departure/reconnect, quality/resize/endcard/replay, camera/hiding/bike/flashlight and real-network/device acceptance. No GPU-heavy E2E was run alongside S04 this turn. |

## Dependencies / review gate

Draft PR required: S02 alone deliberately does not include S01 map/world, S03 network/package/server, S04 render helpers or S05 content/street modules. A build from this isolated S02 commit alone is not expected to pass before dependencies are assembled. S01 dependency: https://github.com/doandanh-zah/chill-night-danang/pull/23 . S04 dependency: https://github.com/doandanh-zah/chill-night-danang/pull/24 . S05 dependency: https://github.com/doandanh-zah/chill-night-danang/pull/25 . S03 PR URL is pending; root coordinates integration. Root must inspect each exact PR head and ownership diff before any merge/deploy decision. The owner's deployed large black occluder remains unreproduced; this PR does not close that issue.

Exact staged/committed S02 allowlist: `tools/s02-owned-paths.txt`. Other streams' copied WIP remains unstaged and unchanged. Selected evidence is three images plus bounded JSON/text; raw captures, duplicate replays and browser/runtime/env state are excluded.

## Published review handoff

- Draft PR: https://github.com/doandanh-zah/chill-night-danang/pull/26 ; base `codex/unity-port`, head branch `codex/web-demo-s02-review`.
- Implementation commit: `9af05e6e054f5c28094e60d3aa04bc6911498c65`. The following documentation-only commit adds this URL, the commit-only transcript and updated allowlist. Read the exact final head from the PR before integration.
- Exact initial-delivery PR path list: `tools/s02-owned-paths.txt` (48 files before the 58-file HUD follow-up above). It includes source/tests/report plus selected evidence; no other-stream files. All 17 foreign tracked WIP files matched their pre-commit SHA-256 fingerprints after push.
- Rules, packet schemas and actual-main VM lifecycle tests passed from an archive of the implementation commit with no node_modules or dependency WIP: `s02-evidence/pr-commit-only.txt`. Actual Game/quest/build results use the provided composite snapshot, as distinguished above. Historical E2E is not a test of this PR head.
- GitHub readback on the implementation head: draft=true, intended head/base match. Vercel status is **FAILURE**; the status description only says deployment failed, so no log-derived cause is claimed. Preview Comments succeeds; that is not a successful application build. No manual deploy or merge was performed.
- Root next: inspect exact ownership/head for S01 #23, S04 #24, S05 #25 and pending S03; assemble committed dependencies; rebuild and run combined solo/two-context both modes, malformed-packet survival, carrier leave/reconnect/host loss, quality/resize/endcard/replay and camera/hide/bike/flashlight acceptance. Retain the open production black-occluder and real-network/device/voice gates. Eight-context fixture evidence is not eight real people or eight rendered clients.

---

## Historical local integration evidence (before PR worktree)

The report below describes the earlier combined checkout, frozen source and URLs at that time. Its “no commit/push” and “zero source deltas” statements are historical, not claims about the new review commit or current production. The current revision's validation and pending gates are above.

# S02 — Gameplay and central integration

2026-11-09, Asia/Ho_Chi_Minh. Shared checkout; no branch change, commit, push, merge, deployment, asset download or WIP cleanup. Gameplay is implemented. Local gameplay camera checks now pass on the copied clean-viewport/no-bloom S04 candidate. The reported production blocker and real-time performance acceptance remain coordinator/S04-owned and OPEN until their final readback. Do not interpret route/fixture passes as full-demo or production acceptance.

## Đã làm

- Active loop is `prologue → dark → seek → lantern → call → dawn`. Removed wet-bag/house-17/hairpin/ferry-container/shrine quest from active prompts, targets, props, journal and endings. Optional bikes/machines remain.
- Deterministic host-seeded soul, three name choices, three clue kinds/sites, three egg patrols and one river release. Shared mode in `start.mode`, version `gameplay-6-night1`; full snapshots include quest, breath, wake/ownership/seed/mode and street events.
- Prologue walks to VIEW or 75s timeout; failed show 21s with solo Q/click/touch skip, head cutaway and S01's failed fire/LED blackout. Host starts dark; any player reaching cô Ba advances seek.
- Hold 2s for clues, receive hoa đăng at cô Ba, holder-only 2.5s light and name choice. Three accessible name buttons, 1/2/3 keys, auto-open retry after a wrong choice; non-carrier requests rejected. Full clues stay in the scrollable journal, with local Sổ Tên pages.
- Three breaths. Local 13° 3D gaze/LOS/countdown/cold-rim warning; host rechecks seeded position/LOS/range/cooldown. Wrong name costs exactly one breath. Faint/recover at a clear nearby safe stall, refill three, keep carried lantern, park bicycle; no death/elimination. Safe 6m stalls exclude the keeper. Casual: zero lunges; Horror: at most two per player/night. Grace/deadline/speed/gaze ranges follow night1-rules.
- Keeper patrol/chase uses real path/collision, including water/body corridor checks. Egg display follows final actual Unity KeepBack behaviour (display-only backoff target 3.6m, drift 1.6m/s, pushed 5.5m/s); host retains base patrol +4m validation slack. Local view uses the displayed head, not a hidden base point.
- 7s dawn and 8.6s ending card, returned face/ember via S01, 28° dawn cutaway; timeout loss; unique local name-book entries, four-page completion line, storage-error feedback. Solo replay and room return-to-lobby reset controls/visual state.
- Integrated S01 `setNight1State`, S04 bounded framebuffer DPR plus compatible PostFX/cullTiny, S05 VI/EN narrative and host-seeded street life with a separate ambient caption channel. Explicit vendor line x451 from S01's final collision request, rowdy/rest `[450,550]`; decorations use visualHeightAt.
- Integrated S03 service/relay error feedback, mic/deafen/device/playback-retry controls, retained voice lifecycle, final Net reconnect hook with forced snapshot. Removed the competing Game 10s silence kick so Net owns its bounded recovery/departure window. Leaving a lantern carrier drops it for another player.
- Faint/replay/pause/name/journal clear held touch state. Journal releases pointer lock for readable scrolling and blocks movement/gaze while open; the room clock/host authority keep running.

## Checks actually completed

| Check | Actual result / boundary |
|---|---|
| `node tools/verify-night1-rules.mjs` | Pure rules pass: both mode numbers, grace/deadline, 3D gaze/LOS, cooldown/host allowance, breath losses, nearest clear stall, no elimination and jump budget. Not a runtime proof by itself. |
| `node tools/s02-quest-logic.mjs` | Four seeds × both modes: deterministic full event flow, duplicate/stale/range/carrier checks, wrong names, faint lockout, snapshot repair, leaving-carrier recovery, deadlines, real moving/catching AI and safe-stall protection. Final suite adds egg display caps and a 2,000-event bounded transport snapshot check. See `s02-evidence/logic.json`. |
| `DANANG_URL=… node tools/s02-browser.mjs` | Both modes completed actual-controller route through Game.update/LocalPlayer/collision/hold actions, no teleports and no AI freeze. Seed48271; ~1,367m, ~415 simulated seconds; keeper moved ~327m and entered patrol/chase. Zero page errors. Clock accelerated at dt=.05; not a real-time difficulty/FPS test. See `browser.json`, casual/horror end captures. |
| `DANANG_URL=… node tools/s02-coop.mjs` | Two separate full browser contexts, local self-hosted PeerJS, both modes; host played full controller route. Guest seed/soul/clues/patrol/release/mode agree; both reach ending and save same name; guest caught/recovered without elimination. Zero page errors. Explicit no-TURN/empty ICE local fixture, no mic request. Host clock accelerated; snapshots throttled to 15 wall-clock Hz in the TEST ONLY wrapper. See `coop.json`. |
| `S02_PLAYERS=8 S02_MODES=casual S02_FIXTURE=true … node tools/s02-coop.mjs` | **Eight full Game/World contexts pass local authority fixture**: same seeded run, non-carrier name rejected, forced snapshot repairs intentionally corrupted client state, wrong name loses one breath, all eight reach dawn/card/book with seq11 and alive=true, replay returns all eight to lobby. No page errors, guest rejected/backpressure counters zero. Explicit position fixtures and render/compile bypass on all eight; physics/AI/network/DOM remain active. Not eight-player render performance, voice/WAN or eight real controller routes. See `party.json`. |
| Interaction fixture | Initial desktop + touch runs passed gaze threshold/cooldown, exact wrong-name loss, automatic name retry, faint/refill/safe wake/carrier retention, mode jump budgets, timeout, solo replay reset and absence of old active props. The touch test initially asserted map visibility before the 150ms HUD update; corrected to wait for state. Final rerun including actual name-button/keyboard/tap controls passed on desktop/touch, zero page errors. See `interactions.json` for exact last run. |
| Combined `npm run build` | Passed at the recorded checkpoint, 117 modules; bundle ~1,245kB / ~363kB gzip and large-chunk warning. Final combined rebuild passed after the clean PostFX/FOV integration: 116 modules, 1,237.51kB / 361.50kB gzip; warning remains. Build is compilation evidence, not release acceptance. |

Final full-route tests use frozen source at `/tmp/s02-runtime-current` on isolated-cache/HMR-off port5192. Final `source-manifest.json` compares every source file against that tested snapshot: **zero source deltas**. Earlier authority checkpoint manifest is retained separately. Two unsuccessful eight-render attempts are retained as `party-attempt1.json` / `party-attempt2.json`: connection loss on the earlier frozen Net and a Playwright post-click timeout during eight simultaneous scene builds. Neither is counted as passing evidence. The authority-only fixture deliberately isolates gameplay/network from that render load.

## Playtest blocker / chưa chốt

Read `PLAYTEST-BLOCKERS.md`: deployed older build has owner-reported black region while turning, severe lag and excessive glow. Root has not reproduced the turning panel yet; do not invent a cause. S04 owns culling/PostFX fixes and frame-time measurements. S02 owns actual Game camera/overlay/model acceptance.

Completed `tools/s02-camera-sweep.mjs`: Low/High × spawn/river/bridge/flashlight/bike, continuous 360° clockwise and 360° counter-clockwise through LocalPlayer.look, eight retained yaw frames per fixture, no local body/camera-attached model/own-bike glow, normal fade=0 and hiding overlay absent. It uses real main PostFX and explicit positions. It is functional visual QA, **not an FPS benchmark**. Low/High captures and image review are complete on S04's current candidate, with the exact boundary below. Fixed-heading route wins alone do not pass this gate.

S02 final checks are complete: final solo and two-context full routes in both modes, UI/touch fixtures, local Low/High camera sweep, pure logic, build, source manifest and owned-file diff check. S03 and current S04 playtest handoffs have been read. Broader release gates below remain open. S01 owns the S04 160→320m sparse-furniture revision; no S02 edit to world.js. No claim of FPS improvement, public relay readiness, physical-device heat/FPS, intelligible recorded vendor voice, real two-Wi-Fi listening or deployed Night 1. Current active content is VI/EN; Korean is not an implemented UI language in this web stream.

## Changed files owned by S02

`src/main.js`, `src/game.js`, `src/config.js`, `src/quest.js`, `src/monsterAI.js`, `src/quest-props.js`, `src/input.js`, `src/navigation.js`, `src/style.css`, `index.html`; foundation comment/status updates in `src/night1-rules.js` and `tools/verify-night1-rules.mjs`. New `src/web-demo/gameplay/{text,night-view,egg-display}.js`; `tools/s02-*` verification/driver files; this report, `S02-INTEGRATION.md`, selected evidence under `docs/web-demo/s02-evidence/`. Other streams' files/reports and pre-existing WIP are preserved.

## Later integration notes (acceptance still pending)

S03 final report has been read: its local transport/fake-mic eight-context suite passed, while public TURN remains undeployed/unverified. S02's own eight-context authority result is now present and distinct from that voice test. Nearby egg warnings include localized direction captions with a seven-second cooldown. Optional vehicle/wallet and returned-face journal entries resolve full text; no missing `j_bike/j_money/j_face` key is shown. Subtitle pagination clamps against small host-clock repair regressions so a fresh caption cannot briefly render `undefined`.

The coordinator's playtest steering added actual continuous-yaw/direct-vs-post acceptance. S02 stopped GPU-heavy checks during S04's production-revision comparison, then ran its functional checks after that process finished. DEV-only `.post/.renderSettings/.renderScene()` diagnostic hooks are available for matched-state actual Game comparison; no production debug handle is emitted.

Final interaction rerun on isolated port5192 **passed** in casual/desktop and horror/844×390 touch, zero page errors. Actual number key (desktop), name-button click/tap, automatic wrong-name retry, touch map/journal and solo replay pass. Core gaze/faint/budget/deadline assertions all pass. `interactions.json` now contains the completed run rather than the earlier immediate-HUD assertion failure.


## Local camera gate completed

`tools/s02-camera-sweep.mjs` passed Low and High: 10 scene/quality fixtures, each 360 degrees clockwise then 360 counter-clockwise via LocalPlayer.look, with actual main PostFX, plus 80 retained yaw captures. Five High matched-state direct-scene captures are included. All assert zero camera-attached renderable geometry, no local-avatar view, no own-bike glow, fade opacity zero and no hiding mask. No page errors. Explicit position/camera fixtures, not real-time frame timing or physical controller proof.

Inspected both contact sheets and full-size High bike/river images. No opaque camera-space panel or local-body obstruction was observed in these local captures; ordinary dark ground/tree silhouettes remain. Direct and post frames retain matching layout/coverage. This does not independently reproduce the owner-reported production symptom or establish a production fix. Evidence: `camera-sweep.json`, `camera-low.jpg`, `camera-high.jpg`; full PNGs under ignored raw/verification/S02-camera-sweep/.

The sweep/transition audit found an S02 bug: the dawn 28-degree FOV could survive into replay/menu. `Game.begin` and `startAttract` now restore normal 72/85-degree perspective. The final solo route rerun passed both modes again, with replay assertions fov72, breath3, camOverride=false. `browser.json` contains that completed rerun. No AI freeze or teleports; ~1,367m and 415s simulated per mode.


## Final handoff checkpoint

- Final **two-context controller routes passed again in both modes** after clean PostFX, egg-display and FOV/reset integration. ~1,367m host walk, ~415s simulated; active keeper patrol/chase, guest caught/recovered, identical quest/book/end state, all alive, zero page errors/rejected/backpressure. Both contexts return to lobby on replay. `coop.json` is the completed final rerun.
- Final pure-rule/logic suite, `npm run build` and `git diff --check` on S02-owned existing files passed. The final source manifest has zero deltas from the frozen source used by the last solo/co-op checks. Build warning remains; no deploy/publish.
- S04's current priority handoff is read and consumed: clean clamped full viewport, no bloom, 2x High MSAA and new pixel caps. S02's cap import already uses the updated values. The earlier 4x/bloom guidance in historical S04 notes is superseded. S02 does not duplicate S04's frame-time claim.
- **Do not close the owner's large black-occluder issue:** neither S04 nor S02 independently reproduced that specific deployed symptom. The local captures found no camera/local-avatar obstruction and S04 removed the known synthetic border/tape effects. Coordinator retains exact failing-view/production verification and physical-device acceptance.
- S01 still owns the explicit 160→320m sparse-furniture change. No S02 cross-owner edit. Public TURN is undeployed/unverified, real-network/physical-device voice and phone thermals remain open, and the vendor voice is a nonverbal placeholder. These limits do not invalidate the completed local gameplay scope, but prevent a full-demo/release claim.

Stable local Solo preview for review: http://127.0.0.1:5192/ (frozen tested source, HMR off). Shared live dev source also remains on port5189. Internet room buttons intentionally fail closed without a configured relay-backed service; local PeerJS tests used an explicit no-relay fixture and do not imply public connectivity.
