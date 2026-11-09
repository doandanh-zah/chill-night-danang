# Recorded2fb guest exit: directed start header mismatch

## What is recorded

Exact source `2fb660908656b07246a8d1008ce54080c6fa91ce`; S02's full-round evidence is local managed PeerJS DIRECT, not the public Render/TURN test. Root inspected guest final-1.png and observed the red title message `Ván đã bắt đầu.`. Guest final Game/diagnostics are missing and transportFailure is null; its last canonical sample still had zero rejection/backpressure/state-throttle counters. Do not label this a reproduced rate/backlog/provider failure.

Host final diagnostics retain resume admission at+544190ms after its initial admission; old channel closes1ms later; `_bye` arrives on the newly admitted link27ms after resume. Host rejected/backpressure/stateThrottled counters are all0. This establishes successful same-identity data admission followed by guest-originated leave, not an HTTP new-member rejection. Original guest rejected frame/reason was not retained.

## Exact code mechanism and CPU reproduction

In recorded Main's reconnected callback, the host sends a directed `start` using `net.sendTo(id,{t:'start',seed,roundId,roster,gameplay,mapVersion})`. It includes gameplay/map but **omits network**. Net.broadcast stamps all three canonical fields; recorded Net.sendTo does not. On the guest, the strict STAMPED check converts that start into local `{t:'reject',reason:'version-mismatch'}`. Main's reject handler maps every reason except map/full to `errStarted`, leaves the round and Net.close sends `_bye`.

The synthetic reject does not increment Net's structural/rate rejection counter. It also bypasses the `hostlost` listener where Main retains failureSummary. Therefore `transportFailure:null`, zero rejected counters and the misleading started UI are expected consequences of this path. S02/root should separately retain/map explicit reject reasons before leaveAll; S03 does not edit Main.

`tools/s03-resume-start-repro.mjs` uses the **actual Net implementation and actual unchanged Main reconnect plus guest reject/start callback bodies**, with paired EventEmitter data links and a mocked membership-check response. It does not run a Game, renderer, Vite or network service. Before the fix it reproduces:

1. Guest→host hello with `resume:true`; membership succeeds and host emits `_admit`.
2. Host→guest directed start has no network field.
3. Guest delivery becomes reject/version-mismatch, Main shows the exact observed started string.
4. Guest sends `_bye`; host admits resume then sees bye; both rejection counters0 and no guest hostlost event.

This is a deterministic code defect reproducing the recorded failure signature, not a claim that the original missing guest packet was recovered. Whether the original rotation was triggered by its heartbeat refresh or the host `_ice` path is not retained. The fixture's default ICE lifetime600s and refresh lead60s make a rotation around540s plausible and match the observed timing; that initiating cause remains an inference. A successful21s public smoke did not test this expiry/resume interval.

## Minimal transport correction

Net.sendTo now canonicalizes network/gameplay/map for start/lobby exactly as broadcast does. All receive validation remains strict. No session/server/registry/provider or Game/authority/Main change. Normal action/snapshot/go/ready packets are unchanged.

After correction, the same CPU replay delivers start, the actual same-round Main handler replies ready, the guest remains open, no new round is created and no bye/reject occurs. A corrupted network header still rejects in a separate regression. Three new tests plus prior cases give**55/55 CPU tests PASS**. This is CPU evidence; a further real Game resume/full-round validation is still required and no GPU rerun has occurred here.

Evidence: [recorded sanitized facts](S03-evidence/resume-start-recorded-facts.json), [before](S03-evidence/resume-start-before.json), [after](S03-evidence/resume-start-after.json), [CPU log](S03-evidence/resume-start-tests.txt). Source hashes pin recorded Main/Net and after-fix code. The life-event schema work is on a separate branch from5983896, with no runtime fix mixed into it.
