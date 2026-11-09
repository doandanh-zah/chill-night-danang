# Recorder diagnosis after the one authorized attempt

No additional browser/GPU/network attempt. Original result JSON remains byte-identical. GPU was released before this CPU investigation.

## What the existing evidence establishes

- Sole attempt began2026-11-09T19:06:54.511Z, completed19:07:11.499Z; recorded wall17,005ms includes cleanup. Source8dfeb0476515f70495fa73d6bd892683ee763293; harnessa934bcad17ea69ea187140a463f571f1ca17800f.
- Both production titles, room201s, two-player lobbies, data relay/relay UDP, two generated mic tracks and bidirectional relay RTP were observed before Start. The final successful native observation saw host lobby /guest loading and no active Game HUD. Host Start was dispatched through the actual UI.
- The failure string `metrics-timeout` comes from the harness's1800ms `bound(page.evaluate(...getStats...))`, not from a captured Game exception or network error. That owned observation deadline rejected and aborted the scenario. The cause of the pending browser evaluation is unproven; synchronous scene/shader work is only a possible explanation.
- The original recorder did not timestamp events or change the stage to cleanup. Therefore its two `start-two-games` console labels do not establish those messages occurred before cleanup. Both message hashes exactly match the public standard `Failed to load resource: the server responded with a status of 401 ()`. Two session-api401 responses and successful lease revocation are recorded. This is consistent with own cleanup/revocation; exact message timing cannot be recovered. Zero pageerror events were retained. No hidden raw exception was saved beyond these hashes.

The available logs establish **a recorder abort while attempting to observe game startup**. They do not establish a Game/network startup failure, and they do not establish successful two-Game startup.

## Separate harness-only correction

- `tools/s03-production-recorder.mjs` supervises at most one pending native probe. Polling returns pending without creating extra evaluate/getStats operations. A temporary delay beyond1800ms can finish normally; a15s gap is a distinct recorder failure. The global103s scenario /120s wall budget and separate HTTP/RTC volume watchers remain.
- Explicit stage/event/diagnostic times, pending/completed probe duration and last successful sample time distinguish construction/observation/cleanup. Future console/page errors retain bounded public message excerpts after redacting credentials, room/peer identifiers, URL queries, SDP/candidates and IPs, plus their fingerprint. Known own admission secrets live only in memory for redaction.
- Cleanup stops the supervisor so a late reply cannot overwrite post-cleanup evidence. Native evaluation rejection, prolonged pending observation and actual browser diagnostic errors are separate records.
- Five meaningful CPU regressions cover a2400ms logical delay surviving the old1800ms boundary with one invocation, a permanent15s gap, actual native rejection, ignored late completion after stop, and actionable public text with sensitive content removed. These simulate recorder behavior; none implies physical media, GPU or production Game acceptance.

This fix is not a rerun and does not upgrade the original incomplete result. A further live attempt needs a fresh grant while the GPU is free.
