# S05 contract — vietnam-street-v1 (implemented and verified locally)

Owner: S05. Other streams: do not edit `src/web-demo/vietnam/` or S05-owned existing files.

Stable Night 1 IDs remain `hanh`, `loc`, `sunja`, `donghyun`; the last two are compatibility keys only, displayed as Nguyễn Thị Sương / Phạm Minh Đông. `saja_*` retains its API keys but displays a fictional Vietnamese Người giữ sổ số 15, wearing a dark cloth shirt and soft cloth hat (no gat/hanbok). Smooth-faced silhouettes are explicitly game fiction, not a claim about Vietnamese folklore.

S02: consume `NIGHT1_STRINGS` and `VONGS` from `src/web-demo/vietnam/content.js`; S05 merges vi/en Night 1 strings into `i18n.js`. Do not import reconstructed `night1-strings.json` over it. Exact hooks and verified test boundaries follow below. No main/game/world edits by S05.

Runtime implemented: `createVietnamStreetLife({scene, seed, isHost, anchors, heightAt, audio, onEvent, onCaption})`; `.spawn(context)`, `.update(context)`, `.snapshot()`, `.restore(snapshot)`, `.applyEvent(event)`, `.dispose()`. Context uses synchronized round seconds `now`, quest `stage`, latest authoritative `players:[{id,x,z,fainted?,escaped?}]`, local `listener:{x,z}`, and gates `showActive/chaseActive/captionsBusy`. Never feed wall-clock time or interpolated players into host checks. `scene` is a THREE.Scene/Group. `audio` is existing AudioEngine with the implemented `.streetCue()` method; it is optional. `language: () => getLang()` is optional (defaults vi).

## S02 exact hooks

```js
import { createVietnamStreetLife, STREET_VERSION } from './web-demo/vietnam/index.js';
// after world + audio + round seed exist:
this.streetLife = createVietnamStreetLife({
  scene: this.scene, seed: this.level.seed, isHost: this.isHost,
  heightAt: (x,z) => this.level.visualHeightAt?.(x,z) ?? this.level.heightAt(x,z),
  audio: this.audio, language: () => getLang(),
  onEvent: ev => { /* HOST: broadcast {t:'street', ev}; never accept street ev from a guest */ },
  onCaption: cap => { /* own a separate ambient caption channel; cap===null clears only it */ },
});
this.streetLife.spawn({now: this.elapsed, stage: this.quest.stage});
// each simulation/render update, after quest stage/camera/host actor positions:
this.streetLife.update({
  now: this.elapsed, stage: this.quest.stage,
  players: authoritativeActors, // host latest x/z, max 8; clients can pass []
  listener: this.me, // x,z; no listeners = no ambient caption/audio
  showActive: this.quest.showAt >= 0 && this.elapsed-this.quest.showAt < 21,
  chaseActive: realLocalOrRoomChase,
  captionsBusy: narrativeSubtitleIsActive,
});
// HOST snapshot: add {street: this.streetLife.snapshot()} to existing snap.
// CLIENT authoritative snap: this.streetLife.restore(s.street).
// CLIENT host-only street message: this.streetLife.applyEvent(m.ev).
// Game.dispose/replay: this.streetLife.dispose(); this.streetLife=null;
```

Map field names above are illustrative adapters: use existing Game properties, not those names blindly. Do not add callbacks inside S05 files. `STREET_VERSION` must be part of room compatibility or carried by the new gameplay version. Packet event `{version,seed,seq,kind,state}` is bounded, contains complete state so dropped events repair without replay. Only trusted host messages may call `.restore/.applyEvent`; validation is structural, not cryptographic authority. Check byte size before restore at the Net boundary.

`onCaption` receives `{key,text,position:[x,z],until,eventId}` with ≤112 chars per street cue. Journal/narrative text is full length; export `subtitlePages(text,112)` for the Night 1 cinematic/subtitle channel. UI may add direction/distance from `position`. `onCaption(null)` must not erase a quest line. No DOM changes are performed by runtime. Existing VI/EN `t()` now resolves all 110 Night 1 keys; no raw keys should be shown. Runtime supports `quality:'low'|'high'`, `reducedMotion:boolean`; keep `includeStreetFurniture:false` and `previewActors:false` in the game (defaults) to avoid duplicating S01 stools/scooters or real player avatars.

`VONGS` rows: `{id,name,food,occupation}`. Full strings are `NIGHT1_STRINGS[lang]['vong_'+id]`, `vwho_...`, `clue_<id>_<name|memory|food>`, `face_<id>`. Stable IDs and 110 original key names are preserved. Old saved `sunja/donghyun` name-book entries now resolve to Vietnamese fictional identities.

## S01 placement and visual request

No second safe-cart module is added. Existing S01 awning/lantern/stools remain authoritative. Default anchors: vendor `[[451,560],[451,584],[451,608]]`; rowdy `[450,550]`; rest `[450,550]`. This default now matches the final S01/S02 correction (x454 clipped the final map). Checked in the frozen combined snapshot using `generateLevel(48271)`: 582 swept samples (including shared segment endpoints) at 0.25m longitudinal spacing and x offsets ±0.8m, `solidAt + collide(.2)` produced 0 collisions. Both event anchors are non-solid at ground height 0. These are staged fiction, not measured street placements. Keep the 6m safe bubble unchanged; NPCs never attack/collide or modify quest/breath/wallet. If S01 moves safe stall 0, supply `anchors` after validating a 1.6m-wide cart path and clearance for three actors. Rowdy cord is a procedural prop at local z=-1.5 under the existing awning; confirm alignment with the final awning visual. No world.js edit required from S05.

## Behaviour and cadence

Vendor: one 40-second pass in prologue, or a missed-prologue fallback in quiet seek after ≥12s; never both. Prologue direction is seed-derived; seek direction starts at the host-selected nearest endpoint with a seed tie-breaker. A later dawn hook exists for future free roam, with two captions. Rowdy: one 17-second vignette in seek, earliest 22 seconds after stage entry and within 20m of an actor. Co-op rest: two unique actors within 2.8m of safe stools continuously for 4 seconds, earliest 12 seconds into seek, one 10-second beat. Global cooldown 80–120 seconds after finish/cancel; one active event; no real-time calendar gating. Show/chase/narrative caption/dark/lantern/call immediately cancel ambient events, leaving no delayed timers. Safe boundaries/AI continue offscreen; only presentation culls. Late join computes current pose and shows current caption without replaying missed audio.

## Commands

`node src/web-demo/vietnam/S05-verify.mjs` — 2,110 checks pass (content, deterministic scheduler, snapshots, stage gates, co-op dwell/cooldown). `node src/web-demo/vietnam/S05-verify-map.mjs` — 582 swept route samples pass. `node src/web-demo/vietnam/S05-runtime.mjs` — 98 Node-only presentation/teardown checks, no GPU. `node src/web-demo/vietnam/S05-i18n.mjs` — 452 actual i18n lookups/cultural checks, no GPU. Browser harness covers desktop/touch captions, lifecycle and OfflineAudioContext; its earlier results are historical and it was not rerun during S04 benchmarking. `npm run dev -- --port 5196 --strictPort`, open `/src/web-demo/vietnam/preview.html`. Preview runs the real module with local scene anchors and labelled proxy players; no claim of multiplayer integration. `npx vite build --config src/web-demo/vietnam/preview.vite.config.js` builds a standalone preview under ignored `raw/verification/S05-preview-build/` without changing package.json or other streams' build configuration.

Readback: S02 has already imported S05 content/runtime and added street event, snapshot, caption and teardown hooks in the shared checkout. Final packet filtering/round/room verification remains with S02/S03. S05 does not assert that integration is fully tested from source inspection. Prefer `level.visualHeightAt` over `heightAt` for raised paving. Default furniture/proxy flags are off. Frequent snapshots with the same active ID preserve playing audio and cue position; changed/cancelled events clear ambient presentation. Audio is optional and currently a cadenced nonverbal placeholder; the exact spoken words are subtitles until recorded voice is selected.


## PR handoff boundary — 2026-11-09

Authorized branch: `codex/web-demo-s05-review`, base `codex/unity-port` at `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7`. Only S05 paths are committed. S01 map and S02 gameplay integration remain separate dependencies; merge together through the coordinator's integration branch, never ship this content change into the retired quest by itself. The frozen worktree also contains other streams' uncommitted snapshot files, explicitly excluded from the S05 commit.

The S05 default route is x451; caller overrides at x451 continue to work. Rowdy/rest remain 450,550. New snapshot checks reject omitted/non-object active state, expired active events, mismatched stage and future stage/dwell timestamps. Changing language updates text without restarting audio; snapshot repair never replays an already-started cue, including the first 50ms boundary. Wire/save IDs and `vietnam-street-v1` payload shape are unchanged.

Timing review: initial S02 narrative caption occupies 20s and suppresses street starts; walking straight to the show may skip the prologue vendor, so a quiet-seek fallback is now implemented. Do not delay or block the quest to force comedy. The director supports a dawn pass only after 12s plus cooldown; current S02 ends at 8.6s of dawn, so that pass is not visible in this demo. It is an unused free-roam hook, not a verified demo scene. Root should check natural-route ambient visibility and caption/chase gates in the combined playtest.

Current review evidence is small JSON under `docs/web-demo/S05-evidence/`. Content/events, real i18n lookup, Node-only presentation/disposal and standalone preview compilation can run from the S05-only commit. Map sweep requires S01's `level.night1` layout. It passed on the frozen aggregate snapshot, not on the standalone legacy-map base. No GPU benchmark, real-device or WAN audio check was run in this PR pass.


Fallback integration adds no new hook or message kind: the existing `bao` event carries `stage:'seek'` and the host-selected full route. `counts.bao===0`, ≥12s since seek entry, near-route actor, no pending pair-rest and the existing global gate/cooldown are required. Cue keys are `bao_seek` / `bao_seek_reply`; stable Night 1/protocol IDs are untouched. Intentional skip/cancel does not retrigger the vendor. Node timeline tests verify the actual presentation module produces a near-field cue, as well as no rowdy overlap and rowdy availability after cooldown.


### Fresh-event latency regression fixed in PR review

Root reproduced a missing first cue for a guest receiving a fresh rowdy start 120ms late. Fresh authoritative start events now have a bounded 300ms grace for cue zero, matching the existing audio catch-up bound. Snapshot restoration remains silent even within that grace; entering audible range after a missed cue does not replay it. An accepted newer start explicitly clears an older snapshot's silent-join flag. Language changes only refresh text.

The Node runtime harness now passes 98 checks, including: fresh applyEvent at 120ms → exactly one cue; 500ms stale start → zero; snapshot at 120ms → zero; out-of-range then return → zero; language toggles → no duplicate; and a fresh 120ms rest/stool cue following an older snapshot → one. No Game/server changes or GPU tests were needed. PR remains draft for combined integration.
