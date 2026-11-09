# S05 — Vietnam-first content and street life

2026-11-09. S05 review prepared in its assigned isolated worktree, branch `codex/web-demo-s05-review`, from base `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7`. The owner has now authorized scoped commit/push/PR. No original-checkout edits, merge, production deployment, asset download, package install or WIP cleanup in this pass. Combined demo/release verification remains coordinator-owned.

## Delivered

- 110 Night 1 keys in each active VI/EN language, loaded by `i18n.js` and consumed by S02's gameplay text adapter. Four Vietnamese fictional identities: Trần Thị Hạnh, Lê Văn Lộc, Nguyễn Thị Sương, Phạm Minh Đông. Stable internal IDs `hanh/loc/sunja/donghyun` remain compatible with quest choices and local name-books. Full name/memory/food clues, returned-face beats, objectives, journal, endings and how-to are present. The keeper is a fictional dark-cloth ledger keeper, not Korean cultural styling. Smooth-faced silhouettes are expressly fictional.
- Host-seeded, bounded street-event director with spawn/update/snapshot/restore/applyEvent/dispose; one active event; duplicate/stale/malformed/oversized snapshot rejection; latest host state repairs dropped events. No client scheduling. No real-clock/calendar dependence.
- Passing bánh-bao cart/seller: 48m route over 40 seconds, seed-derived direction, positional moving audio handle and timed captions. Optional prologue pass with one quiet-seek fallback if it was missed; dawn free-roam hook exists but current S02 ends before it can run. Two-caption cadence leaves actual quiet between calls.
- One rowdy-youth vignette: pose with conspicuously cloth-capped props, snag the awning cord, freeze, get told to stack stools, then carry/stack stools in staggered beats. 17 seconds, seek-only, near safe stall, once per round. No combat/damage/equipment system.
- One co-op rest beat: two distinct actors stay within 2.8m of existing safe stools for four seconds. Short shared exchange, no rewards or forced camera/input. Preview uses labelled proxy actors; runtime leaves real player avatars and S01 stools alone.
- Generic fictional Vietnamese storefront names, deterministic per building; no real business branding from OSM is displayed by the frontage sign atlas. No map/landmark geometry is changed.

## Changed files

Existing owned files: `src/i18n.js`, `src/frontages.js`, `src/audio.js`. Unneeded `textures.js`/`park-props.js` were left untouched. New owned directory `src/web-demo/vietnam/`: `events.js`, `view.js`, `index.js`, `content.js`, `night1-base.json`, `signage.js`, preview HTML/CSS/JS/config, asset provenance, and five `S05-*` verification scripts. Handoff: this report and `S05-INTEGRATION.md`. No S05 edits or staged files in main.js/game.js/world.js/config.js/package.json. Selected fresh JSON evidence is under `docs/web-demo/S05-evidence/`; no screenshot dump is committed.

## Run and review

To run from this worktree, use `npm run dev -- --port 5198 --strictPort` and open `/src/web-demo/vietnam/preview.html`. The earlier localhost:5196 preview belonged to the initial implementation checkout; it is not evidence of this PR head. Open it, select each of the three numbered beats, wait for its contextual start, toggle sound/language/quality, or trigger blackout. Bun pass starts after 4–8 seconds; rowdy after 22 seconds; two-player rest after 16 seconds in its fixture. The preview is an isolated procedural set using the production module, not proof that the entire city/quest/network flow is finished.

Build separately with `npx vite build --config src/web-demo/vietnam/preview.vite.config.js`. Output: ignored `raw/verification/S05-preview-build/`; serve with the same config using `vite preview`. Built HTML was served locally (HTTP 200), rendered the bun cue, and produced zero page errors. No deployment was performed.

Earlier implementation evidence lived in ignored `raw/verification/S05/` in the original checkout. It was not copied into or regenerated in this worktree. Fresh PR evidence consists of the small JSON files in `docs/web-demo/S05-evidence/`. No GPU/browser benchmark was run alongside S04.

## Checks actually run

| Check | Result and boundary |
|---|---|
| `node src/web-demo/vietnam/S05-verify.mjs` | **2,110 assertions pass** across 5 seeds; host/client state, late join pose, stale/duplicate/bad/oversized packets, backward clock, gates, cooldown, pair validation, 110 keys/language, same interpolation variables, stable names, 112-character subtitle pages. In-process deterministic tests, not internet rooms. |
| `node src/web-demo/vietnam/S05-verify-map.mjs` | **582 swept samples pass**, width 1.6m, 0.25m step, frozen combined snapshot including S01 map, seed 48271; no solid/collision response. Rowdy/rest footprints clear, inside the existing 6m safe radius. Initial candidate route/anchor failed, and was replaced before handoff. |
| Earlier `S05-browser.mjs` run (historical, not PR rerun) | Desktop 1280×900 and touch 390×844, low/high/reduced-motion/mute/language/blackout/captions; zero page errors, no horizontal overflow, all button heights ≥44px. Synthetic host/client replication fixture agrees on moving pose/cancellation. Repeated snapshots preserve current audio; dispose stops it. Not PeerJS/real devices. |
| Earlier Audio OfflineAudioContext (historical, not PR rerun) | Positional left/right energy swaps correctly; peak ~0.0135 at test settings; master mute and ambient mute are exact silence; sources are removed after ending. This proves rendering/routing, not perceived voice authenticity or real headphone quality. |
| Earlier browser 12 replay/dispose cycles (historical) | Scene children return to zero; renderer geometry baseline stays 16, peak 30 in every cycle (baseline includes unrelated preview scene). Event-only sample maximum 13 calls / 756 triangles; offscreen 0 calls, state still finishes. |
| Earlier main `npm run build` (historical) | Passed against then-current shared checkout, 117 modules; large-bundle warning remains. Other streams continue editing that checkout, so this is a time-bounded combined compilation check, not final release approval. |
| Earlier standalone production preview build | Passed; ~588kB JS / ~151kB gzip including Three.js; standard >500kB chunk warning. Not a production-page performance claim. |
| `git diff --check` on three owned existing files | Passed. |

## Rhythm and budgets

The bun call establishes an ordinary inhabited street before the failure. Blackout removes that familiar voice; quest captions, show, chase, dark/lantern/call cancel ambient events immediately. A brief embarrassed-stool scene offers relief only near a safe stall and at least 22 seconds into seek. Co-op rest rewards companionship with a line, not a gameplay advantage. Finish/cancel imposes an 80–120-second global cooldown. This keeps humour occasional and lets naming/dawn retain emotional weight.

Runtime limits: 1 active event, ≤3 procedural NPCs, ≤18 event draw calls, 0 dynamic lights, 0 shadows, ≤2 short audio handles, caption/audio range 22m, render radius 42m low / 75m high, ≤2,400-byte snapshots (normal start ~273 bytes). Assemblies use merged vertex colours; no skinned model, particle system, animation mixer, asynchronous timer or network asset load. Offscreen presentation culls while host events still finish. Standalone preview totals (including its set) were 25 draw calls/1,044 triangles for the vendor and 33/1,392 for the early rowdy beat; these are not whole-city FPS metrics.

## Integration and remaining boundaries

S02 has visibly imported the content and module in the shared checkout, constructed `this.street`, added event/snapshot/teardown hooks and a separate street caption DOM channel. This was read back from source, not claimed as completed end-to-end gameplay/network testing. Exact calls, payload shape, teardown and placement are in `S05-INTEGRATION.md`.

Remaining: S02/S03 must verify street packets through their final host-only event/snapshot filter and in the combined room tests. S01 should visually confirm the short prop cord under its final awning; keep furniture/proxy-player preview flags off. Use `level.visualHeightAt(x,z)` when grounding decorations on raised paving. New vendor voice is a cadenced nonverbal synthesis placeholder; an actual Vietnamese recording/approved audio asset is still needed for intelligible voiced words. Final character models remain deliberately unselected. No real-phone thermal/FPS check, human listening session, separate-network test or full Night 1 round was performed by S05. Those remain accurately separate from these checks.


## PR-pass fixes and fresh validation

- Corrected module defaults to vendor x451 (all three waypoints), matching the final S01/S02 integration. The earlier x454 route clipped two samples after S01 finished its map; defaults are now deeply frozen and the map/runtime tests guard against a regression. Rowdy/rest remain 450,550.
- Fixed duplicate cue audio when changing language within 50ms of a fresh cue. A snapshot joining exactly at cue zero or just after the vendor boundary now shows captions without replaying past audio. Ordinary cue crossings still play on both peers, and frequent same-event snapshots preserve audio.
- Tightened snapshot repair: active must be explicitly null or an event; no future stage/dwell timestamp, expired active event or mismatched event stage is accepted. Stable protocol IDs and payload version stay compatible.
- Removed the remaining “ma trứng / egg ghosts” label in active Cô Ba journal copy; it consistently refers to fictional pale silhouettes. All 110 active VI/EN keys and street cues are checked.
- Fresh tests: content/events **2,110** assertions; actual `i18n.js` **452** checks; Node-only presentation/geometry-disposal **98** checks; x451 map **582** samples. The Node presentation test uses real Three.js geometry plus fake audio handles and in-process host/guest fixtures, with **no GPU, audio device, microphone, network room or claimed audible listening**.

## Source and dependency boundary for root review

S05's own commit supplies i18n/frontages/audio and `src/web-demo/vietnam/` plus these two reports and selected JSON evidence. It depends on S01 for the final Night 1 map/awning and on S02 for active quest integration, host-only message routing, caption channels and disposal call sites. S03 owns the transport validation and room tests. The module and standalone preview can compile against the baseline dependencies, but merging S05 alone into the old quest would show new instructions over old gameplay; keep the PR draft pending coordinated integration.

Root must still verify exact PR head/path ownership, x451 route under the final map, natural-route vendor visibility (missed prologue now has a quiet-seek fallback), shared cancellation during chase/narrative, and the actual network snapshot/event path. Dawn's optional vendor hook waits ≥12s and is not visible before the current 8.6s ending. No production rendering blocker is declared fixed by S05, and no real voiced bánh-bao call is claimed.


## Missed-prologue fallback requested during root review

If the intro caption/show gates suppress the prologue vendor, the same 40s cart pass becomes eligible ≥12s into a quiet seek window when an authoritative actor is near its route. It still obeys all global narration/show/chase gates, single-event budget and cooldown. An arming co-op rest beat has priority. The host selects the closest endpoint (seed tie-breaker) and sends the complete route, so guests never choose directions independently. New seek-specific lines acknowledge the blackout instead of promising a show that has already failed.

The vendor remains optional: distant players or a chase can skip/cancel it, and an interrupted pass is never forced to replay. A completed prologue pass does not repeat in seek. Rowdy remains available after the vendor's cooldown; no overlapping events or quest delay are introduced. New regressions cover the game-shaped intro→show→dark→Cô Ba caption→quiet seek timeline for three seeds, equal peer poses, both endpoint approaches, all suppression gates, no duplication/overlap and deliberate skipping. The real presentation module emits its near-field audio handle and seek caption on that timeline in the Node fixture. No new models/audio recordings are used.


### Fresh-event latency regression fixed in PR review

Root reproduced a missing first cue for a guest receiving a fresh rowdy start 120ms late. Fresh authoritative start events now have a bounded 300ms grace for cue zero, matching the existing audio catch-up bound. Snapshot restoration remains silent even within that grace; entering audible range after a missed cue does not replay it. An accepted newer start explicitly clears an older snapshot's silent-join flag. Language changes only refresh text.

The Node runtime harness now passes 98 checks, including: fresh applyEvent at 120ms → exactly one cue; 500ms stale start → zero; snapshot at 120ms → zero; out-of-range then return → zero; language toggles → no duplicate; and a fresh 120ms rest/stool cue following an older snapshot → one. No Game/server changes or GPU tests were needed. PR remains draft for combined integration.
