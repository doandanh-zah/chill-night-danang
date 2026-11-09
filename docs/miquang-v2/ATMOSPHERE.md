# Old-tape horror image and sound — owner addition

User direction, 09 Nov2026: “thêm cái hiệu ứng glizt cũ cũ để trông rợn hơn”, and improve the sound because it currently feels overly modern. This expands V2; it does not restore the retired Night1 story or Co Ba/N1. Exactly3 shared team lives and all existing purchase/cooking/altar rules remain.

## Visual direction — S04 owns

Worn analog/VHS texture: restrained fine grain, light scanline texture, subtle color bleed/wobble and brief tracking-like disturbances near threat events. Default must remain navigable and readable under the brighter flashlight. Calm exploration has breathing room; bursts are brief, rate-limited and deterministic/cooldown driven rather than random full-screen spam. Preserve building silhouettes/closed walls, ingredient recognition, enemy cues and camera control.

Avoid the already reported faults: no strong bloom, black sample borders or opaque screen-covering masks, no continuous barrel warp, no excessive darkening. Texture sampling stays clamped inside half-texel edges at every intensity, resize and aspect. Apply world-camera postprocessing only; HUD, inventory/pricing dialogs and voice controls remain readable. Reduced-motion and Low quality must have a softer/off path, with controllable off/light/retro intensity through S02 settings. Initial default should be light and observable, not a default setting that hides the feature entirely.

S04 may extend src/postfx.js and src/miquang/render/** while keeping existing PostFX constructor/render call compatibility until S02 integrates new controls. Export options and threat/burst hooks in S04-INTEGRATION.md. Do not independently edit Game/main/style/world. Reuse the existing post pass where practical rather than adding a bloom/blur chain. Meaningful tests cover burst timing across fps, cooldown, bad parameters, reduced-motion, safe UV extremes and full-screen/resize camera regressions; GPU cost is compared on identical scenes together with1/8torches. Pure receiver fixtures and desktop/mobile viewport tests retain their limitations.

## Audio direction — S05 owns

Organic late-night Vietnamese street horror with restrained aged texture. Favor real, licensed or originally authored foley/recordings and credible space: river/wind far away, pavement/gravel/sand footsteps, small motorbikes approaching and fading, shutters/hinges, cookware/coins/packaging, charcoal crackle and simmering pot, intelligible bun-seller call, sparse ghost breath/echo. Quiet intervals and distance should create suspense; synth drones, digital glitch risers, EDM-like pulses and frequent cinematic hits should be reduced/replaced according to an explicit current-engine audit.

A little tape hiss, flutter and selective band limitation may support the aesthetic; continuous loud hiss/compression or layering every cue defeats it. Do not make the entire mix muffled. Gameplay-critical cues, prices/dialogue, approaching convoy and vendor call must remain intelligible. Maintain spatial attenuation, distance perception, headroom and restrained reverb. Avoid clipping, limiter pumping and sudden excessive gain.

Separate world ambience/music/SFX/tape treatment from microphone voice. Teammate voice stays clear and keeps all existing permission/mute/deafen/autoplay/device/background behaviour. Duck background layers gently during speaking or focused interactions; no new voice-processing/RTC chain changes by S05. S03 exposes readonly talking levels if needed, S02 wires lifecycle/events. Shared sound events use stable event IDs and bounded play counts; snapshots/rejoin must not replay old calls/hits. Local footsteps stay local; actual offscreen simulation continues when its visuals are culled.

S05 owns src/audio.js, src/miquang/audio/**, street audio and provenance. Keep current public methods until compatible adapters are integrated; hand precise Game/main hooks to S02. Audit existing licensed shipped sound assets first; use free redistribution-compatible sources or authored sounds, document author/URL/licence/hash/editing. No unauthorized ripped viral recording, no paid provider or asset purchase. A synthetic nonverbal sound is not an intelligible real vendor call; label any missing recording honestly.

Deliver an audition artifact with representative calm street→vendor→kitchen→approach/chase transitions and a before/after explanation; record actual listening/mix validation rather than claiming success from source tests alone. Offline envelope/source-count/lifecycle tests plus a live8-player noise/voice clarity test are relevant when integrated. Do not rerun unrelated physics tests solely for audio changes.

## Shared release checks

S04 owns post effect, S05 sound engine, S02 central integration/settings, S03 microphone invariants. Claude C2 item previews must show recognisable items under the final useful torch/retro image; C3 QA adds HUD/aim/readability, bounded glitch, zero black borders, clean voice, source cleanup and hearing important traffic/vendor cues. These additional checks must be reported separately from earlier passed Night1/V2 CPU checks.
