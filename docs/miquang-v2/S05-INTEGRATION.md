# S05 integration — street and organic audio

Current reactive-horror follow-up (base2fb): see [S05-HORROR-HANDOFF.md](S05-HORROR-HANDOFF.md) for explicit local threat/capture/terminal-tail hooks, native audio evidence and root-owned missing Game/cause bindings. Older statements that all chase score is disabled are historical. Vendor A remains unchanged.

Current vendor status: **A approved and enabled by default**, see Audio prepare/start section. Older dated follow-up notes below preserve the audition history and do not override this status.

Implementation commit `91a77ca26708154ff46f0b817c31bdabf93ecc0a`, draft [PR43](https://github.com/doandanh-zah/chill-night-danang/pull/43), base `main`; coordination ancestor `e153ad058f0a7024e8dfb075e19fff33a0e41e71`. Root/S02 assembles other owners. No central Game, lives, economy, network, city or actor files are changed by S05.

## Host simulation and time

```js
import {createStreetSimulation,stepStreet,reduceStreet,streetSnapshot,
  createStreetView,VENDOR_ID,STREET_VERSION} from './miquang/street/index.js';
let street=createStreetSimulation({seed,routes:{vendor:anchors.vendorRoute,
  convoys:anchors.convoyRoutes},anchors});
const context={isHost:true,roundId,now:0,phase:'explore',teamLives:3,
  actors:[{id:authenticatedPeerId,x:hostX,z:hostZ,alive:true}],world:streetWorld};
const initial=stepStreet(street,0,context); // bind opaque round at time zero
if(!initial.accepted)throw Error(initial.reason);
street=initial.state;
```

`stepStreet(state,dt,context)` and `reduceStreet(state,actorId,action,context)` return `{accepted,state,events,reason?}` without modifying input. **Street dt/now/TTL/invulnerableUntil are seconds**, unlike S07's milliseconds. Host advances in ≤0.1s substeps with `context.now-state.now===dt` (0.001 tolerance); action host context must be within 0.15s of simulated state. Authenticated sender is the separate actorId argument. Never trust payload positions, clocks, balances or alive flags. At most eight actors; optional actor `incapacitated` excludes an actor, `invulnerableUntil` gates convoy contact. Phase explore/offering and teamLives>0 gate activity; won/lost or zero lives stops progression/penalties.

Use S01 `createMiquangWorldQueries(level)` or an equivalent verified host adapter. Required callbacks:

- `canMove(from,to,{kind,radius,halfLength,yawFrom,yawTo}) → boolean`: sweep the centre disc, including walls/water/dynamic colliders. S05 independently sweeps front/rear offsets ±0.9m at radius0.35m through turns; callback halfLength is zero to avoid applying body offsets twice. Centre radius0.7m vendor/0.65m convoy. Player safety contact is more conservative than model geometry.
- `lineOfSight(a,b) → boolean`.
- `escapeFor(actor,routePoints) → {x,z,reachable:true}|null`: truly reachable local sidewalk ≤8m away. S05 also tests path clearance and >2.6m separation from every route segment. No proven escape means no convoy. Do not substitute an arbitrary off-lane point to force activation.

Routes are finite 2–512-point arrays of `{id?,x,z,crossing?}` or `[x,z]`; edges0.01–250m. Every original sample remains the motion path. A 2m simplification identifies significant bends **only for slow windows**, and optional explicitly marked crossing:true points add a window. Dense 4m navigation samples are not each treated as crossings. No invented closing edge: only equal endpoints form a loop, open routes brake and reverse at endpoints. Fast cruise12m/s, bend/crossing target3.2m/s; physical emergency braking never costs a life. Vendor braking/14s stop and cooldown remain physical, not menu summons.

## Actions and atomic money

Street actions: `{version?:'cnd-mi-quang-1',roundId,actionId,kind:'vendor_stop'|'vendor_buy',itemId?:'banh_bao',qty?:1}`. No other fields are admitted. Strip economy-only `shopId` and `expectedRevision` before the street reducer; retain them for S07. `vendor_stop` requires ahead2.1m+braking distance through9m, lateral≤1.3m, slow≤4.5m/s crossing/turn window, host LOS and cooldown. Physical blocking independently brakes. Buy requires stopped, speed≤0.02, host range≤2.8m, LOS and unexpired stop.

`VENDOR_ID='street:banh-bao'`. Register that ID as S07 kind vendor, aliasing to its actual moving pose for proximity. `vendor_buy` emits `vendor_sale_requested` with vendorId/itemId/qty/actionId/actorId; it owns no wallet/price/stock/inventory. Plan street, run S07 vendor_buy with the SAME actionId/client-observed economy expectedRevision, and commit both returned states only if both succeed. Otherwise keep both originals. S07 context nearShopIds/stoppedVendorIds must derive from this host pose/state. Do not publish a speculative street receipt before economy commits.

Inject only committed economy presentation outcomes:
`tradeResults:[{id,touristId,outcome:'accepted'|'counter'|'rejected'|'overpriced'}]`. S05 receipts dedupe128; tourist moods animate but never set valuation, cash or overprice penalties. Map the S07 receipt schema in Game; derive nearTouristIds from current NPC pose and host LOS. Tourist waiting lasts18s, reaction6s, walk speed0.75m/s. S05 exposes no separate negotiation engine.

## Events, lives and network snapshot

Host returned events have stable eventId, kind, at/expiresAt(seconds), optional position and relevant IDs. Vendor kinds: vendor_crossing/vendor_call/vendor_braking/vendor_stopped/vendor_departing/vendor_sale_requested. Tourist: tourist_waiting/tourist_reaction. Convoy: convoy_approach(6s lead, actorIds for initial affected recipients), convoy_near(actual rider within85m), convoy_passed/convoy_cancelled. New near warning fixes long routes where the start is outside hearing range.

Only host `life_loss_requested` calls central `loseTeamLife(eventId,...)`, reason convoy_hit, actorId, convoyId. Its ID is `${roundId}:convoy:${serial}:hit`; **one per whole 3–5-rider wave across all actors/frames**. Game owns the only pool of exactly3 shared lives, grace/recovery and loss. Never apply side effects from snapshot cues on guests. S07 alone requests overprice loss. No player combat or interactive weapon.

`streetSnapshot` version `cnd-mi-quang-1/street1` returns `{version,roundId,revision,now,active,phase,vendor,tourists,convoy:{serial,state,riders},cues}`. Host retains geometry/RNG/action cache128/receipt cache128; snapshot has at most12 tourists,5 riders,12 expiring cues and receiver size budget12000 UTF-8 bytes. S03 must carry/validate this version and the canonical actions; host migration is not implemented. Central admission/deduplication remains required in addition to local bounded caches. Opaque roundId is distinct from seed and changes for replay.

## View, art and light pool

```js
const view=createStreetView({scene,assets:actorAssets,
  createActor:createMiquangActor,heightAt:(x,z)=>level.heightAt(x,z),
  audio:atmosphere,quality:'low',localActorId:()=>localPeerId,
  language:getLang,onCaption:caption=>setStreetCaption(caption),
  isSuppressed:()=>document.hidden||!roundActive});
view.update(snapshot,dt,camera);
const streetLights=view.lightSources(); // merge into S04 pooled-light inputs
```

Factory `{kind,id,assets,quality}` returns `{root,update(pose,dt),dispose()}`; kinds tourist/vendor_rider/rowdy_rider match S06. Poses contain x/y/z/yaw/speed/state/animation/headlights/propVisible. Vehicle actor includes rider+scooter+steamer+cargo+loudspeaker; do not add another person. `lightSources()` returns visible actors exposing on/lightOrigin/lightDir; this view creates no lights. Actors are culled at70m low/110m high, simulation remains host-active. Missing factories/assets are reported in `.diagnostics().missingKinds`; no cube fallback, and failed kinds are cached until view reconstruction. S06 has stylized authored vehicles and development MPFB tourists; visual/player acceptance is not implied by this adapter.

First snapshot/new round is a silent baseline; old/replayed/late cues do not replay sound. New audio needs cue age<0.3s. Captions use priority convoy→stopped→braking→ambient, and localActorId permits a long-route early warning before its source enters90m audio range. Sources follow vendor/convoy positions and stop outside26m/90m or on suppression; at most2 street handles. Vendor voice only plays with audio.vendorSpeechReady===true; otherwise caption says the vendor is passing, not that a recording was heard. `.dispose()` clears actors/captions/source handles; call before replay/quit/bundle disposal.

## V2 copy boundary

Call `enableMiquangCopy()` from `src/i18n.js` **before** applying V2 lobby/game text. Optional `{vi,en}` overrides supply S02-owned gameplay keys. It preserves a neutral shell-key whitelist and bilingual V2 copy; unknown/retired story keys return empty rather than falling back to Night1. Existing compatibility mode is unchanged until this explicit bootstrap hook. S02 still must replace active old quest imports/UI; this module alone does not remove old Game. Shared-life label always `{lives}/3`.

## Audio prepare/start/update/stop/dispose

```js
import {createMiquangAudio} from './miquang/audio/index.js';
const atmosphere=createMiquangAudio({engine:audio});
audio.installAtmosphere(atmosphere); // BEFORE any legacy startAmbience
await Promise.all([audio.load(),atmosphere.prepare()]);
// Existing user gesture / autoplay permission path, without touching RTC:
await audio.ctx.resume();
atmosphere.start({roundId}); // false if unprepared/suspended/bad round
// Per-frame integration, with read-only S03 speaking state:
atmosphere.update({speaking:anyTeammateSpeaking,interaction:shopOrInventoryOpen,
  riverProximity:nearRiver01,pursuit:ghostChasing,
  ghostPosition:{x:ghost.x,z:ghost.z},
  kitchen:{position:activeKitchen,burning:fireActive,simmering:isCooking}});
// kitchen:null stops kitchen loops. Missing fields preserve their prior state.
```

Audio version `cnd-mi-quang-1/audio1`. Other APIs: `.playFootstep('step0'..'step4')` (always local); `.playStreetCue(kind,{eventId,position,occluded?})`; `.playVendorCall({eventId,position})`; `.diagnostics()`; `.stop()`; `.dispose()`. Cue kinds approach/motorbike/pot/coin/package/hinge/breath/water/fire. Every shared eventId must start with `${roundId}:`; IDs/cooldowns are bounded256. Supplying stale-round IDs, duplicates or unknown kinds produces silence. Approach12s, motorbike6s, vendor18s, breath12s cooldown. Critical approach/vendor can evict a lower-priority one-shot.

Maximum8 sources:2 ambient+2 kitchen+4 one-shots. Master and existing ambient volume buses remain effective; no extra oscillator/drone/tape hiss or RTC chain. World ambient/kitchen gently duck to38% during speaking/focused interaction, Vendor speech separately ducks to40% on engine.sfx during speaking/dialog; other critical SFX keep their existing routing. RTC voice stays untouched. Selective1800Hz lowpass only when occluded; no full-mix muffle. Voice nodes/voice.js and permissions/mute/deafen/device logic are unchanged. Recorded ghost exhalation is spatial and at least12s apart during pursuit; no fixed pulse.

Existing AudioEngine public methods remain callable. Installed V2 delegates play/footsteps, ambience, tension and event to the adapter; old lullaby/buzzer/loop/heartbeat/random synthetic motorbike/whoosh are silent in this path. `startAmbience()` delegates start of an already prepared/bound round; start directly with roundId first. A legacy ambience already started causes install to throw, so install early. No adapter fetch completion starts playback automatically. On capture/end/quit/background stop what the central lifecycle requires via `.stop()`; restart only under the existing audio/user-gesture policy. Before replay/quit stop view, stop atmosphere, dispose view; retain prepared atmosphere for a new `.start({roundId:newId})`, or `.dispose()` on engine/session destruction. Simulation continues while hidden, and returning view must retain seen cue IDs or use its silent baseline.

User approved **A**, “A ok đấy”, on2026-11-10. `createMiquangAudio({engine:audio})` now prepares the exact maenavarro0929.Tt10s MP3 by default; ready is true after successful decode, with no playback before start/fresh cue. `vendorSpeech:null` explicitly disables it. Exported `APPROVED_VENDOR_SPEECH` and `.vendorCredit` carry uploader attribution, source/permission URLs and custom publisher permission; Root/S02 must put that credit into the actual shell credits UI. See audio/CREDITS.md and S05-VENDOR-REPLACEMENT.md. No default reference to backup/rejected voice. Vendor call is a non-looping10s source with18s adapter cooldown and20s host cadence; stopped/range26m/suppression/reset/dispose intentionally interrupt it with a120ms fade. `vendor_call` cue/caption TTL is10s. The original last~2.1s is quiet, and full duration is preserved. No main/Game/RTC edit is needed for root's existing prepare/install/start hooks.

## Reproduce checks and hear candidates

Run from S05/root integrated repo:

```sh
node src/miquang/street/S05-test.mjs
node src/miquang/street/S05-view-test.mjs
node src/miquang/street/S05-copy-test.mjs
node src/miquang/street/S05-city-test.mjs /absolute/S01-source /tmp/city-result.json
node src/miquang/audio/verification/S05-offline-test.mjs /tmp/s05-audio
node node_modules/vite/bin/vite.js build --configLoader native --config src/miquang/audio/verification/build.config.js
```

Current approved source: `src/miquang/audio/audition/vendor-maenavarro-new-10s.mp3`. New CPU/native evidence: `S05-evidence/approved-A-offline.json`, `approved-vendor-file.json`, `approved-vendor-cadence.json`. Reproduce cue timing with `node src/miquang/street/S05-vendor-audio-test.mjs`; provenance with `node src/miquang/audio/verification/verify-vendor-replacement.mjs` (optional --probe plus original source/page/permission paths). Offline runner has a55s watchdog and resumes suspended rendering even if an assertion throws; the fixture checks this failure path.

Current local WAVs: `/private/tmp/chillnight-miquang-v2-20261109/s05-evidence/audio-approved-A/S05-approved-A-mix.wav` (36s) and `S05-approved-A-vendor-lifecycle.wav` (24s isolated lifecycle). Mix: voice starts8s, speech/dialog duck9–16s, kitchen12–24s, convoy18s, pursuit24–28s, stop32s, silence33–36s. Old `after-candidate.mp3` and old offline candidate WAVs contain rejected642289 and are historical evidence, not the approved mix. User heard/approved standalone A; no agent/hardware/game-mix listening, WebGL, real co-op/eight-player/RTC or final-art acceptance is claimed.


### Compact bridge test follow-up

S01 PR44 source4a9aae8 changes the selected vendor route to21 points/790.156m across both banks. Supply `heightAt:(x,z)=>level.heightAt(x,z)` for elevated bridge placement as shown above; integration Game already supplies this callback. The CPU city test derives a duration budget from2.1 route lengths at slow-window speed plus turn headroom, capped600s. It requires both real endpoint visits/braking and preserves/adds per-step swept collision checks. Its fake actor also verifies every view y equals actual level.heightAt, including ground and elevated bridge samples. Latest evidence is `S05-evidence/compact-bridge-cpu.json`; the original352m evidence remains labelled historical in S05-REPORT. Runtime APIs are unchanged.

### Neutral shell copy regression fix

V2 now retains neutral networking/lobby/settings/mic labels including hostLost, errJoin/errHost/errFull/errStarted, connecting/creating/loading and volume/quality controls. Ready/retry/device labels and eleven current voice error-code translations are available through t(). Retired story keys still return empty. See S05-SHELL-HANDOFF.md for the hostlost trace and S02/S03 ownership boundary; no main/Game/voice edit is required for the existing hostLost path. Optional CPU coverage against current shell source: `node src/miquang/street/S05-copy-test.mjs /absolute/integration-source`.

### 5Hz render smoothing follow-up

createStreetView now accepts `canInterpolate:(a,b,o)=>world.canMove(a,b,o)` and `interpolationSeconds:isHost?0:.1`; supply both in S02's constructor using its existing world query. Missing query keeps direct poses. New `.reset()` clears presentation for explicit resync and next-snapshot silent baseline; `.diagnostics().smoothing` reports actual enablement/tracks/reset reasons. Default100ms exponential time constant is bounded80–120ms with0 off; latest-target only, no extrapolation, capped catch-up and collision-checked steps. Immediate stopped state and lights/audio/heightAt alignment are retained. Full bounds/reset/lag/acceptance details: S05-INTERPOLATION-HANDOFF.md. No Game/main or authority changes by S05.

### Vendor voice review artifact —10 November

For user audition, open `src/miquang/audio/audition/review.html` or `vendor-source-context-12s.mp3` alongside the unchanged7.2s vendor-candidate.mp3. Title/author/creator phrase and saved CC0 proof are now explicit in SOURCE.json; current live fetch was403. One independent Vosk CPU attempt failed to confirm the words. Do not automatically enable this candidate: default vendorSpeechReady remains false until human approval. See S05-VENDOR-VOICE-REVIEW.md for exact source/decode evidence and limitations. No runtime/mic/RTC hook was changed.

### User rejection and current replacement —10 November

Do not use642289 or the94s co-bac-oi recording: the user listened and rejected both. Preserve their historical provenance, not pending-approval status. Current audition pointer is `audio/audition/CURRENT-SOURCE.json` → MAENAVARRO-SOURCE.json; MP3 vendor-maenavarro-new-10s.mp3 is0–10s from the different42.515s page credited maenavarro0929.Tt. User explicitly kept MINHTRUONG-SOURCE.json/vendor-minhtruong-new-10s.mp3 as a backup, not rejected; do not silently enable either. Source/permission/processing/hash evidence and exact user decisions are in S05-VENDOR-REPLACEMENT.md. Custom publisher project-use statement with requested credit is recorded honestly; no CC/underlying ownership guarantee is claimed. User selection is still pending and no runtime voice is enabled automatically. No main/Game/RTC edits.
