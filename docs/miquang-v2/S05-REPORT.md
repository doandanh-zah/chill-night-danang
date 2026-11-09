# S05 delivery report

Current2026-11-10 vendor update: **user approved A (“A ok đấy”); default runtime is enabled after prepare/start.** Exact unchanged80,950-byte maenavarro0929.Tt10s source, custom publisher permission and requested credit are in audio/CREDITS.md. Native OfflineAudioContext passed actual full-duration/panner/40% vendor duck/stopped/master/replay/dispose checks; voice bus sample difference0. No main/Game/RTC edits. See S05-VENDOR-REPLACEMENT.md and approved-A-offline.json. Older pending/off statements below are historical milestones.

Runtime source commit **91a77ca26708154ff46f0b817c31bdabf93ecc0a**, branch `codex/miquang-v2-s05`, draft [PR43](https://github.com/doandanh-zah/chill-night-danang/pull/43), base main. Documentation/evidence/test-only follow-up commits preserve that runtime behavior. Coordination base e153ad058f0a7024e8dfb075e19fff33a0e41e71. Original shared checkout/WIP was not edited, reset, stashed or cleaned. Owned changes: src/miquang/street/**, src/miquang/audio/**, src/audio.js, src/i18n.js and S05 reports. The PR's inherited coordinator checkpoint files relative to main are not claimed as S05 ownership. No merge/production/provider mutation.

## Delivered

Pure host-only vendor/tourist/convoy simulation, detached render snapshots and an injected S06-compatible view. Vendor cruises12m/s, slows at significant route bends or explicit crossing markers, brakes before interceptors, stops14s for a nearby/LOS-gated bánh-bao purchase, then departs. The shop does not appear by opening a menu. At most12 seeded tourists react to committed S07 receipts. Convoy has3–5 staggered riders, six-second early warning plus a near warning, verified reachable sidewalk escape, swept contact and at most one central life request per whole wave. Exactly3 shared lives stay exclusively in Game; money, stock and inventory stay in S07. No N1/Co Ba/old quest import in new street modules, no interactive weapon/combat.

Dense route regression addressed: S01 supplies4m navigation samples, so a slowdown at every sample incorrectly caps the old street algorithm at3.2m/s. The new detector simplifies geometry only to find significant bends; it retains every original point for collision-safe movement. Endpoint braking/reversal remains. World clearance now explicitly sweeps front/rear wheel offsets through turns, so S01's centre-disc query is sufficient without assuming it honours optional body fields. Early warnings carry affected actor IDs; near warning sounds originate from an actual approaching rider instead of relying only on the distant route start.

View: silent late-join baseline, opaque-round/time/revision guards, bounded cue IDs, moving positional audio handles, distance stops, capped source handles, captions and S04 lightSources() output. Missing actor kinds are diagnosed/cached, with no primitive replacement claimed as finished art. S06's exact factory signature matches this adapter; full selected-player/tourist art and gameplay captures remain other owners' acceptance. V2 i18n bootstrap suppresses retired story keys while preserving neutral shell controls; S02 must call enableMiquangCopy before V2 text and replace the active old Game flow.

Recorded V2 atmosphere adapter and compatible AudioEngine install hooks, keeping the uninstalled legacy API path intact. Five licensed source excerpts ship locally (641,939 bytes total): real river/wind textures, scooter pass, fire and kettle-derived simmer. Local licensed shipped footsteps/metal/hinge and sparse ghost breath are reused. No paid API, new voice processing or provider dependency. Source authors, primary URLs, CC0 links, original/derived hashes and edit commands are in audio/SOURCES.json; rebuild script takes an existing source cache. Generic Adelaide river/wind and kettle/wood-fire textures are not misrepresented as Hàn River/Vietnamese kitchen location recordings.

## Actual checks

| Check | Result and boundary |
|---|---|
| New pure street suite | PASS9,458 assertions: determinism/immutability, intercept/stop/buy plan/LOS/payload guards, atomic rollback fixture, tourist receipt dedupe, bounded snapshots, safe sidewalk/no-exit gating, one shared-life request, inactive freeze. Synthetic straight-road fixture, not network E2E. |
| Actual S01 city CPU boundary | PASS against committed **51d086facabd2e9cfc88f45843c1b687320ed31d**, tracked source clean. Actual level,89-point352m vendor route, original canMove/LOS/escapeFor. Speed12m/s,940.319m in125s, both directions completed without wall deadlock. Convoy1 early+1 near warning,0 cancellations,1 central-life request. Actual-city evidence includes callback hash. CPU only. |
| S02 adapter comparison | Additional read-only test against then-current S02 adapters.js WIP also gave speed12m/s and1 warning/near warning/life request. This is a mutable-input diagnostic, not committed release proof. Root must retest its exact combined head. |
| New view/copy CPU fixtures | PASS silent join/replayed cue, backward time, moving source/range stop, distant affected-player warning, failed art caching, unapproved speech silence, cleanup, bilingual3/3, unknown/retired keys empty. Fake scene/factory, no WebGL. |
| Retained S05 suite | PASS2,110 checks,5 seeds. Compatibility only; no old-story restoration in new modules. |
| Offline real Web Audio | PASS Chromium OfflineAudioContext with GPU disabled/no WebGL: actual MP3 decode/render, priority/budgets, bounded256 event IDs, old-round rejection, replay reset, async-disposal discard, exact master mute and silent teardown. |
| Mix evidence |36s WAV raw peak0.103941 (before limiter), RMS0.007755; spatial18–24s left RMS0.010717/right0.009072. Measured duck ratio0.37999996 vs target0.38. Voice-bus fixture sample difference0. Master mute RMS0,33–36s teardown RMS0, representative peak6 sources within8-source limit. This does not establish real mic quality. |
| Builds | Standalone audio module/asset Vite production bundle PASS; whole inherited application build PASS. Base build retains its existing >1200kB chunk warning. Inherited Game still needs S02 integration, so compile is not V2 E2E proof. git diff --check PASS. |

Exact evidence: S05-evidence/street-cpu.json, actual-city-cpu.json, offline-audio.json. No whole-game GPU run or frame-time number was taken while S04 held the GPU slot. S01 test source is committed and verified; no other owner's files were copied/cherry-picked/edited.

## Engine audit and audible candidates

Before: startAmbience builds synthetic river/wind noise, continuous low drone and looping13s breath montage. Random motorbike is sawtooth; fear heartbeat is paired oscillators. Apparition/jumpscare layer several recordings and hits; buzzer adds square/saw and old vendor cue is nonverbal oscillation.

Installed V2: two recorded world beds with quiet intervals/low level; local material foley; at most two spatial kitchen loops; one recorded scooter cue for approach; one sparse spatial breath no more than every12s with known ghost position. No synthesized drone, rhythmic heartbeat, digital glitch riser, continuous hiss or old nonverbal vendor call. At most8 sources (2 ambient+2 kitchen+4 one-shots), event256/cooldown caps, fade envelopes, selective occlusion filter and moving distance attenuation. Ambience/kitchen duck to38% during read-only speaking/focused interaction; critical SFX and vendor speech do not duck. No microphone/RTC chain or voice.js edit. Existing master/ambient controls remain. Start/load/quit/replay hooks are explicit; no async asset completion autoplays sound.

Auditions committed under src/miquang/audio/audition:

- before-legacy.mp3:16s illustrative original engine ambience→synthetic motorbike→tension/heartbeat.
- after-candidate.mp3:36s calm0–8, candidate vendor8–15, voice duck9, kitchen/interactions12–24, convoy18, sparse pursuit24–28, stop32 and silence33–36.
- vendor-candidate.mp3 plus SOURCE.json:7.2s derivative of [SieuAmThanh's CC0 source642289](https://freesound.org/people/SieuAmThanh/sounds/642289/). Author metadata describes a bun seller recorded on iPhone. Licensing and actual decoding were verified; intelligibility was not approved. Earlier CPU ASR was unreliable. This clip is enabled ONLY in the labelled offline audition fixture; default runtime vendorSpeechReady=false and captions use a passing-vendor fallback.

Generated WAVs currently available at `/private/tmp/chillnight-miquang-v2-20261109/s05-evidence/audio/S05-before-legacy.wav` and `/private/tmp/chillnight-miquang-v2-20261109/s05-evidence/audio/S05-audition-candidate.wav`; the portable offline test regenerates them into its supplied output directory. Old engine uses randomness and these are not a loudness-matched blind comparison. Human listening has **not** been completed by this agent: this environment cannot accept audio input for hearing. Source/PCM tests do not prove naturalness, fear, absence of unwanted background voices, perfect loop seams or intelligible words. Root/user should audition before enabling a vendor recording or calling the new sound final.

## Remaining integration/acceptance

S02/S03 must wire the exact S05 API/snapshot and authenticated actions, seconds↔milliseconds conversion, shared central life dedupe, S07 atomic vendor transaction, current tourist proximity/results, S06 asset factory, S04 light pool, i18n bootstrap and audio prepare/start/stop/dispose. Full signatures/example calls and event schema are in S05-INTEGRATION.md. Read-only speaking levels must drive ambience duck without altering existing mic lifecycle.

Pending: actual combined-game solo/two-context co-op shop→trade→ingredients→cook→altar loop; eight-player packet/voice clarity; relay/mic/mute/deafen/background/autoplay/device regression; real phone and representative final-art playtest; final speech/human mix approval. No claim of those checks or final public deployment. Draft PR is intentionally available now for code integration while these named product acceptance gaps remain.


## Compact bridge route follow-up — PR44

S01 committed source `4a9aae86186d3071c0d60bbb8ac27f2c668ef3a7` selects a21-point790.156m two-bank bridge route. The earlier352m/125s evidence above is historical; a fixed125s test is insufficient for the new round trip. Only the owned CPU test and handoff/evidence are changed in this follow-up; street/audio runtime stays unchanged.

`S05-city-test.mjs` now runs until at least2.1 route lengths AND proven visits to both endpoints, with a route-derived budget capped at600s. Each step still checks centre clearance and now independently checks the full movement segment through actual world.canMove. Every direction reversal must occur within0.01m of its real endpoint at speed0. There is no skipped collision or relaxed escape requirement.

Actual run: speed12m/s,1659.846m in173.9s (target1659.327m; budget556.540s). Far endpoint79.5s, return endpoint159.0s. The real level.heightAt callback was injected through createStreetView with a fake actor;3478 vendor placements exactly matched source heights, ranging0–10.818m across ground/bridge, and all created actors were released. This matches the level.heightAt injection currently present in integration Game; no model/camera/GPU height acceptance is claimed. Convoy retained1 early warning,1 near warning,0 cancellations and1 centralized life request using S01's actual verified escape.

Evidence: `S05-evidence/compact-bridge-cpu.json` includes committed S01 head, empty tracked-change status, callback hash and exact test-file SHA256. Command: `node src/miquang/street/S05-city-test.mjs /absolute/S01-source /tmp/compact-bridge.json`. CPU only; no audio, GPU or unrelated physics rerun.

## Neutral shell copy P1 follow-up

Corrected S05's V2 allowlist omission that blanked hostLost and other neutral network/lobby/settings/mic labels. The actual hostlost→leaveAll(t('hostLost')) trace and S02/S03 handoff are in S05-SHELL-HANDOFF.md. Added bilingual ready/retry/device labels and eleven actual voice error codes without changing any voice/main/Game behavior or permitting retired story fallbacks. Pinned f18d8bb shell callsites and a read-only current integration source audit both pass198 CPU checks covering53 active literal/attribute keys; exact hostLost strings, full/join/host/started errors, all neutral keys and retired-key suppression are asserted. New source/evidence hashes are committed with the fixture. No GPU/network/microphone or unrelated simulation/audio rerun.

## 5Hz render-only street follow-up

Added per-actor bounded pose smoothing to createStreetView with a100ms time constant, short heading arc, no extrapolation, read-only swept path validation, immediate stopped-state pin and explicit reset/dispose semantics. Simulation/snapshot/proximity/collision authority and15Hz pursuer motion remain unchanged. S04 lights and moving audio follow the displayed root; culling/frustum behavior is preserved. New899-check5Hz/60Hz CPU fixture passes; current view/copy fixtures pass. Required S02 query hook, safety fallback, numeric bounds and presentation-lag limits are detailed in S05-INTERPOLATION-HANDOFF.md. Missing canInterpolate leaves direct rendering, so no integrated smoothness claim is made. No GPU or real combined browser test.

## Vendor voice evidence follow-up —10 November

Rechecked the stored primary Freesound642289 title/author/CC0 link and creator-described phrase, verified source/page hashes, and reproduced the existing candidate byte-identically from its original. The current live page returned403, so preserved-source evidence is explicitly distinguished. Added a12s onset/context MP3, standalone plain-audio review page and provenance sidecar. One bounded unbiased offline Vosk small-Vietnamese CPU run did not confirm “bánh bao”; human intelligibility approval remains pending and default runtime speech stays disabled. No microphone/RTC/runtime change or GPU use. S05-VENDOR-VOICE-REVIEW.md and vendor-file-review/vendor-asr-review evidence contain files, hashes, results, reproduction commands and the remaining review boundary.

## Actual rejection and replacement auditions —10 November

User rejected642289 after hearing12s (“Không rõ hoặc không đúng — tìm bản khác”), then rejected the different TiếngĐộng94s source's8s audition (“Chưa đúng, tìm mẫu khác”). Both whole source families/recuts are now marked rejected while historical hashes/files remain. User heard the different44s MinhTruong.Ty audition and kept it as a partially familiar backup, not rejected. Current audition is0–10s of the different42.515s publisher recording credited maenavarro0929.Tt, awaiting user selection. Publisher free-project-use statement/credit and third-party ownership disclaimer are recorded without CC or guaranteed-rights claims. File/provenance/full-decoder checks pass; default runtime remains off and mic/RTC untouched. S05-VENDOR-REPLACEMENT.md contains immediate audio paths, decision history and exact current source metadata. No GPU or further ASR loop.
