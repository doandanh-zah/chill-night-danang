# S02 handoff — render-only street smoothing at5Hz

S02 bd3d6b9 lowers full snapshot cadence to5Hz; the separate pursuer mq_motion stream remains15Hz. Street simulation/snapshots/proximity/collision/life/economy authority are unchanged by this S05 follow-up. It changes only street view pose presentation and its own CPU fixtures.

## Required Game wiring

Use the existing constructor-local S01 `world` query (or this.worldAuthority) in createStreetView:

```js
canInterpolate:(from,to,options)=>world.canMove(from,to,options),
interpolationSeconds:this.isHost?0:.1,
```

Keep the existing heightAt callback, asset factory, captions and S04 lightSources path. Default100ms time constant is clamped80–120ms; explicit0 disables smoothing for host/direct views. **A missing collision callback disables interpolation**, preserving direct poses. `.diagnostics().smoothing` exposes enabled/hasCollisionQuery/seconds/tracks/reasons so a missing hook cannot be mistaken for a verified smooth integrated game. This integration change is S02-owned; S05 did not edit Game/main.

The callback is a read-only swept-disc query: `(from,to,{kind,radius,halfLength:0,yawFrom,yawTo}) → true|false`. Vendor centre radius0.7, rowdy0.65, tourist0.35; vehicles also validate front/rear offsets±0.9m at radius0.35 through the short heading arc. Full new target chords are tested, then short candidate steps are rechecked per frame for new blockers. Exceptions/missing confirmation fail closed to the received authoritative pose; no interpolation through an unverified corner. The callback does not change host collisions or produce input/physics actions.

## Bounds and reset rules

Each actor retains only current rendered coordinates, latest target and last host timestamp; ≤18 tracks (vendor+12 tourists+5 riders), no unbounded snapshot history/timers. Exponential catch-up advances only toward the latest received position, never predicts beyond it. Catch-up is capped to1.5×cruise (18m/s vehicles,1.125m/s tourists); effective frame dt≤0.1. Heading uses atan2(sin(delta),cos(delta)), with no long rotation through zero at±π.

Metadata/state/captions are immediate. A vendor stopped or vehicle speed≤0.02 snaps to exact host coordinates/yaw immediately, so a stopped vendor is not visually moving while its buy prompt is available. Round change, first observation/reentry, changed pose at identical timestamp, host gaps>0.6s, frame gaps>0.25s and teleports reset rather than blend stale trajectories. A jump beyond max(3m,cruise×hostDelta+1m), or rendered lag>8m, is treated as teleport. Blocked chords snap to the known received pose rather than drawing intermediate positions through the blocker. These are presentation resets, not teleports/updates of simulation state.

Distance culling stays70m low/110m high and native frustum behavior is untouched. Culled/removed actors drop history. `.reset()` disposes owned actors, clears tracks/captions/audio/cue history and makes the next snapshot a silent baseline; use for explicit resync/rejoin. `.dispose()` is idempotent and clears the same state permanently. Inactive/suppressed rounds release tracks and existing stop/mute presentation behavior is preserved. Borrowed shared assets are not disposed.

Actor.update receives the smoothed x/z/yaw and heightAt evaluated at those displayed coordinates. S06 therefore derives lightOrigin/lightDir from the rendered root, and lightSources returns that same actor. Active moving call/convoy handles follow displayed coordinates and bridge height+1.3m when visible; offscreen audio retains the latest authoritative position. No new audio source, cue replay or delayed stopped caption is introduced.

## Actual CPU evidence and limits

`node src/miquang/street/S05-interpolation-test.mjs` passes899 checks using5Hz synthetic host samples/60Hz view updates. It verifies monotonic bounded straight-path movement, no overshoot/extrapolation after packet loss, ≤0.300001m per60Hz vehicle frame, short heading wrap, stopped metadata/caption, full/step collision rejection, missing/throwing query fallback, rendered light/audio/height alignment, round/teleport/gap/frame/cull/reset/dispose and maximum18 tracks.98 of120 later fixture frames move versus only packet arrivals; this is a numerical distribution check, not a visual smoothness rating. Evidence: S05-evidence/interpolation-cpu.json. Existing view/copy CPU fixtures pass. No GPU or live browser/network run was made.

100ms is an exponential time constant, not a fixed completion delay: absent speed caps roughly95% settles in300ms, and packet spacing/catch-up caps add delay. Thin sampling cannot reconstruct an unseen bend; blocked chords intentionally retain a snap instead of inventing a route. Pose metadata/proximity are still host-authoritative, so the displayed model may lag its interaction/hit location until a stopped/reset correction. The six-second hazard warning is retained, but combined co-op playtesting must assess that visual/authority timing. No claim of final browser smoothness, wall/camera capture, mobile performance or subjective quality. The required S02 hook and combined browser check remain integration acceptance.
