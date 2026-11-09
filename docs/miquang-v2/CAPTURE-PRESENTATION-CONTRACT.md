# Capture presentation, revision 2

User feedback from public source8dfeb04: the ghost moves stiffly, horror music is absent, and capture has no apparent jumpscare. Current implementation only applies a short hit tint/analog cue and maps failure to the same quiet breath cue/cooldown. This revision adds presentation evidence without changing life, economy, movement or AI rules.

`MIQUANG_VERSION` is `cnd-mi-quang-2`; contract revision2. `NETWORK_VERSION` is unchanged. S03 verified both2fb6609 client code and deployed serverf85110d: admission stores the gameplay string and rejects a different version on join; hello/admit/start also compare it. Existing backend can host separate version1/version2 rooms without deployment or environment changes.

## Authoritative life events

The complete host snapshot carries `lifeEvents`, an array of at most3 events retained for the round. Each event has exactly:

- `eventId`: accepted authority penalty ID, unique within the round.
- `actorId`: victim/member ID from the host roster.
- `reason`: `ghost_capture`, `tourist_overprice` or `convoy_hit`.
- `remaining`: remaining shared lives after the event, in order2,1,0.
- `at`: authoritative round time in milliseconds, nonnegative, nondecreasing and not after snapshot elapsed time.

Length equals3 minus current teamLives. Accepted loss appends the event before finish/recovery. Replayed/rejected penalties append nothing. Guests cannot submit life events or claim capture. S03 validates the complete ledger and consumes only authenticated host snapshots; S02/root owns persistence and presentation binding. Do not infer a capture from ghost distance, teleport or life count alone.

On the first authenticated snapshot/reconnect, prime historical event IDs without playing them. Subsequent newly accepted ledger entries play once in order; repeated snapshots and stale rounds do not replay effects. Keep the ledger at terminal state so the final loss still identifies victim and reason.

## Presentation and lifecycle

Only the local victim of `ghost_capture` receives the close-face scene using the supplied ghost asset. Other losses retain appropriate feedback without depicting the main ghost capturing the wrong player. Shared-life caption remains visible to the team. Audio capture sting has its own bounded dedupe/priority and is independent of ordinary breath cooldown; microphone processing and approved vendor call A remain unchanged.

S06 owns actor motion/clip smoothing. S05 owns audible horror bed/tension/sting. S04 owns a bounded capture scene with reduced-motion behavior, complete renderer state restoration and dispose. S02/root binds them from validated events. Raw packet handling is not a view-module responsibility.

Loss state and terminal publish remain immediate. A local visual ending may defer only the end-screen presentation for at most about1.2seconds to let the final capture finish; it must not grant movement, lives, time, resources or a second terminal transition. Renderer/view teardown, replay and background/hidden-page handling must clear pending presentation. Camera/collider/world ghost positions remain authoritative and unchanged.

## Acceptance still required

CPU authority/schema/replay/reconnect and audio/view resource checks precede integration. Actual Game must demonstrate moving ghost, local capture and final-life capture with synchronized sound/visuals; guest and teammate behavior must be checked. Module/studio/OfflineAudio results alone do not establish those Game behaviors. No production promotion until these user-reported regressions are reviewed.
