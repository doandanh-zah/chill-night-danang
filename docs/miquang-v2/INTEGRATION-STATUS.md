# Combined V2 checkpoint — 10 November 2026

Completed-round runtime checkpoint: `972ed1f8ae17b115bbae21f7db154b171e9a604b`. Later reconnect corrections were combined at `a573154` as described below. Hosted CI run [42708202514](https://github.com/doandanh-zah/chill-night-danang/actions/runs/42708202514) passed. This report supersedes the older 4112533 integration summary; owner reports remain source-pinned historical evidence.

## Playable loop verified

Two actual native Metal Games completed a normal-clock cooperative round at this checkpoint. Both won at 1225.367 seconds with the same round ID and two shared lives remaining. The script used ordinary Input and DOM interactions; it did not grant items, money, lives, positions, accelerated time or AI changes.

The retained progression includes finite wood gathering, a typed water sale, stove/pot/fuel/ignition, stock cooking, a complete altar, intercepting the moving bánh-bao vendor, garnish cooking, serving, placing offerings and the six-second hold. Page/console error arrays are empty. Both room leases returned DELETE 204; browser and frontend closed.

Evidence: `/Volumes/ChillNightDev/artifacts/s02-coop-972ed1f-attempt1/report.json` and the adjacent raw actor traces/screenshots. This was two browser contexts on one Mac using a local managed broker and a host-to-host data route. It does not prove eight physical networks, TURN for this full round, human input, microphone clarity or completion time for people.

## Other verified behavior

- At `588b78c`, two actual native Metal Games exercised three normal-AI captures: host, guest, guest; shared lives converged 2/1/0. All 22 structural checks passed. The final victim's supplied-model face lasted 1100.1 ms before the end panel. Root inspected screenshots and decoded video frames. Videos have no audio track. See `S04-CAPTURE-GAME-RESULTS.md`.
- At `fdf6399`, closing one admitted guest data link exercised the actual resume path: new link, unchanged Game/round/player identity, advancing clock/revisions and no rejection. Cleanup revoked leases and closed owned resources. The capture history was empty; capture replay across that resume was not exercised.
- Public preview `26edf62` passed a short two-production-Game test with two fake microphones and bidirectional RTP. Both data and audio selected relay/relay paths. Both served entry hashes matched the pinned build. See `PUBLIC-PREVIEW-20261110.md` for errors and limits.
- Finite fuel, catalog/recipe, 21 item models plus cash visual/two LODs, authority/atomic economy/ritual rules, directed-start headers, capture ledger, audio routing and restrained analog/render policies have source-pinned CPU checks in CI.
- C6 Vietnamese guidance is integrated. Coordinator independently passed its 35 reducer-driven tests and 18 DOM cases with WebGL disabled. The guide is visible in the completed actual Game round. Physical touch and capture-time layout acceptance remain open.

## Open work and release boundary

A later short-step ghost gait is integrated, but the first actual Game recording was inconclusive for visual cadence. S04 completed a matched synthetic comparison: upper-body movement is more visible, but legs still look close/straight. Gait acceptance remains open; see `S04-SYNTHETIC-588-VS90-RESULTS.md`. PR76 (`8cd5a08`) corrects the Low left-calf weighting discrepancy: only45 skin tuples/749 bytes change; geometry, clips, other weights and High stay byte-identical. Coordinator independently passed the actor verifier and five weight/motion/skin tests. Current-hash visual acceptance remains false pending a matched render. Synthetic asset review does not replace Game, human or device verification.

Claude's independent C4/C5 audits are PR69/PR70. They are being reviewed at their exact heads. C4 reports reconnect edge cases. Codex integrated `32eb4b0` (PR73: current-lobby replay and transient membership-check classification) and `963b1c7` (preserve capture during a healthy data rotation). Coordinator verified the combined source with 14 focused Net/Main tests, four C4 real-handler CPU bridge cases and a production build. True-gap history remains silent and final-life timing remains bounded. These fixes have not had another native/public run. Loss of authoritative server sessions still ends the room; admission was not weakened. Two C4 prepared-runner issues and two C5 audit issues remain review findings for Claude. Do not treat all audit findings as fixed. C5's no-ghost reducer timing is not human play time.

The human replacement model is still unselected; the current player is the labeled development fallback. Human listening to the complete mix, trusted public pointer lock/continuous rotation, eight actual Game clients on different networks and representative phone performance remain unverified. A coarse-pointer MIC/pause overlap was reported by C6 and remains assigned for follow-up.

Main and canonical production have not been promoted. Draft PR33 is the assembly review. The current isolated preview deliberately uses an earlier frozen runtime plus the loader retry; it does not yet contain every integration change.

## Storage

The primary WIP checkout is `/Volumes/ChillNightDev/backrooms-game`; the active integration is `/Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261109/integration`. The SSD migration preserved 50 existing worktrees, WIP and Git state with before/after checks. Other projects remain paused on the Mac; no claim is made that all projects have moved. See `/Volumes/ChillNightDev/PROJECTS-LOCATION.md` for Claude's entry point and the volume mount command.
