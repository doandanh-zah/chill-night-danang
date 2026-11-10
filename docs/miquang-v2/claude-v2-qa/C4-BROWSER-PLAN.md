# C4 browser pass: capture, natural rotation and resume (prepared, NOT RUN)

**Status: NOT RUN.** C4 holds no GPU slot and has never launched this script. The only tests of it are CPU module, with a stand-in Playwright. The evidence level this pass would produce is **actual Game**; nothing in this repository currently carries that label from C4.

Runner: `tools/claude-v2-qa/c4-browser-reconnect.mjs` (gate), `tools/claude-v2-qa/c4-browser-pass.mjs` (bounded scenario). Assessment: `tools/claude-v2-qa/c4-browser-policy.mjs`. Budgets and process fallback: `tools/claude-v2-qa/lib/c4-deadline.mjs`. The default mode prints the plan and opens no browser, server or HTTP connection.

## What it answers that CPU checks cannot

| Question | Why CPU evidence is not enough |
|---|---|
| Does a PeerJS DataConnection rebuilt with a refreshed TURN lease resume the same Game? | The C4 suite uses an in-process DataConnection, with no SCTP, ICE or TURN |
| Does an earlier capture stay silent across a real resume, with face and audio both observed? | The face has no WebGL and audio output is a spy at CPU level |
| Does the final-life capture still present once after a real resume? | Same |

## Scenario

One attempt, two contexts, no retry, 180 s scenario, 45 s cleanup, 1000x700, DPR 1, Low, 30 fps. It reuses the shipped S04 observer and S02 navigation for normal Input. The S04 observer controls both players toward the ghost.

The S03-owned loopback service runs with `TURN_TTL_SECONDS=120`. `NetworkSession.refreshIce` refreshes inside 60 s of expiry on a 15 s heartbeat, so the first real rotation falls about 60 to 75 s after session open. The S04 scenario at 588b78c reached captures at 30 s, 67 s and 78 s, which places a natural rotation inside the capture sequence. The runner does not call `refreshIce` or `recoverHost` and does not patch Net, Game or packets. The only page additions are the S04 observer and a read-only tracker.

## Required before launch

1. Exact 40-hex checkpoint, pristine worktree, and a root grant equal to it: `C4_BROWSER_SOURCE_ROOT`, `C4_BROWSER_SOURCE_REF`, `C4_BROWSER_GPU_GRANT`.
2. A reviewed S03 fixture JSON and its SHA256: `C4_BROWSER_FIXTURE`, `C4_BROWSER_FIXTURE_SHA256`. It must declare `owner: "S03"`, `requireRelayReady: true`, `iceTtlSeconds: 120`, loopback `serviceUrl` and `frontendOrigin`. Service lifecycle stays with S03. **This fixture does not exist yet**; S03 confirmed 600 s TTL only.
3. `C4_BROWSER_OUT`, outside the served source.
4. Native Chromium/Metal availability on the granted machine.

```sh
C4_BROWSER_SOURCE_ROOT=/absolute/pristine/worktree \
C4_BROWSER_SOURCE_REF=<40-hex> C4_BROWSER_GPU_GRANT=<same 40-hex> \
C4_BROWSER_FIXTURE=/absolute/fixture.json C4_BROWSER_FIXTURE_SHA256=<64-hex> \
C4_BROWSER_OUT=/Volumes/ChillNightDev/artifacts/c4-browser-1 \
node tools/claude-v2-qa/c4-browser-reconnect.mjs --run
```

## Verdict (`assessBrowserTrace`)

| Verdict | Meaning | `structuralPassed` | Exit |
|---|---|---|---|
| `passed` | No defect, every local capture presented | true | 0 |
| `inconclusive-silent-history` | No defect, but at least one capture was legitimately not presented, so its presentation is unproven | false, with empty `failures` | 3 |
| `failed` | Any failure below | false | 1 |

Required for no failure: at least one `data-admitted resumed:true` inside the 45 to 90 s window; no `remote-bye`; same Game instance on both pages; guest never on title or lobby during the round; three ghost entries in the ledger, a final-life entry, known victims, and agreement across pages; no page or console error.

Completeness: **every local-victim ghost capture, including the final life, needs one face and one attributed capture cue**, and the page's cue total must equal the presented count. A face without a local ledger event fails.

Intentional silence is separate and needs positive evidence, or the capture counts as missing. The tracker must record a gap with a close time: `data-gap` (current host link closed, `lifePresentationNeedsPrime` observed) or `background` (`document.hidden` observed). The capture's first ledger arrival must fall inside the gap or within 1500 ms after it. A make-before-break rotation is not a gap. A silent capture that still cued fails. `presentation.<actor>` and `silentHistory` list each case; silent captures are never counted as presented.

## Budgets and cleanup

The 180 s scenario budget starts before Vite and covers launch and play. The 45 s cleanup budget follows it: 37 s for graceful steps and 8 s reserved for the process fallback and the final report. Worst-case wall time is about 225 s.

Each external call (`page.evaluate`, screenshot, context close, video finalization, browser, server and Vite close) is raced against its budget and a per-step limit (`plan.stepLimits`), because checking a deadline before an await cannot stop a hung await. Once a budget is spent, no new call starts. Synchronous `git` checks carry their own 10 s child timeout.

After graceful steps the fallback signals only processes this runner launched: a direct child adopted by PID and start time, plus its descendants. SIGTERM, then SIGKILL. A reused PID is not signalled, and no process is matched by name. If the process table cannot be read, only Node's own child handle is killed.

`report.json` is written atomically at each phase and during the round. A timed-out run keeps partial traces (`partialTraces`, `partialAssessment`), final screenshots if they complete, partial recordings in `recording-temporary`, and an `artifacts` list. Timed-out runs never get a pass: exit is 1 unless the outcome is `completed` and cleanup needed no fallback.

**Untested until a granted run:** that Playwright's `launchServer().process()` is a direct child of this Node process. If it is not, adoption is refused and recorded in `cleanup.ownedRefused`, the fallback then does nothing, and the browser would need manual cleanup. Check this first on the granted machine.

## Still not established even if it passes

Face visibility and video continuity need human review (`visualReviewRequired:true`). Playwright video has no audio track, so audio remains a scheduling diagnostic (`humanAudioVerified:false`). Not WAN, physical phones, trusted pointer lock, human microphones or an eight-network-player round. A 120 s lease and a 60 s rotation are not the recorded 540 s run; a wall-clock 9 minute pass is a separate decision for root.

## Overlap to resolve with Codex

Integration commit `fdf6399` adds a Codex actual-Game induced data-link resume case, and Codex S03 is preparing an actual network run. Root should decide whether that case, this natural-rotation pass, or one shared turn consumes the GPU slot. The C4 runner stays NOT RUN until then.
