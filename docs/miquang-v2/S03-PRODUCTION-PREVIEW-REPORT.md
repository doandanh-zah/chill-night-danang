# S03: one production preview attempt, incomplete

Historical first attempt. A separately authorized attempt with the committed recorder correction subsequently passes the narrow two-Game relay smoke; see [second-attempt report](S03-PRODUCTION-PREVIEW-SECOND-REPORT.md). The original first-attempt result remains unchanged.

**GPU released. Browser/contexts/PCs/tracks and the owned room are closed. No automatic rerun.** [Release marker](S03-PRODUCTION-PREVIEW-DONE.json).

The requested two-Game public acceptance is **not established**. Exactly one live attempt used committed harness `a934bcad17ea69ea187140a463f571f1ca17800f` against the existing public preview at source `8dfeb0476515f70495fa73d6bd892683ee763293`. Read-only Render get_deploy immediately before launch confirmed `dep-dbp1b9ff3r2c73ctrc30` live at that exact source. No bundle/source/provider/env/deploy/restart change was performed by S03. No development Game handle, pose/clock/AI fixture or packet rewrite was used.

## Requested vs observed

| Requested | Actual |
|---|---|
| Two production contexts create/join via UI | PASS: both booted, no private dev handle, actual host/create and guest/join201, both two-player lobby rosters. |
| Forced TURN data | PASS in lobby: both data PCs connected, selected relay/relay UDP and actual application channel messages received. |
| Two generated microphone streams | PASS in lobby: both live enabled audio tracks, selected relay/relay UDP audio PCs, positive sent/received RTP at both ends. Not physical microphones/listening/different WiFi. |
| Start both real Game scenes and observe advancing HUDs/frames/RTP | INCOMPLETE: actual host Start was clicked; last successful observation saw host lobby and guest loading, no active Game HUD yet. The next native getStats/observer evaluate exceeded the harness's1800ms probe deadline, causing a fail-closed abort. This probe timeout does not prove Game construction crashed or failed to progress. |
| Console/page diagnostics | Zero pageerror entries. Two console-error hashes match the standard resource HTTP401 message; see below. No sanitized Game exception was captured. |
| <=120s wall; RTC<=24MiB; HTTP<=64MiB | Within caps: **17,005ms**, **24,324 sampled candidate-pair bytes**, **54,193,167 HTTP encoded bytes**. Static origin54,150,200; third-party38,790; remaining4,177 backend/API bytes. All counters are separate and not invoice/unique provider egress. No cache-served/disk/service-worker/prefetch flags recorded. Only normal Game requests, no whole-dist download, reload or scenario retry. |
| Cleanup/release | Both UI quit handlers dispatched; all captured tracks ended, all PCs closed; own host DELETE204 followed by old ICE401; two contexts and browser closed. No local server started. |

The exact abort was the recorder's1800ms evaluate/getStats deadline. What caused that probe to remain pending is unknown: shader/scene work is a possibility, not an established cause. The report must not be treated as failure of the deployed game's controller, rendering or network; nor as a two-Game pass. CPU regression subsequently demonstrates that the old policy aborts any otherwise valid2400ms-delayed observation. The separate recorder correction tolerates one pending probe up to15s without queueing new probes, keeps the absolute wall/budget watchers and records event times plus redacted diagnostic text. That correction has CPU evidence only and was not run live.

## Diagnostic interpretation

Both recorded console hashes are `d3896fd78f62c1f3`. CPU hashing of the standard message `Failed to load resource: the server responded with a status of 401 ()` yields that exact value. The result also records two session-api401 responses and successful own lease revocation. This is consistent with leave/lease-revocation races during cleanup. The harness retained stage `start-two-games` during cleanup and did not timestamp each console event, so it cannot establish exact timing or call these startup Game errors. The original JSON is unchanged; the interpretation lives in a separate [analysis](S03-evidence/production-preview-analysis.json).

## Evidence and next boundary

- [Exact single-attempt result](S03-evidence/production-preview-one-attempt.json), including budget, native-PC observations and cleanup. Browser log: `/private/tmp/s03-production-preview-one-attempt.log`; original runtime JSON: `raw/verification/s03-production-preview-1794251214494/result.json`.
- [Source/deploy verification](S03-evidence/production-preview-deploy.json). This is provider source identity, not proof that the complete Game flow succeeded.
- CPU-only preparation passed syntax check, --prepare and absent-release refusal before launch. The harness/plan were committed before the sole live attempt. The earlier47 CPU networking tests and prior domain/relay regressions are separate evidence and are not republished as production Game acceptance.
- No new test loop, retry or GPU run is authorized by this report. Root may resume the GPU window; another attempt requires a fresh instruction. No claim of eight devices, human voice, cross-WiFi, final cooking/altar loop, win/loss or production promotion.
