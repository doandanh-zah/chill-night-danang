# S03 natural idle → wake acceptance

**09 Nov 2026, 21:30:59–21:31:12 Asia/Saigon (14:30:59–14:31:12 UTC): PASS.** The existing Free service woke from an observed natural spun-down state; the client cancelled its initial pending readiness request, then retried successfully. First readiness request → ready took **13,004 ms**. This closes the previously unmeasured natural wake check for one observation; it does not establish a latency distribution or browser UI acceptance.

## How sleep was established without waking the app

The [current Render Free reference](https://render.com/docs/free#automatic-robotstxt-responses), retrieved and read on 09 Nov, documents an edge-generated disallow-all `/robots.txt` response while a Free service is spun down. It explicitly says this request does not reach/wake the app. When active, the path reaches the app normally.

Before any readiness/health call, `/robots.txt` returned **200 text/plain** and the exact standard disallow-all signature. The Node app has no robots route; after readiness the same path returned its **404 Cannot GET /robots.txt** response. Thus the pre-check is evidence of real provider sleep, rather than merely a slow warm endpoint. Render metrics returned empty instance/request arrays, not zeros; those were not treated as sleep proof. The latest deploy still reports live, which is a deploy status, not evidence of a running process.

The room registry is in process memory. Observed spin-down therefore means no live in-process room/session remained at that instant. No rooms were enumerated/deleted, and no restart, suspension, config change, deploy or synthetic keepalive was used to force the condition. Another user could connect after the observation; this read-only test would not interrupt that session.

## Measured client sequence

The [read-only harness](../../tools/s03-idle-wake.mjs) imports the actual `NetworkSession` from main `36100423d4b3a17069504c90ff5d4cc43595f05b`. It makes only readiness GETs after confirming sleep; it never calls open/create/join. A guard rejects other paths/methods. It uses the production client's 90 s readiness deadline, individual 10 s request timeout, 2 s poll delay and an outer 105 s wall guard.

| Step | Result |
|---|---|
| Non-waking robots check | Provider sleep signature, 200 |
| First GET /readyz | Cancel issued after ~752 ms; request aborts; warmup rejects `closed` |
| Cancel completion | **7 ms** after close was issued; no admission POST |
| Fresh client retry, first GET | **10,003 ms**, `TimeoutError` while the service wakes |
| Fresh client retry, second GET | After 2 s poll wait, **200** in 238 ms; `service-ready` |
| Retry duration | **12,245 ms**, within 90 s deadline |
| First wake request → ready | **13,004 ms** |
| Whole harness | **13,189 ms**, below 105 s hard wall |

[Sanitized proof](S03-evidence/idle-wake.json) records timestamps, request durations, phases, source hashes and provider identity. No room codes, bearer/ICE credentials, SDP, candidate IPs or account secrets are recorded.

The existing [six session tests](S03-evidence/idle-wake-session-tests.txt) were rerun on this main-based worktree: **6/6 pass**, covering delayed readiness, cancellation during GET/sleep, total deadline, missing relay and never retrying an allocating POST. The real observation exercised one individual timeout followed by retry; it did **not** deliberately exhaust the public 90 s deadline. That deadline's failure behavior remains local controlled-test evidence.

## Runtime and limits

Existing service **https://chillnight-network-test-20261109.onrender.com**, `srv-dbopuu1srm7s73cogkn0`, workspace **zah**. Provider readback: Free / one configured instance / auto deploy off; latest deployment `dep-dboq5sijnfac73fmq080` remains live at `03e33400fa37ecd1b9152bc87852680168f50d61`. Client session code matches that deployed revision. No production/provider/account changes were made by this follow-up.

This was a Node client executing actual session code over public HTTPS. Browser CORS/rendered warming/cancel UI, post-wake WSS/media/room creation, eight physical devices on different networks, audible speech and long credential expiry were not exercised in this experiment. Existing relay/production E2E evidence remains separate. No new infrastructure, dependency install or full-game GPU workload was required.

To repeat, run `node tools/s03-idle-wake.mjs` only when a natural idle observation is wanted. If the non-waking signature is absent, the harness reports **deferred-service-not-confirmed-asleep**, makes no readiness requests and exits nonzero; it never forces a service to sleep. Repeated timing must be reported as separate observations, not substituted into this historical result.
