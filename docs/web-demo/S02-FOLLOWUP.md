# S02 follow-up: authoritative hiding recovery

Base: `origin/main` at `36100423d4b3a17069504c90ff5d4cc43595f05b`, 2026-11-09. Isolated branch `codex/web-demo-s02-followup`, worktree `/private/tmp/chillnight-pr-20261109-162955/s02-followup`. The old S02 branch/proof052991f, original checkout and inherited WIP were not edited. No browser/GPU, provider/account change, paid resource, merge or production deployment.

## Reproduced finding and resulting behavior

If a data link is replaced after the host accepts hide/unhide but before the client receives that event, the forced full snapshot skips its local player row. The client can remain outside while the host says hidden, or keep a hiding controller/overlay after the host says unhidden. Resending interact then cannot reliably escape this drift: the host rejects actions based on its different state. Snapshot rows for remote players also changed hidden flags without rebuilding the occupied-slot map, leaving incorrect hide prompts.

`tools/s02-snapshot-recovery.mjs` uses actual Game.handleRequest/hostEvent/makeSnap/onMessage and actual LocalPlayer methods on a generated level. It deliberately drops hide/unhide event delivery. Before the fix, the first accepted host hide + full snapshot fails `null !== 0` for client.local.hidden; the expected failure transcript is committed. This is a deterministic CPU fixture, not a claim that an actual WAN disconnection was reproduced in this turn.

Game.applySnap now reconciles only host-owned local hiding state through existing hide/unhide handlers (controller, prompt and overlay); ordinary local walking/bike poses remain local. It rebuilds occupied slots from living/unescaped player rows. Older timestamped snapshots are ignored so a stale packet cannot re-enter a hiding spot or rewind elapsed state. Equal timestamps remain accepted because two genuine host sends may occur within one millisecond. Each fresh Game naturally starts without a previous round's timestamp watermark; existing round-seed checks still reject old-round packets.

Repeated identical snapshots do not repeat hiding sounds/actions. Slot identifiers are checked against this level before use. No map/network/render/Vietnam-owned file is changed.

## Verification actually completed

- New actual-Game/LocalPlayer recovery fixture:10 checks pass, covering missed hide/unhide, controller/overlay/prompt recovery, idempotent repeated snapshots, old/equal timestamps, remote slot recovery, departed carrier/drop/re-take with one owner, stale round rejection and local pose preservation. See `s02-evidence/followup-snapshot-recovery.json`.
- Existing `node tools/s02-game-regressions.mjs` passes20 malformed/stale poses,12 invalid requests,20 continuing host frames and3 idempotent party teardowns, and now imports the recovery fixture so the existing CPU CI entry point includes it. Its stdout remains one JSON object.
- `node tools/s02-packets.mjs`, `node tools/s02-main-lifecycle.mjs`, `node tools/s02-quest-logic.mjs` pass. Quest suite covers four seeds × two modes, carrier rules and snapshots; active AI moves9m/catches a target; bounded long-night snapshot6558bytes.
- `npm run build` passes:118 modules,1246.94kB JS/364.38kB gzip; the existing >1200kB bundle warning remains. `git diff --check` passes.

No whole-route E2E was repeated. Browser/GPU testing is deliberately pending while S04 measures rendering. CPU render/DOM spies are limited to infrastructure; host validation, event reduction, snapshot serialization/reconciliation, controller hide/exit and interaction selection execute real code. These tests are not WebGL, real reconnect, WAN, physical-device or performance proof.

## Targeted browser scenario prepared for the next free GPU slot

Use a combined follow-up checkpoint with the existing local two-context S03 fixture and actual main/Game rendering; do not use production for fault injection. Only position fixtures near two real hide spots are needed, no long quest:

1. Have the guest request hide through actual interaction. Drop only the host's corresponding hide event in the test transport wrapper while allowing snapshots. Confirm the guest enters the hiding view, overlay and Unhide prompt via snapshot recovery.
2. Request Unhide and drop only that event. Confirm a later snapshot clears overlay/controller, movement works again, and the spot is free.
3. Drop a remote-player hide/unhide event and confirm occupied prompts repair. Repeated full snapshots must not repeat entry/exit sounds.
4. Reconnect the data link around the same scenario and compare final host/client hidden/occupied state. Tag fixture setup/event loss explicitly. Do not disable rendering, override authority or imply a real WAN outage.
5. Keep the existing carrier-leave/recovery and replay checks targeted; no need to rerun the1367m route absent a new failure.

Root owns this browser slot, exact-head integration and any release. This fix is not deployed and does not close the previously unreproduced production black-occluder issue; an intentional hiding mask is a different state.

## Backlog/handoff audit

Production shipping is already complete at main3610042. The canonical immutable source proof052991f remains unchanged: [production report](https://github.com/doandanh-zah/chill-night-danang/blob/052991f7f166639f39d4906c89980f3ca3b47d49/docs/web-demo/s02-evidence/pr-production-3610042.json), [delivery metadata](https://github.com/doandanh-zah/chill-night-danang/blob/052991f7f166639f39d4906c89980f3ca3b47d49/docs/web-demo/s02-evidence/pr-production-3610042-deployment.json). Those10 DOM checks and their fake-mic/one-machine/native-unlock limits keep their original scope; they were not rerun here. The old report's pending-deploy/public-service lines are historical and are superseded by that proof and this checkpoint note.

Remaining real-device/WAN/human-listening, mobile thermals/frame-time, large black occluder and vendor recording work stays with root/S03/S04/S05. This audit found the specific S02 snapshot recovery defect above; it does not claim an exhaustive security/anti-cheat audit or completion of other owners' gates. Exact commit path scope: `tools/s02-followup-owned-paths.txt`.
