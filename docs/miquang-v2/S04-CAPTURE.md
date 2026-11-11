# S04 capture presentation — CPU handoff

Source checkpoint: `2fb660908656b07246a8d1008ce54080c6fa91ce`.
Branch: `codex/miquang-v2-s04-capture`.
This is an independent module for S02/root binding. It is **not yet active in Game**, visually accepted, merged or deployed. No browser, WebGL context or GPU workload was started for this task; S02 retains its GPU grant.

## Why the current capture is easy to miss

All references below are to the exact checkpoint above, not a moving integration branch.

| Evidence | Consequence |
|---|---|
| `src/game.js:76–79,116–118`: correction/recovery applies the respawn position and camera before `onLifePresentation`. | The live world ghost can disappear from the player's view before feedback. |
| `src/game.js:102`: only hit=1, analog capture, failure cue and caption. No face scene or overlay. | Nothing guarantees that the selected ghost's face is visible. |
| `src/game.js:142`: hit decays at 2/second; recovery deadFx=.35. `src/postfx.js:36–54`: hit RGB split=.0015 UV and maximum red mix=.12. | A short mild screen tint can look like ordinary damage, not a capture reveal. |
| `src/main.js:26`: Low default. `src/miquang/render/analog.js` sets motion=0 for Low/reduced motion and has a shared six-second cooldown. | Analog capture cannot supply a moving burst on default Low; a recent threat burst can also consume its cooldown. Existing hit RGB split is separate and remains. |
| `src/game.js:77,102,118`: presentation observes team-lives delta, not victim/reason. Authority notifications contain eventId/reason/actorId, but snapshot at this checkpoint does not carry them. | A local capture cannot be distinguished reliably from another player's penalty or tourist/convoy damage using this hook alone. |
| `src/game.js:104`, `src/main.js:716–741,819–822`: terminal callback immediately shows result; frozen branch renders once with hit/dead=0. | The last-life effect may be covered immediately and has no presentation clock. |

Do not defer authority life deduction, terminal phase or final publish to make a visual effect work. Change only presentation order/lifecycle in S02/root-owned binding.

## Module behavior

`src/miquang/render/capture.js` exports `createCapturePresentation`; also exported by the render barrel. `capture-signal.js` exports the CPU-only `createCaptureSignal` and `CAPTURE_DURATION=1.1` seconds.

- Uses the exact S06 selected pursuer via `createMiquangActor`, its own leased skeleton clone, `revealAnchor` and `cameraClearance`. No generic portrait, new asset, live ghost reparenting, world-camera movement or actor source edits.
- Fixed idle face with independent frontal/rim lighting, 40ms fade in, hold through .7s, fade out through 1.1s. One 140ms decaying camera kick/short horizontal tape tear and a single dim exposure lift; no bloom or repeating flash. No audio: S05 owns that binding.
- Reduced motion retains the same static face with a 200ms fade in, without kick, roll, tear or exposure pulse. `setReducedMotion(true)` stops motion immediately.
- Low has the same explicit capture reveal, with the selected Low LOD and target longest side capped at512 pixels. Other qualities cap at768. The existing background analog preference/default remains unchanged. Two extra render calls occur only while the face is visible. No idle GPU render calls; the second LOD remains hidden.
- Dedicated perspective/scene/target and full-screen composite use the **existing renderer**, not a second canvas/context. Target is linear HDR; the final shader applies the renderer's tone mapping/output conversion. Sampler reads clamp to the portrait's half texel.
- Restores render target/cube/mip, logical viewport/scissor/test, clear color/alpha, autoClear and XR enabled state synchronously, including thrown draws/compile dispatches. Target restoration occurs last so its physical viewport is respected at fractional DPR. Call after the regular full-screen post pass; arbitrary custom GL state or split-view overlays are outside this contract.
- Actor dispose releases only its clone/mixers/skeleton lease; bundle geometry/materials/textures stay owned by S06 assets. Target/quad/material are module-owned. Dispose is idempotent.

## Binding API for S02/root

```js
import {createCapturePresentation} from './miquang/render/index.js';

// Once per round, after existing character assets load.
const capture = createCapturePresentation({
  renderer, assets: characterAssets,
  roundId: run.roundId, localActorId: myId,
  quality: settings.quality, reducedMotion: motionMedia.matches,
});
await capture.prepare(); // alongside loading warmup, under current GPU ownership

// HOST: accepted loseTeamLife receipt + original eventId and current roundId.
// CLIENT: only S03-validated authoritative lifeEvents; never raw client data.
// A valid authoritative ledger entry is normalized locally, not on the wire.
capture.trigger({
  accepted: true, roundId: run.roundId,
  eventId: lifeEvent.eventId, actorId: lifeEvent.actorId,
  reason: lifeEvent.reason,
  // lifeEvent.remaining and .at remain available to gameplay/audio. Not used here.
});

// Use the same monotonically advancing render/UI clock in SECONDS every frame.
post.render(elapsed, game.fear, game.hit, game.deadFx);
const frame = capture.render(elapsed); // after post, including terminal presentation

capture.active;        // pending/playing, becomes false on render clock expiry
capture.timeRemaining; // seconds, <=1.1, based on last supplied render clock
capture.assetStatus;   // selected-ghost-rigged-derivative
capture.setReducedMotion(motionMedia.matches);
capture.cancel();      // clear visual, preserve seen receipt IDs/cooldown
capture.dispose();     // quit/replay/quality reconstruction, before asset disposal
```

`trigger()` returns true only for a new local `ghost_capture` with accepted=true, matching roundId/localActorId and a nonempty bounded eventId. It rejects a lives delta, remote victim, other reasons, wrong round, duplicates, concurrent effects, a three-second presentation cooldown or disposed instance. Overlapping/cooldown receipts are consumed to prevent later replay. Seen IDs are bounded256 per instance; normal rounds have only three lives. This is defense against duplicate **presentation**, not authority authentication. The caller must validate before normalization. The planned S03 lifeEvents fields require no new wire keys from this module.

`render(t)` returns `{active, elapsed, remaining, opacity, kick, flash, tear}`. A trigger before the first clock sample starts at the first valid sample; keep sampling every rendered frame even while inactive, so a new effect starts against the current clock. Invalid times are ignored, backward clocks do not rewind, and long background gaps expire an effect rather than replay it. Instantiate anew per round; do not reuse the instance with a reset-to-zero clock.

`prepare()` warms the portrait target scene and final default-framebuffer shader. It restores target state before waiting for shader readiness and returns false if disposed meanwhile; failures reject for the existing loading/error path. GPU shader compilation is not proven by CPU tests.

For `remaining===0`, S02/root should latch the accepted local capture **before** onEnd can hide/cover it, freeze gameplay normally, keep rendering the frozen world plus `capture.render(uiSeconds)` until `!capture.active`, then show the end panel. Gate this UI delay on an accepted local reveal, with a <=1.1s watchdog; no delay for a teammate's death or a win. Generation-check all end/replay callbacks and cancel on quit. Continue sampling/rendering the effect while Game.update is stopped. Immediate recovery teleport can remain authoritative because the portrait scene does not depend on player/world pose.

## Verification and remaining gate

Executed on this branch, CPU only:

- `node --test tools/s04-render/miquang-capture.test.mjs tools/s04-render/miquang-analog.test.mjs tools/s04-render/miquang-warmup.test.mjs`: 15/15 pass. Latest capture-only rerun:7/7. Covers receipt identity/replay/concurrency,20/30/60/144Hz, malformed/backward clocks, reduced motion, renderer exceptions, warmup restore before asynchronous readiness, actual selected-asset leases, idle/inactive draw suppression and fractional-DPR target dimensions.
- Actual GLB geometry/skin parsed on CPU with image references omitted. Both selected LODs, five aspect ratios (320×700,390×844,4:3,16:9,21:9), both impulse endpoints: all head vertices above1.53m fit inside95% NDC bounds. Minimum projected head height39.7% Low /39.2% High. Nearest mesh surface at the initial closeup: .5996m Low /.6035m High, versus .03m near plane. This proves geometry/framing, not texture visibility or visual quality.
- Vite production build:161 modules, passed1.63s, private output under ignored `raw/verification/s04-capture/build`; `git diff --check` passed. Shared dependency tree was not installed/modified.

**Pending:** S02/root integration, S03 validated lifeEvents, S05 audio, then root GPU grant for actual Game capture (not an isolated art studio). Required cases: local host capture, remote victim capture on that victim's client, teammate cue without face, third-life reveal before end panel, repeated snapshot without replay, Low default, reduced motion, portrait/landscape, quit/replay/asset cleanup. Actual shader compilation, visual contrast/composite, frame cost and real capture perception remain unverified. No performance/FPS or public completion claim is made.
