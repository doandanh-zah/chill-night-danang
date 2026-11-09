# Web demo: five separate chats

Owner direction: 2026-11-09, Asia/Ho_Chi_Minh. This chat coordinates; each workstream has its own user-visible Codex chat. Model selection and character look development are paused. Use existing/procedural placeholders.

## Created chats

All five were dispatched to the saved `chill night` local project and observed `active / inProgress` after creation.

| Stream | Chat ID (local host) |
|---|---|
| S01 | `01a1bf4c-fecb-7b31-b3ad-7d2af271ee20` |
| S02 | `01a1bf4d-3917-7e63-8e85-1fe737c76e9d` |
| S03 | `01a1bf4d-6d67-78f0-998c-6aef37594fdb` |
| S04 | `01a1bf4d-9f93-7fb3-ad07-39fc0bf41621` |
| S05 | `01a1bf4d-e41a-7390-a061-313f7e7adb62` |

## Shared objective and source

**Latest release gate:** read `docs/web-demo/PLAYTEST-BLOCKERS.md`. The owner reported black screen-covering geometry while turning, severe lag and excessive glow on production. S04/S02 have been updated; these take priority over adding visual effects. Production currently differs from the local WIP, so verify each build identity.

Ship a playable Vietnam-first web demo: Unity map parity, complete Prologue/Night 1, eight-player internet rooms with microphone support, measured rendering performance, and carefully integrated Vietnamese street life/humour.

Repository: `/Users/doandothanhdanh/Desktop/ZAH_CODE/main_project/backrooms-game`.
Observed starting commit: `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7`, branch `codex/party-scaling` tracking `origin/codex/unity-port`.
Existing WIP: modified `HANDOFF.md`; untracked `docs/UNITY_PARITY_HANDOFF.md`, `docs/unity-parity/`, `realism-upgrade/`, `src/night1-rules.js`, `tools/verify-night1-rules.mjs`. Preserve all of it.

Read `AGENTS.md` if present, `HANDOFF.md`, `docs/UNITY_PARITY_HANDOFF.md`, `docs/unity-parity/STORY_BRIEF.md` and relevant reconstructed C# references before changing code. The latest owner's Vietnam-first direction overrides Korean characters, Korean cultural framing and literal Korean-oriented dialogue in the handoff. Scope remains Prologue + Night 1, not later nights. Keep Vietnamese place names such as sông Hàn.

True Unity source: `/Volumes/UnityEditors/Projects/ChillNightDanang`, reported Unity commit `ce0e0b3` (verify). Disk image: `/Volumes/Extreme SSD/01_Apps/UnityEditors.sparsebundle`; it exists but the Unity volume was not mounted at dispatch. S01 alone may mount it read-only without altering the SSD/image; preserve uncertain data. The reconstructed references may omit final changes; don't present them as verified current Unity source.

## Coordination and file ownership

**2026-11-09 owner update:** the owner explicitly requested continuous coordination, commits, PR creation and review. Commit/push/PR creation is now authorized for each stream's owned files in its assigned isolated worktree. This supersedes the earlier no-publishing rule. Do not merge PRs, deploy production or purchase recurring services. See `docs/web-demo/PR-COORDINATION.md` for the worktrees and review gates.

The original shared checkout is preserved as a WIP checkpoint. Do not switch its branch, reset, stash, run git clean or revert other work. Do not download/model characters. Prepare concrete deployable infrastructure if new service access is needed, and identify actual missing credentials/costs rather than stopping at a proposal.

Each chat owns its report `docs/web-demo/S0N-REPORT.md`, request file `docs/web-demo/S0N-INTEGRATION.md`, new feature directory `src/web-demo/<area>/`, and new tests prefixed with its stream number. Never overwrite another stream's report. Use these files for interface requests and dependencies. Read other reports before integration; do not assume a missing report means its changes are available.

Existing-file ownership:

| Stream | Existing files it may edit |
|---|---|
| S01 Unity map | `src/map-data.js`, `src/geography.js`, `src/city.js`, `src/level.js`, `src/world.js`, `src/landmarks.js`, `src/landmark-data.js`, `src/dragon*.js`, `src/sky*.js`, `src/street-*.js`, `src/building-*.js`, `src/ground-surface.js`, `src/object-placement.js`, map data under `public/assets/data/`, new map-export/verification tooling |
| S02 Gameplay and integration | `src/main.js`, `src/game.js`, `src/quest.js`, `src/quest-sites.js`, `src/quest-props.js`, `src/monsterAI.js`, `src/apparitions.js`, `src/player.js`, `src/bike.js`, `src/drops.js`, `src/navigation.js`, `src/opening*`, `src/input.js`, `src/style.css`, `index.html`, `src/night1-rules.js`, `tools/verify-night1-rules.mjs`, `src/config.js` |
| S03 Internet and voice | `src/net.js`, `src/voice.js`, `src/interp.js`, new `server/` or `infra/` files, `package.json` and lockfile, networking-specific deployment/config/test files |
| S04 Rendering | `src/culling.js`, `src/postfx.js`, new rendering modules, profiling/benchmark tooling |
| S05 Vietnam street life and humour | `src/i18n.js`, `src/frontages.js`, `src/textures.js`, `src/park-props.js`, `src/audio.js`, new Vietnam street event/prop/audio/story modules and asset-provenance files |

S02 owns the central runtime integration points (`main.js`, `game.js`, `config.js`). Other streams provide compatible modules and a concrete integration request with API, call sites, version impacts, teardown, tests and timing. For `world.js` changes, S01 is the owner; communicate through integration request files rather than editing it concurrently. Existing public methods must remain compatible until the owner integrates a documented replacement. When changing a contract, record it before depending on it.

S02 should actively integrate ready S01/S03/S04/S05 work, resolve interface mismatches and run the combined flow. It must not replace their implementations or invent readiness. If a stream completes before an integration request is available, leave exact instructions and the implemented code for the integration owner; do not claim final demo completion.

## S01 — Unity map parity

Compare the actual Unity map/layout/assets with the current web source. Web-to-Unity export history does not prove current parity. Port Unity map changes back to web, including spawn/view/stalls, walkable/collision space, quest site reachability, bridge surface ordering, lighting/blackout/dawn hooks and removed old-story props. Verify coordinate conventions `(x,y,-z)` in Unity vs web `(x,z)`. Keep collision and visuals consistent. Deliver a concrete map-difference inventory, implemented parity, reference/version evidence and route checks; clearly list anything unavailable in the actual Unity volume.

## S02 — Complete, playable gameplay

Implement the Prologue/Night 1 loop from the Unity handoff: `prologue -> dark -> seek -> lantern -> call -> dawn`; two fear modes; 3 breaths; faint/recover at safe stalls rather than elimination; clues, lantern ownership, naming, timeout/endings, local name-book persistence. The old wet bag/house/hairpin/ferry quest should not remain in the active flow. Reuse and validate `night1-rules.js` where appropriate. Integrate Vietnam-first dialogue/data from S05. Implement clear objectives, interaction feedback, solo/co-op consistency, touch/keyboard states, retry/replay/late-join/disconnect handling. Keep external traffic and media permissions out of tests unless deliberately configured. Prove a full round in both modes solo and at least two connected contexts, then eight-player regression with S03. Fixtures must be labelled; frozen AI does not demonstrate difficulty.

## S03 — Eight players across different networks, with mic

Audit the current PeerJS data star and voice full mesh. Implement reliable room admission (max 8), compatibility checks, join/leave/rejoin timeouts, bounded messages, room cleanup, connection diagnostics, mute/deafen/device/permission/autoplay recovery and voice teardown. Inspect existing hosting before selecting infrastructure. Provide signaling plus an authenticated TURN fallback with short-lived credentials and TURN UDP/TCP/TLS where needed; keep relay credentials off the static bundle. Evaluate SFU vs existing media mesh using actual bandwidth/resource measurements for 8 users; do not swap technology without documenting the integration and hosting implications. Deliver runnable deployment configuration and readiness/error handling, not just environment variable names. Test eight separate contexts and a forced-relay scenario if infrastructure is available. Record remaining real-device/different-Wi-Fi listening tests explicitly; do not guarantee them from a single-host simulation.

## S04 — Measured rendering performance

Profile representative routes and scenes first. Implement conservative frustum culling, spatial chunks, distance/LOD and update budgets where useful, reusing Three.js culling rather than redundant per-frame work. Prevent giant instanced bounds from defeating culling. Add occlusion only if demonstrated beneficial and conservative. Offscreen physics, multiplayer authority and NPC progression must continue; their render work can be culled. Budget shadows, transparency, lights, post effects, memory and quality/DPR. Provide before/after frame-time/draw-call/triangle/memory measurements on the same seed, camera path and settings. Include pop-in, moving entities, resize and low-quality regressions. Desktop browser results are not phone performance evidence.

## S05 — Vietnam-first street life and humour

Own a coherent Vietnam-first narrative/dialogue dataset for Night 1; replace the Korean-specific backstories/food/visual references while retaining stable internal IDs where required for compatibility. Coordinate quest keys/choices with S02 before relying on them. Build street events that feel inhabited: a passing bánh-bao seller/cart with positional call and readable captions, familiar stalls/plastic stools/scooters and a few context-dependent comic encounters. Include a satirical rowdy-youth vignette (the owner's phóng-lợn example) as a fictional background prop/behaviour scene with a comic consequence, not a new combat system; keep the existing PG-13, no-gore direction. No real shop brands, identifiable targets or war material. Put humour in timing, animation, sound and co-op interactions rather than constant meme text. Preserve a credible horror rhythm, safe stalls and clear routes. Events shared by the room must be host-seeded/authoritative. Implement modules with spawn/update/snapshot/dispose contracts, subtitles, cooldowns, low-end budgets and asset provenance. Keep art placeholders until models are chosen. Show runnable previews and a short content/rhythm rationale, then hand exact integration calls to S01/S02.

## Evidence and completion

Each report must state changed files, implemented behaviour, checks actually run and results, limits, integration dependencies and next actions. No task may claim the entire demo is finished from its isolated checks. A final release requires the combined map/gameplay/network/render/culture flow and honest live-network/device evidence.
