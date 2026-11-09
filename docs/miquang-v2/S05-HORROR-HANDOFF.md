# S05 reactive horror audio — 10 November 2026

Base audited exactly: `2fb660908656b07246a8d1008ce54080c6fa91ce`. Worktree `/private/tmp/chillnight-miquang-v2-20261110/s05-horror`, branch `codex/miquang-v2-s05-horror`. Ownership: audio namespace and this S05 handoff/evidence only. No main/Game/AI/network/voice edits, GPU or application-browser session. Approved vendor A remains byte-identical and enabled.

## Why public8df could show a ghost without music or a capture sting

At the exact base, main creates/installs createMiquangAudio after audio.load. AudioEngine delegates setTension to adapter.update({pursuit}); the V2 path suppresses old heartbeat, old chase score and other old loops. Adapter start creates only wind/river. Its chase reaction is moan1 at gain0.13, duration1.6s, no more than once12s. There is no V2 horror score.

Game.onLifePresentation (base game.js102) calls failure for every team-life decrease, including non-ghost reasons. Adapter.event maps both failure and jumpscare to breath; both share the breath cooldown12s, volume0.13, slow0.25s attack and1.6s duration. This is a small moan, not a capture sting. Native baseline reproduction accepted failure at4s but rejected fresh jumpscare at4.3s. No state or audio gain assertion alone can establish what the user heard.

Main.onRoundEnd (base main.js738–740) stops ambience first, then sends failure/escape with ID round-end:${roundId}:..., outside the required ${roundId}: prefix and after running=false. That event is rejected. A real capture dispatched just before that unconditional stop also loses most of its tail. Master defaults0.8, ambience0.6, SFX0.65; no graph evidence indicates a general mute. Foreground handling suspends/resumes the AudioContext; this patch does not bypass it or touch RTC.

## Implemented audio behavior

- Original sparse48s score: slowly bowed low dyads over existing field wind, occasional uneven wood/metal foley. Generated harmonics are sound design, not a claimed recording of strings or a borrowed melody. Fundamentals above90Hz avoid relying solely on sub-bass. The score shares the wind ambience source, so ambient slots remain2.
- Local near/chase uses one16s uneven bowed layer, smoothly changing0.10/0.32 gain. It goes to SFX through a separate horror bus, remains present with ambience slider0 and during dialog/speaking. Calm stops this layer in120ms. No metronomic heartbeat or new wall-clock timer.
- Explicit capture (jumpscare alias) builds a short real scream/contact/breath sting from shipped CC0 sources, centered and dry so teleporting the victim cannot distance-attenuate it. Separate0.75s burst limit and round-scoped stable-ID dedupe; priority4 can evict a lower one-shot under saturation. It briefly dips only the chase layer to25%, then restores it. No duck/master gain boost.
- Generic failure now uses a non-vocal contact cue, separate from capture and breath. It does not pretend that overpricing/convoy loss was a ghost capture.
- Same8-source bound:2 ambience,2 kitchen,4 shared one-shots including chase. Master mute and lifecycle remain effective; voice bus untouched. Capture count/state/readiness are diagnostic. horror:false explicitly disables this score/sting preparation for isolated fixtures.
- No asset bytes changed/downloaded. HORROR-SOURCES.json records shipped hashes, edits and existing CC0 source mapping; audio/CREDITS.md adds attribution/original composition. Vendor A keeps its separate custom publisher permission, not CC0.

## Required root/S02 bindings before claiming actual gameplay fixed

```js
// Use the actual local ghost state/distance/target, including hidden/grace/recovery.
// Do not set chase merely because some distant teammate is being chased.
atmosphere.update({threat: localThreat}); // 'calm' | 'near' | 'chase'
// Keep existing speaking/interaction/kitchen/ghostPosition updates.
```

The explicit local threat binding takes precedence over later legacy setTension(..., globalChase) calls until a new round. Repeated old calls cannot start/stop a new chase source every frame. Without the new binding, the old pursuit boolean remains a compatibility fallback, and can still be global.

```js
// REPLACE the old generic failure call, only after an accepted authority event.
// Exactly3 shared lives make authoritative remaining(0..2) a unique, bounded
// per-round loss slot; even a96-character roundId stays within audio's160 cap.
const id = `${roundId}:life:${lifeEvent.remaining}`;
audio.event(lifeEvent.reason === 'ghost_capture' ? 'capture' : 'failure', {id});
// Re-delivery of the same stable ID is silent. Do not emit both generic failure
// and capture for the same loss. If two code paths use capture/jumpscare, same ID.
```

Keep the same ID if both paths observe the same accepted loss; do not append an unbounded canonical eventId containing another roundId. Replace the old failure call instead of adding capture after it, because the first accepted event consumes its stable ID.

The base snapshot contains teamLives but does **not** carry the accepted life cause/actor/event metadata. Host GameAuthority.notifications contains team_life_lost with eventId/reason/actorId; onLifePresentation(snapshot) does not consume it, and guests cannot infer ghost_capture solely from a life decrement. Root/S02/S03 must decide how to carry the actual cause/presentation safely; this audio delivery does not modify the wire schema or fabricate the cause. A team notification is distinct from a local victim's close capture performance.

```js
// At final loss, after dispatching the accepted capture above:
audio.atmosphere.stop({preserveCapture:true});
// Replace the unconditional audio.stopAmbience call on that path; calling it
// afterward would invoke stop() again and cut the preserved tail.
// New event scheduling stops immediately; current capture self-releases<=1.81s.
// Use ordinary stop()/dispose() on quit/replay/background session destruction.
```

Do not send a fresh failure after stop at round-end. At a real capture start, align the visual capture/reveal to the same accepted event; the audio cannot create the missing animation binding. When backgrounded, keep existing AudioContext suspend and reject new online playback. Do not auto-resume from this adapter.

Boot order stays audio.load then atmosphere.prepare: fscream2/metalhit/creak1/moan1 are already loaded by the actual engine. Check diagnostics().captureHasScream; false means the shipped scream failed to load before preparation, not full capture readiness.

## Actual checks and remaining boundary

`node src/miquang/audio/verification/S05-horror-test.mjs /tmp/s05-horror` renders the actual AudioEngine limiter/buses and V2 adapter with loaded shipped MP3s at representative0.8/0.6/0.65 gains. Chromium OfflineAudioContext only, --disable-gpu/--disable-software-rasterizer. State and event inputs are synthetic; no application browser slot or Game/AI/capture-wire proof is claimed.

Evidence in S05-evidence/horror-20261110/:

- before-2fb-audit.json: actual pre-fix delegation/cooldown/after-stop rejection; source exactly2fb. after-offline.json: default calm RMS0.00776, chase0.03792 (~4.9x); these are different timed excerpts, not a subjective loudness/fear test. With ambience0, capture RMS0.0620/chase0.01067. Speaking/dialog critical-warning PCM difference0, master mute peak0.
- Actual default mix peak0.3011; saturated coincident kitchen/vendor/convoy/capture peak0.1972 **before** the limiter, max8 sources. Stop/dispose tail RMS0. Independent breath/failure cooldown, capture alias dedupe, burst limit, stale round, replay, explicit-local-over-global no-churn, terminal capture tail and suspended online scheduling checks pass.
- vendor-regression.json: same approvedA SHA,10s one-shot,40% vendor duck, native panner/master/view stop/reset, voice-bus sample difference0. Existing view/cue timing CPU checks and standalone Vite build pass. The existing S05-offline-test.mjs entry point now includes this entire horror suite automatically, so Root PR33 committed-source CI will exercise it without a workflow edit; it also emits S05-horror-lifecycle.wav. No backup/rejected vendor recording is bundled.
- Runner has55s watchdog and guaranteed cleanup; callback failures always resume suspended render before propagating. --audit reproduces the baseline only when run on the base source; after patch it audits changed behavior and must not be relabelled2fb.

Local WAVs for root listening: `/private/tmp/chillnight-miquang-v2-20261110/s05-horror-evidence/after/horror-test.wav` (22s) and `before/horror-audit.wav` (18s). New timeline: calm0–3, near3–5, chase5–9, dialog6–9, breath7, generic contact7.1, real capture inputs7.2/8.2, calm9, approved vendorA10–16, stop16, replay/capture17, dispose19. Not a matched A/B. Agent/hardware/user hearing of this new mix has not been performed. Actual Game bindings, GPU/full round, browser playback, subjective fear, phone and multiplayer remain Root/S02's acceptance work.

Shipped audio bytes/permission records: `node src/miquang/audio/verification/S05-horror-sources.mjs`. Draft PR targets the integration branch, so its main-only workflow does not auto-trigger; run the combined OfflineAudio command locally and on Root PR33 after integration.
