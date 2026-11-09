# S02 F3 — preserve live capture through healthy data rotation

Scope: CPU follow-up to C4 PR69/head ef350a1010e211636ff890afcfaefe8ee2be08db against source972ed1f8ae17b115bbae21f7db154b171e9a604b. The run2 freeze and successful co-op artifacts remain untouched. Runtime change is confined to main.js wireNetworkStatus (the former line436); no Game, Net, S03 reconnect-start/lobby handler, reader, schema, authority, audio, render, actors or C6 files changed. F1/F2/F5 remain S03's scope.

## Reproduction and correction

C4's two FINDING F3/F3b characterization cases reproduce the defect on972: recoverHost begins a make-before-break rotation while the existing admitted host connection is open and still delivers authenticated full snapshots. Main nevertheless calls resetLifePresentationBaseline at both reconnecting-data and joined/resumed. That cancels a live face and makes the next accepted life event silent. The own expected-correctness bridge initially fails2/2 on the unmodified freeze: missing local face/capture cue, and two unexpected cancellations. Original red log is retained; it is a failed correctness check, not a passing runtime result.

Main now tracks a real guest data gap per Net session. A reconnecting-data status primes only if the current host connection is actually closed. The existing sanitized data-channel-closed transport event also marks a gap if the current host connection is closed, including a link lost while a healthy replacement attempt is pending. Repeated gap notifications do not repeatedly cancel the same presentation. At admitted joined/resumed, only a remembered real gap re-primes the next authenticated full snapshot. In a healthy swap Net installs the new open host connection before closing the previous one, so the old close does not mark a gap. Stale Net sessions remain ignored.

A healthy same-round rotation therefore keeps the existing reader ledger and active reveal, so new authenticated events play once and retransmits stay silent. Initial guest history, background/foreground baseline handling, true-gap missed history and wrong-host/round/rewritten-ledger rejection remain with the unchanged Game/S03 reader. The local-victim boundary and1100ms final-life UI watchdog are unchanged; terminal authority/time/lives are never delayed for presentation. This clarifies the presentation distinction between a seamless transport swap and a loss of live data, without changing room admission or any wire protocol/version.

## Checks actually completed

-44/44 existing S02 Main/Game/authority/local-threat regressions pass. The main status case now verifies healthy swaps preserve presentation, real close gaps prime, and stale sessions do nothing.
-4/4 expected-correctness bridge cases against unmodified reviewed C4 harness pass: live capture on a healthy old link; active face through real admitted rotation; final-life reveal retained with immediate lost/finished and a single bounded end; link loss during a pending replacement silently primes missed history and a later capture plays once.
-9/9 C4 presentation cases pass against this source, including local-victim/team routing, non-ghost exclusions, final-life delay/watchdog, replay, background, teardown and reduced motion.
-Production Vite build and Node syntax pass. Log files and source/QA pins are under s02-evidence/healthy-rotation-cpu/.

The C4 bridge executes complete actual Main handlers in per-client VMs, real Net/NetworkSession/loopback network service, actual Game/authority/AI and real capture signal. PeerJS data transport, DOM, renderer and audio output are fixture substitutes; victim poses/clock advancement are labelled CPU inputs. Counts and source routing are proven, not real WebRTC continuity, shaders/face visibility, physical microphone/voice, listening or actual Game acceptance. No browser/GPU/public/provider/deployment action was run. The unchanged original C4 FINDING tests intentionally assert the old defects and are not counted as passing correctness tests after the fix.

Own bridge test is optional unless the separate reviewed C4 fixture root/loader is supplied; default skips are not counted as these4 passes. Reproduction command (set C4_SOURCE_ROOT to the checkout being tested):

```sh
S02_C4_QA_ROOT=/Volumes/ChillNightDev/backrooms-game/.claude/worktrees/miquang-c4 \
C4_SOURCE_ROOT=/Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261110/s02-capture-rotation \
node --import /Volumes/ChillNightDev/backrooms-game/.claude/worktrees/miquang-c4/tools/claude-v2-qa/lib/register.mjs \
  --test --test-force-exit tools/s02-rotation-c4.test.mjs
```

The independent C4 tree was checked at ef350a1 with no fixture-source diff. Root owns combining this small status-consumer fix with S03's separate work and any later actual rotation/capture grant. No new actual co-op/GPU claim supersedes the independently source-pinned972 win.
