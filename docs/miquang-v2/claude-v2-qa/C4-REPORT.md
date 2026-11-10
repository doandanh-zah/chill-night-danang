# C4: capture presentation and reconnect QA

Current checkpoint for all CPU results below: source at `1403b2eb` on branch `codex/miquang-v2-claude-c4` (`src/**` and `server/**` identical to integration `a615635`, which contains `32eb4b0` and `963b1c7`). Pull request: https://github.com/doandanh-zah/chill-night-danang/pull/69. The historical findings were first reproduced at `d554c53d7d8067fc8e85d1569ea400967f9f1a10`, and that source is still executed by `c4-historical.test.mjs`.

Owned changes only: `tools/claude-v2-qa/**`, `docs/miquang-v2/claude-v2-qa/**`. No runtime, provider, env or deployment change. **No browser, GPU, Vite or WebRTC was run by C4.** The prepared browser script remains **NOT RUN**.

## Result by evidence level

| Evidence level | Result |
|---|---|
| CPU module | **80/80 pass** |
| OfflineAudio | **0 run, pending** (needs a browser context) |
| isolated render | **0 run, pending** |
| actual Game | **0 run by C4, pending** (runner prepared, see `C4-BROWSER-PLAN.md`) |

The 80 CPU tests are not one kind of evidence:

| Group | Tests | Source executed | What a pass means |
|---|---|---|---|
| Current behaviour (`c4-audio-signal`, `c4-ledger`, `c4-presentation`, `c4-reconnect`, `c4-exits`) | 53 | current checkpoint | routing, authority and counts on today's code |
| Historical (`c4-historical`) | 4 | `d554c53` complete `src`, `server`, map data | the old F2, F3, F3b and F5 defects remain reproducible at that old commit; says nothing about today's code |
| Recorded-defect control (`c4-control`) | 5 | `main.js`/`net.js` at `2fb6609`, `3aacaee`, current | which source closes the recorded guest exit |
| Prepared browser runner (`c4-browser-policy`, `c4-browser-deadline`) | 18 | runner code with a stand-in Playwright and real spawned Node processes | the assessment and the budgets behave as specified; **not browser evidence** |

Codex's actual Game records (`S04-CAPTURE-GAME-RESULTS.md`, and the local two-Game win) were read but not re-executed, and are not counted here.

CPU module here means: complete `src/main.js` in a VM per client, real `Net`, `NetworkSession`, `server/network.mjs` on loopback, real `Game` constructor and handlers, `GameAuthority`, `MonsterAI`, generated level, real economy, ritual, street and network modules. Substituted: PeerJS DataConnection, DOM, renderer/post/voice, audio output (spy), and capture view (real `createCaptureSignal`, no WebGL). It establishes routing, authority and counts. It does not establish WebRTC behaviour, shader output, visibility or audible sound.

Mutation controls, all in patched copies outside the repository (`evidence/mutation-summary.txt`):

- Original six runtime mutations at `d554c53` (27 relevant tests each): reader never primes 3 fail, reader replays the ledger 8 fail, face for every viewer 2 fail, Main skips the reconnect baseline 1 fails, authority loses eventId dedupe 1 fails, Main shows the end panel without deferring 2 fail. Not re-run on the new checkpoint.
- New expected-correctness tests pointed at the `d554c53` source (`C4_SOURCE_ROOT`): 7 of 11 fail, as they should. The 4 that pass are the behaviours the fixes kept unchanged: 401, 403 and `allowed:false` report `unauthorized`, and a dead link during a pending replacement primes silently.
- Seven mutations of the new policy and deadline code: each detected (1 to 5 tests fail each). Covers an unreported missing face, per-capture cue attribution dropped, silent history counted as a pass, a budget that does not race, a no-op fallback, adoption of a non-child, and traces cut to the observer's last 16 events.

## Checked and passing (CPU module, current checkpoint)

- **Authority**: exact-keyed events, remaining 2, 1, 0, retained at terminal; replayed IDs spend nothing; grace, wrong-time, unknown reason/actor and post-terminal penalties do not append; guest actions cannot carry or request a loss through the real host gate; 15 malformed ledger shapes refused by the wire validator.
- **Reader**: first receive silent; appended entries once in order; refused replay, regressing clock, rewritten history, wrong host/round, roster drift; refused input never moves the cursor.
- **Presentation**: real AI-generated capture on host and guest in a 3-client room gives face and capture cue to the victim only, generic cue and caption to teammates; non-ghost losses never create a face; reduced motion removes kick, tear and flash.
- **Final life**: terminal state immediate and once; authority frozen during the reveal; victim's end panel deferred by real frames and by the 1100 ms watchdog with no frames; teammate panel immediate; leaving clears the pending panel.
- **Anti-replay**: retransmitted frames, newer revisions with the same ledger, directed start, ready round-trip, and two rotations all leave face count, cue count and lives unchanged. A capture missed during a gap is primed silently, then the next capture plays once. An action retransmitted over a new link returns `action-replayed`.

## Reconnect defect

**Reproduced**: with `main.js` and `net.js` extracted from `2fb6609`, a rotation resumes, the directed `start` has no `network` header, the guest shows the exact recorded title `Ván đã bắt đầu.`, sends `_bye` on the new link, both rejected counters stay 0 and the host trace is admission then remote-bye. This is reproduced for **both** initiating paths: guest heartbeat refresh and host `_ice`.

**Fix verified**: `net@3aacaee` alone closes the path, and the `reconnected` handler in `src/main.js` also sends `network` itself, so either side alone suffices. At the checkpoint, guest rotation, host `_ice`, concurrent rotation, four repeated rotations and a hard link loss inside the 12 s grace all keep the same Game with no `_bye` or `reject`.

**Timing**: real `NetworkSession` with the shipped 600 s TTL and 15 s heartbeat refreshes ICE at exactly 540 s after session open. The recorded guest left at 541.26 s while the host continued to 672.86 s, which is consistent with that first refresh but does not prove it.

**Unknown, not inferred**: which side initiated the recorded rotation. Both produce the same signature, so the recorded traces cannot separate them. The retained host trace also jumps from link 1 to link 3 with no entry for link 2; what link 2 was is not recorded. No wall-clock 9 minute run and no real WebRTC resume were performed by C4.

**The screen is the title, not the lobby.** In the recorded run and in every exit below, the guest lands on title. The only path to the actual lobby is the host's Again button (`lobbyback`), confirmed by test.

### Other ways out of a round that remain (reproduced, CPU module)

| Exit | Trigger | Lands on | `lastTransportFailure.reason` |
|---|---|---|---|
| A | Link dead and 3 resume attempts dropped (10 s budget) | title, host lost | `host-recovery-exhausted` |
| B | Heartbeat 401 after member removal | title, host lost | `session-expired` |
| C | Network service restart, data links healthy (F1, documented fail-closed limit) | title, **all clients** | `session-expired` |
| D | Host sees close, guest does not; 12 s grace ends | title | `session-expired` |
| E | Member-check outage during real link loss | title | `host-recovery-exhausted` |
| F | Corrupted stamped header | title, version message | `applicationReject: version-mismatch` |

A healthy make-before-break rotation during the same member-check outage keeps the guest playing. How often A, C, D or E occur on real networks and on the free Render backend is unknown.

## Findings

Repro for all: `node --import ./tools/claude-v2-qa/lib/register.mjs --test --test-force-exit --test-name-pattern="<name>" tools/claude-v2-qa/*.test.mjs`. Paths and lines in the "as found" column are at `d554c53`. Every status below is CPU module.

| ID | Severity as found | As found at `d554c53` | Status on current checkpoint | Current test | Historical test |
|---|---|---|---|---|---|
| F1 | Medium | `src/net.js:82`, `src/web-demo/network/session.js:78`: service restart empties in-memory rooms; next heartbeat 401 removes every client within 15 s | **Documented fail-closed limit, not a bug to fix here.** Unchanged; no new admission is invented | `exit C, F1 documented limit` | none needed, behaviour unchanged |
| F2 | Medium | `src/main.js:569`: `!activeRoundId` returned early; guest resuming after Again received nothing and stayed on a dead round showing a stale life | **Fixed by `32eb4b0`.** Guest receives `lobbyback` then `lobby` with the current roster, the dead Game is gone, and the host can start a next round with that guest at 3 lives | `F2 expected` | `FINDING F2` |
| F3 | Low | `src/main.js:436`: a healthy rotation primed the next snapshot, so a live capture got no face or cue | **Fixed by `963b1c7`.** A live capture during a pending healthy rotation plays exactly once and a later snapshot does not replay it | `F3 expected: a live capture` | `FINDING F3` |
| F3b | Low | Same line: a rotation cancelled a face already on screen | **Fixed by `963b1c7`.** Cancel count unchanged, face still active, same Game | `F3 expected: a completed healthy rotation` | `FINDING F3b` |
| F4 | Info | `src/miquang/audio/index.js:66`: `start()` after `stop()` clears IDs. Not reachable today | Unchanged, still characterized | `FINDING F4` | none needed |
| F5 | Low | `src/net.js:134-135`: any member-check failure was sent as `unauthorized` | **Fixed by `32eb4b0`.** Network errors, HTTP 408, 429 and 5xx send `network-service-unavailable`; 401, 403 and `allowed:false` stay `unauthorized`. A later attempt can resume the same Game | `exit E, F5 expected`, `F5 expected` (6 tests) | `FINDING F5` |

Audit boundary for F3: a real link loss while a replacement is pending still primes silently and the next capture plays once (`F3 expected, boundary`). F5 boundary: an outage lasting all 3 attempts still ends the round at title with `host-recovery-exhausted`. That is the bounded fail-closed path, not a regression.

No new runtime defect was found on the current checkpoint.

## Prepared browser runner corrections (PR #69 review, CPU module only)

The runner was reviewed but never launched, so none of these faults affected any recorded result.

| Issue | Correction | Test |
|---|---|---|
| All three captures with `events: []` and cue 0 gave `structuralPassed: true` | Every local ghost capture, final life included, needs its own face and its own attributed cue | `all three ghost captures with no face events` |
| Silent history could not be told apart from a missing face | A capture is excused only by a recorded gap with positive evidence and a first arrival inside it. Result is `inconclusive-silent-history`: empty `failures`, `structuralPassed: false`, exit 3 | `history primed after a real gap`, `silence is only excused by positive evidence` |
| 180 s and 45 s were not enforced around hung awaits; `cleanupMs` unused | Every external call is raced against its budget; new work is refused once spent | `a page.evaluate that never returns`, `hung screenshot, video finalization` |
| No process fallback | Direct children only, identified by PID and start time, plus descendants; SIGTERM then SIGKILL. Unrelated processes are not touched | same, plus `the fallback refuses anything` |
| Partial evidence could be lost | `report.json` written atomically through the run; partial recordings kept and listed | same |
| Found during this work: the trace read used the observer's `status()`, capped at the last 16 events, which would have dropped early faces | Reads the observer's full `export()` events | `reads every event rather than the last 16` |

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
| Browser pass | Prepared at `tools/claude-v2-qa/c4-browser-reconnect.mjs`, **NOT RUN**. Needs a GPU grant from Codex and an S03 fixture with 120 s TTL that does not exist yet. Adoption of the real Playwright browser process is untested |

## Commands

```sh
cd /Volumes/ChillNightDev/backrooms-game/.claude/worktrees/miquang-c4
node --import ./tools/claude-v2-qa/lib/register.mjs --test --test-force-exit tools/claude-v2-qa/*.test.mjs
node tools/claude-v2-qa/c4-browser-reconnect.mjs   # prints plan, launches nothing
```

The suite extracts `2fb6609`, `3aacaee` and `d554c53` under `/Volumes/ChillNightDev/tmp/c4` (override with `C4_TMP`). Logs: `evidence/cpu-run.txt`, `evidence/mutation-summary.txt`.

Harness limits worth knowing when reading a result: all clients in one process share `document`, so per-client hidden state uses `Game.setPresentationForeground`; ghost positions are placed by the harness while the AI, line of sight, grace and authority remain shipped code; simulated time is paced to stay inside the real 240-frame state budget, and `ghostCapture` throws if it is ever exceeded.
