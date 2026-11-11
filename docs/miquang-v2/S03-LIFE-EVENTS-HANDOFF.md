# S03 revision2 life-event validator and presentation reader

Base **5983896dea3c3252f9fef6784ae4201022aff4c0**, root's approved [capture contract](CAPTURE-PRESENTATION-CONTRACT.md). Core **2514dfdeab9200f82d24372dfa4888bb9b4d18e9**, roundoff correction **5fd0437ad77861356c86d21cee2841f4825df11a**. Separate branch `codex/miquang-v2-life-events-s03`; no contract, Game, authority, Main, Net, Voice, server runtime/provider or deployment edit. The independently reviewed targeted-start runtime fix3aacaee/PR54 is not mixed into this branch; root should retain it during assembly.

## Wire requirements

`mq_snapshot` now requires **lifeEvents and elapsed**, including `lifeEvents:[]`/elapsed0 before any loss. No fallback fabricates missing history. Existing strict domain validators remain mandatory; life events are checked intrinsically and cannot be bypassed by a permissive/missing lifeEvents callback.

- Full ledger retained for the round, length exactly TEAM_LIVES-teamLives, max LIFE_EVENT_LIMIT3.
- Every event has exactly **eventId /actorId /reason /remaining /at**. Event ID follows existing validEventId (max128), unique in ledger. Actor belongs to the snapshot roster, including historical disconnected members. Reason uses the root-owned three-value LIFE_EVENT_REASONS.
- Remaining values are2,1,0 in order; finite nonnegative millisecond times are nondecreasing and at<=elapsed*1000, allowing only the divide/multiply roundoff bound `2*Number.EPSILON*Math.max(1,elapsed*1000)` milliseconds. This stays below2.7e-7ms even at the seven-day elapsed cap and never scales to event.at. Genuine future events .01ms/1ms still reject. Final lost/zero-life snapshot must retain all three events. No positions, client authority, arbitrary cue/audio/view parameters or extra event keys.
- Newer accepted snapshots may append life events, never erase/rewrite prior entries or regress elapsed. createSnapshotReceiver rejects such changes before committing its revision, so an invalid high revision does not poison later valid traffic.
- Version is root's cnd-mi-quang-2. Old clients fail admission/version checks; no NETWORK_VERSION, map or provider change is needed. Guest action envelopes cannot carry lifeEvents/capture authority.

## Public API

All exports are available from `src/miquang/network/index.js`.

```js
const reader = network.createLifeEventReader({
  hostPeerId: boundAdmittedHostPeerId, // local Net.id when this is the host
  roundId,
  localActorId: myId,
  playerIds: roster.map(player => player.id), // full fixed round roster
});

// Host only: prime its initial complete public snapshot before any loss.
// For guests the first receive also automatically primes history silently.
reader.prime(boundAdmittedHostPeerId, initialPublicSnapshot);

// Invoke ONLY after adapter/createSnapshotReceiver validation and restore.
// On resume/foreground, set primePending in a trusted local lifecycle handler;
// consume the next accepted full projection, not an old cached projection.
const result = primePending
  ? reader.prime(boundAdmittedHostPeerId, acceptedPublicSnapshot)
  : reader.receive(boundAdmittedHostPeerId, acceptedPublicSnapshot);
if (result.accepted) {
  primePending = false;
  for (const event of result.events) {
    // All teammates may receive a shared-life caption.
    // Dispatch tourist_overprice/convoy_hit to their own presentation.
  }
  for (const event of result.captureEvents) {
    // ONLY local actor + ghost_capture reaches this subset; call S04/S05 here.
  }
}

reader.current(); // {roundId, revision, count, initialized, closed}
reader.close();   // teardown: no pending timer/effect callback exists in reader
```

receive/prime return `{accepted:true, primed, events, captureEvents}` or `{accepted:false, reason}`. Returned events/arrays are immutable detached wire clones. First receive and explicit prime update the cursor/history but emit no effects. Subsequent newer projections emit only appended events once in ledger order; there is no ambient token/minGap throttle that could drop legitimate separate losses. Reader independently rechecks bound peer, version/round/header/time/ledger and exact fixed roster. Peer identity must come from the authenticated transport/adapter binding, never a packet field. Reader validates presentation data only; it does not validate the opaque economy/ritual/street sections or authorize applying a full run. Those remain the mandatory snapshot receiver's job.

`validateLifeEventLedger(publicSnapshot,{roundId})` is the standalone safe schema guard. It returns accepted +roundId/revision/elapsed/members/lifeEvents, or a validation failure, after strict clone/header/player/time checks. It is not an authority writer and does not establish sender identity by itself.

`beginRound(nextRoundId)` resets the reader only for a different valid round, from an authenticated start/replay handler. Reconnect must **not** call it or recreate/reset the existing round. A changed party should get a new Game/reader with the new roster. close permanently disables receive/prime/beginRound. Duplicate/stale revisions return snapshot-replayed; they are not new damage/presentation. Explicit prime also needs a newer snapshot; keep primePending until an accepted fresh projection arrives.

## Required S02/root binding, not implemented here

1. Initialize authority run.lifeEvents to[]. Append only an accepted loss, before finish/recovery, with the accepted eventId, victim, reason, remaining and host millisecond timestamp. Rejected/replayed/grace penalties append nothing. This branch never edits or repairs authority state.
2. Keep the full ledger in ordinary, targeted reconnect and final snapshots. Prime the host's empty initial projection; route guest projections only after snapshot acceptance. Replace generic capture inference from reduced teamLives with events/captureEvents.
3. Guest joined/resumed and background/foreground handlers mark the next accepted full projection for silent prime. Preserve round/identity/cursors through resume. Clear any pending S04/S05 presentation on teardown/background/replay. The reader schedules no effects and invents no replay queue or presentation TTL.
4. Process a fresh final event before local end-screen presentation. Life loss/final publish remain immediate; bounded capture/end-screen sequencing belongs to S02/S04/S05, not this reader.
5. Clock note: floating now/1000*1000 can be one ULP below now. Validator tolerates only the scaled roundoff bound above, so authority may retain its actual accepted event.at=this.now. No gameplay clock normalization is needed. A real future gap .01ms/1ms remains invalid; the tolerance is not a presentation freshness window.

## Validation and actual limits

- **62/62 S03 CPU tests PASS**, including ten new life-event cases. Covers malformed/extra/missing fields, getters/prototypes/secrets, three reasons, duplicate IDs/order/time, authenticated host, wrong round/version, immutable append history, rejected high revision, late/resume prime, terminal zero loss, eight synthetic receivers/local-victim routing, guest-forged actions and publish rejection. An actual GameAuthority.tick→accepted capture→snapshot clock after30s exercises the formerly rejected FPU boundary; a test-only notification adapter supplies the not-yet-bound ledger, without hiding the separate owner persistence failures. Existing snapshot/fuel test fixtures now explicitly contain valid revision2 history/time; no production authority fallback was added.
- Build PASS: `npm run build -- --configLoader native` (avoids writing a bundled-config cache into the shared read-only dependency symlink).
- S02 owner suite at unmodified598 authority: **20/25 PASS; five projection cases FAIL** because authority does not yet emit the required ledger. [Exact boundary log](S03-evidence/life-events-s02-boundary.txt). This is an explicit integration dependency, not a waived check. The draft must not be promoted until owner persistence/binding and full checks pass.
- No GPU/browser/scene/human-mic/production validation was run for this feature. CPU schemas cannot establish moving ghost, capture framing/sting, final-life presentation or real co-op resume. No paid resource/env/DNS/provider/deploy write occurred.
