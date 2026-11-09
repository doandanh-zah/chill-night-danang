# C4 browser pass: capture, natural rotation and resume (prepared, not run)

**Status: pending. Never executed.** C4 holds no GPU slot. The evidence level this pass would produce is **actual Game**; nothing in this repository currently carries that label from C4.

Runner: `tools/claude-v2-qa/c4-browser-reconnect.mjs`. Gate and post-run assessment: `tools/claude-v2-qa/c4-browser-policy.mjs`. The default mode prints the plan and opens no browser, server or HTTP connection.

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

## Structural pass criteria (`assessBrowserTrace`)

At least one `data-admitted resumed:true` inside the 45 to 90 s window; no `remote-bye`; same Game instance on both pages; guest never on title or lobby during the round; no duplicate or unattributed face; every face matches a local ghost ledger event; capture cue count equals face count; all three ledger entries agree across pages; no page or console error. The assessment fails closed on any missing field.

## Still not established even if it passes

Face visibility and video continuity need human review (`visualReviewRequired:true`). Playwright video has no audio track, so audio remains a scheduling diagnostic (`humanAudioVerified:false`). Not WAN, physical phones, trusted pointer lock, human microphones or an eight-network-player round. A 120 s lease and a 60 s rotation are not the recorded 540 s run; a wall-clock 9 minute pass is a separate decision for root.

## Overlap to resolve with Codex

Integration commit `fdf6399` adds a Codex actual-Game induced data-link resume case, after this checkpoint. Root should decide whether that case, this natural-rotation pass, or both consume a GPU slot; the C4 runner stays unexecuted until then.
