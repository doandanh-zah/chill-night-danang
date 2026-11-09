# C4: capture presentation and reconnect QA

Tested checkpoint: `d554c53d7d8067fc8e85d1569ea400967f9f1a10`, branch `codex/miquang-v2-claude-c4`. Pull request: https://github.com/doandanh-zah/chill-night-danang/pull/69.

The integration branch has moved on (`848efef` at time of writing, with the checkpoint as its ancestor). `git diff d554c53 848efef` is empty for `src/net.js`, `src/main.js`, `src/game.js`, `src/web-demo/network/**`, `src/miquang/network/**`, `src/miquang/gameplay/authority.js`, `src/miquang/render/capture-signal.js`, `src/miquang/audio/index.js` and `server/network.mjs`. All results below are for the pinned commit.

Owned changes only: `tools/claude-v2-qa/**`, `docs/miquang-v2/claude-v2-qa/**`. No runtime, provider, env or deployment change. No browser or GPU work was run.

## Result by evidence level

| Evidence level | Result |
|---|---|
| CPU module | **54/54 pass** |
| OfflineAudio | **0 run, pending** (needs a browser context) |
| isolated render | **0 run, pending** |
| actual Game | **0 run by C4, pending** (runner prepared, see `C4-BROWSER-PLAN.md`) |

Codex's actual Game record at 588b78c (`S04-CAPTURE-GAME-RESULTS.md`) was read but not re-executed, and is not counted here.

CPU module here means: complete `src/main.js` in a VM per client, real `Net`, `NetworkSession`, `server/network.mjs` on loopback, real `Game` constructor and handlers, `GameAuthority`, `MonsterAI`, generated level, real economy, ritual, street and network modules. Substituted: PeerJS DataConnection, DOM, renderer/post/voice, audio output (spy), and capture view (real `createCaptureSignal`, no WebGL). It establishes routing, authority and counts. It does not establish WebRTC behaviour, shader output, visibility or audible sound. The 54 includes 3 policy tests of the browser runner, which are not browser evidence.

Mutation control (patched copies outside the repo, 27 relevant tests each): six runtime defects were each detected. Reader never primes: 3 fail. Reader replays the ledger: 8 fail. Face for every viewer: 2 fail. Main skips the reconnect baseline: 1 fails. Authority loses eventId dedupe: 1 fails. Main shows the end panel without deferring: 2 fail. See `evidence/mutation-summary.txt`.

## Checked and passing (CPU module)

- **Authority**: exact-keyed events, remaining 2, 1, 0, retained at terminal; replayed IDs spend nothing; grace, wrong-time, unknown reason/actor and post-terminal penalties do not append; guest actions cannot carry or request a loss through the real host gate; 15 malformed ledger shapes refused by the wire validator.
- **Reader**: first receive silent; appended entries once in order; refused replay, regressing clock, rewritten history, wrong host/round, roster drift; refused input never moves the cursor.
- **Presentation**: real AI-generated capture on host and guest in a 3-client room gives face and capture cue to the victim only, generic cue and caption to teammates; non-ghost losses never create a face; reduced motion removes kick, tear and flash.
- **Final life**: terminal state immediate and once; authority frozen during the reveal; victim's end panel deferred by real frames and by the 1100 ms watchdog with no frames; teammate panel immediate; leaving clears the pending panel.
- **Anti-replay**: retransmitted frames, newer revisions with the same ledger, directed start, ready round-trip, and two rotations all leave face count, cue count and lives unchanged. A capture missed during a gap is primed silently, then the next capture plays once. An action retransmitted over a new link returns `action-replayed`.

## Reconnect defect

**Reproduced**: with `main.js` and `net.js` extracted from `2fb6609`, a rotation resumes, the directed `start` has no `network` header, the guest shows the exact recorded title `Ván đã bắt đầu.`, sends `_bye` on the new link, both rejected counters stay 0 and the host trace is admission then remote-bye. This is reproduced for **both** initiating paths: guest heartbeat refresh and host `_ice`.

**Fix verified**: `net@3aacaee` alone closes the path, and at the checkpoint `main.js:569` also sends `network` itself, so either side alone suffices. At the checkpoint, guest rotation, host `_ice`, concurrent rotation, four repeated rotations and a hard link loss inside the 12 s grace all keep the same Game with no `_bye` or `reject`.

**Timing**: real `NetworkSession` with the shipped 600 s TTL and 15 s heartbeat refreshes ICE at exactly 540 s after session open. The recorded guest left at 541.26 s while the host continued to 672.86 s, which is consistent with that first refresh but does not prove it.

**Unknown, not inferred**: which side initiated the recorded rotation. Both produce the same signature, so the recorded traces cannot separate them. The retained host trace also jumps from link 1 to link 3 with no entry for link 2; what link 2 was is not recorded. No wall-clock 9 minute run and no real WebRTC resume were performed by C4.

**The screen is the title, not the lobby.** In the recorded run and in every exit below, the guest lands on title. The only path to the actual lobby is the host's Again button (`lobbyback`), confirmed by test.

### Other ways out of a round that remain (reproduced, CPU module)

| Exit | Trigger | Lands on | `lastTransportFailure.reason` |
|---|---|---|---|
| A | Link dead and 3 resume attempts dropped (10 s budget) | title, host lost | `host-recovery-exhausted` |
| B | Heartbeat 401 after member removal | title, host lost | `session-expired` |
| C | Network service restart, data links healthy | title, **all clients** | `session-expired` |
| D | Host sees close, guest does not; 12 s grace ends | title | `session-expired` |
| E | Member-check outage during real link loss | title | `host-recovery-exhausted` |
| F | Corrupted stamped header | title, version message | `applicationReject: version-mismatch` |

A healthy make-before-break rotation during the same member-check outage keeps the guest playing. How often A, C, D or E occur on real networks and on the free Render backend is unknown.

## Findings (all reproduced, all CPU module, checkpoint d554c53)

Repro for all: `node --import ./tools/claude-v2-qa/lib/register.mjs --test --test-force-exit --test-name-pattern="<name>" tools/claude-v2-qa/*.test.mjs`

| ID | Severity | Path:line | Expected | Actual | Test name |
|---|---|---|---|---|---|
| F1 | Medium | `src/net.js:82`, `src/web-demo/network/session.js:78` | Healthy data links survive a room-service restart, or the party gets a recovery path | Service restart empties in-memory rooms; next heartbeat 401 removes every client within 15 s | `exit C` |
| F2 | Medium | `src/main.js:569` | A guest resuming after the host pressed Again gets the terminal state or the lobby | `!activeRoundId` returns early; guest receives no start, go, lobby or snapshot, stays on a dead round showing a stale life, link healthy so no hostlost fires | `FINDING F2` |
| F3 | Low | `src/main.js:436` | A live capture during a healthy rotation plays once; a face on screen finishes | `reconnecting-data` and `joined resumed` on a make-before-break rotation mark the next snapshot silent and cancel the running scene. A real capture on that snapshot gets no face or cue; a face in progress is cut off | `FINDING F3`, `FINDING F3b` |
| F4 | Info | `src/miquang/audio/index.js:66` | Stable-ID dedupe holds for the round, as S05 describes | `start()` after `stop()` clears IDs, so the same ID plays again and `captureCount` resets. Not reachable today because the reader never re-emits | `FINDING F4` |
| F5 | Low | `src/net.js:134-135` | A transient service failure during resume is not an authorization refusal | The catch sends `unauthorized`, consuming one of 3 attempts; with a dead link the guest leaves | `exit E` |

F3 window: one snapshot period (at most about 200 ms) on each of the two status events per rotation, per client.

## Needs integration (not reproduced, not claimed)

- Real PeerJS close semantics during make-before-break, including whether exit D's asymmetry occurs.
- Whether the free backend restarts mid-round (F1 frequency).
- A real TURN-lease rotation in actual Game, including a wall-clock 540 s run.

## Pending, not stubbed to a pass

| Item | State |
|---|---|
| `createCapturePresentation` WebGL path, face visibility, restore, reduced motion on GPU | isolated render and actual Game, pending |
| Capture sting and horror bed as sound | OfflineAudio and human listening, pending. CPU only proves routing and dedupe |
| Stiff ghost motion (user report) | **Not checked by C4**, outside this brief's module checks |
| Voice across resume | Not checked; Voice is stubbed in this harness |
| World fuel in the round | Excluded from the harness (`cityFuel`/`worldFuel` not provided) |
| Browser pass | Prepared at `tools/claude-v2-qa/c4-browser-reconnect.mjs`, never run. Needs a GPU grant and an S03 fixture with 120 s TTL that does not exist yet |

## Commands

```sh
cd /Volumes/ChillNightDev/backrooms-game/.claude/worktrees/miquang-c4
node --import ./tools/claude-v2-qa/lib/register.mjs --test --test-force-exit tools/claude-v2-qa/*.test.mjs
node tools/claude-v2-qa/c4-browser-reconnect.mjs   # prints plan, launches nothing
```

The suite extracts `2fb6609` and `3aacaee` under `/Volumes/ChillNightDev/tmp/c4` (override with `C4_TMP`). Logs: `evidence/cpu-run.txt`, `evidence/mutation-summary.txt`.

Harness limits worth knowing when reading a result: all clients in one process share `document`, so per-client hidden state uses `Game.setPresentationForeground`; ghost positions are placed by the harness while the AI, line of sight, grace and authority remain shipped code; simulated time is paced to stay inside the real 240-frame state budget, and `ghostCapture` throws if it is ever exceeded.
