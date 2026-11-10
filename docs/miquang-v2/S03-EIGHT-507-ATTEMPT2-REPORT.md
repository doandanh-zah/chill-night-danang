# Eight-Game attempt2: resource observation failed; acceptance incomplete

Root ran one bounded native attempt on frozen source
`507c84b044c042de8ea77988637101daee3e5439`, scope `resume`, ICE `observe`.
The subsequent S03 audit was CPU-only: no native run, browser/server launch,
provider request, deployment or runtime change. Original raw artifacts remain
on SSD unchanged. This evidence does **not** grant another native attempt.

The runner returned `passed=false`, `eightActualGames=false`, with
`resource-observation-failed` at resource-stop time **31.922s**, and failure stage
`observe-actual-game`. Its original underlying exception was not persisted.

## Verified progress and acceptance boundary

- Eight contexts loaded the pinned QA entry, each HTTP200, matching decoded body
  hash/size and DOM script reference. All eight renderer observations report
  Metal with `lost=false`.
- The saved lobby snapshot has eight live fake mics, seven connected audio
  endpoints per context, and positive absolute sent/received RTP counters on all
  **56 endpoints**. All selected audio routes were `host/host`; this is local
  same-machine evidence, with no TURN/WAN or human-audio acceptance. Connected
  data endpoints were seven on the host and one per guest.
- The lobby transport snapshot contains no peer-identity mapping. Counts alone
  do not establish the strict 28 unique audio-pair mapping required by the Game
  observer. There is no saved before/after Game RTP delta.
- `actualGamesStarted=0` is the original field, but its increment occurs **after
  successful Game observer installation** (`tools/s03-eight-actual.mjs:142-143`).
  It means zero accepted Game-observer installations. It does **not** prove zero
  app Games started: the source sequence clicks Start and awaits `game.started`
  before the reported observer stage. No saved per-Game snapshot establishes
  eight running Games, clocks, frames or preserved instances.
- `before`, `after`, `fault` and `assessment` are absent; saved samples and stills
  are empty. No guest-close fault, resume, life-history or eight-Game acceptance
  is claimed. Recorded page errors were zero.

The QA entry is `/assets/index-fRz8AnhU.js`, **478,944 decoded bytes**, SHA256
`a211645207de3a73d7ef3bdbafe728537a5158a9c4bac7f3355f6553aa9e5093`.
QA metadata SHA256 is
`20157d2000cb374ea1fcc30b2e39818b8e62f7cafd60628249ab4feb2ab6da79`.
These are bundled/minified **QA instrumented** bytes, not public production
bytes. No result from a different source or public smoke is substituted here.

## Resource observations

| Observation | Recorded | Unchanged bound |
|---|---:|---:|
| Scenario |33.160s|240s|
| Cleanup |1.099s|30s|
| Runner total |34.259s|270s|
| External supervisor elapsed |34.870s|270s|
| HTTP CDP encoded bytes |209,317,314 (199.62MiB)|early224 / cap256MiB|
| RTC sampled candidate-pair bytes |5,481,934 (5.23MiB)|early48 / cap64MiB|
| Max sampled browser+runner RSS |3,964,928,000 (3.69GiB)|early5.5 / cap6GiB|
| Minimum sampled memory-free |25%|floor20%|

Successful numeric observations are below the early thresholds. They are not
the failed observation's values and do not rule out an unseen spike. This was
neither a demonstrated numeric cap crossing nor a diagnosed memory-pressure
stop. HTTP includes local assets and other browser responses; it is not provider
billed egress. GLBs account for161,988,338 encoded bytes. Asset transfer totals
identify traffic weight, not the cause of the stop.

There are37 `requestfailed` issues:36 allowlisted static-asset paths and one
unavailable path. Labels are `observation`31, `title-ready-4`5 and
`observe-actual-game`1. No event timestamps or error codes were saved. Routine
telemetry also writes the shared `stage` field, so these labels are not a durable
application-phase timeline. The raw evidence cannot order each failed request
against guard termination, attribute every failure to that termination, or
identify one asset as the primary cause. Static paths/counts, response statuses,
encodings, cache observations and top transfers are in the compact summary.

## Catch-path audit and unresolved cause

The original `resourceCheck` (`tools/s03-eight-actual.mjs:61-71`) has one catch
without the exception binding. It combines the periodic Git/source and QA-entry
pin checks, parallel async `ps` and `memory_pressure -Q` calls (each timeout1000ms),
memory parsing, synchronous ownership snapshot, RSS parsing and numeric policy.
An exception in any of these becomes `resource-observation-failed`.

The ownership helper uses a separate synchronous `ps` with timeout1000ms.
`ownershipSnapshot` records a sticky string and discards the underlying error.
`killResource` first records the resource-stop timestamp, then takes another
ownership snapshot and invokes `killOwned` (whose helper snapshots again), then
rejects the running task. Cleanup takes further snapshots. Consequently
`ownership-snapshot-failed` confirms **at least one failed ownership snapshot**,
but does not locate it as the initial cause rather than guard/cleanup work.
The1.238s between the recorded stop and scenario end has no inner timing data.

The independent external supervisor recorded four `spawnSync ps ETIMEDOUT`
errors. It polls a different ownership helper every250ms. Its script/helper
hashes independently match the recorded pins. Those timeouts establish external
process-observation failures, not which operation failed inside `resourceCheck`,
and do not prove that supervisor polling caused the internal failure. Its
`ownedHistory=[]` is a final `observe()` result, not accumulated history.

## Cleanup: original result and later independent evidence

The original runner and `GPU-DONE.json` remain **`cleanup-required`**:
`gpuReleased=false`, `ownershipError=ownership-snapshot-failed`. The runner
recorded13 owned process identities,13 killed-owned rows, zero final owned
survivors, eight closed contexts, browser exit, Vite closed, and host lease
revoked. Its release gate intentionally remains false after a sticky ownership
error, even when a later ownership snapshot is empty.

All eight in-page media probes were unavailable and UI observations were null.
Individual ended-track/closed-PC observations were therefore not verified.
The lease-revocation boolean accepts DELETE204 or already-revoked401; the exact
status was not saved. No post-run administrative room/member counts were queried.

Separately, at **2026-11-10T03:57:48.791Z**, Root's independent release proof
checked the exact browser user-data namespace, all13 PID/start-time identities,
the Vite60440 listener, and external-supervisor survivors. It recorded zero
namespace/identity/supervisor survivors, Vite closed, and
`independentReleased=true`. This later process-level evidence does not rewrite
the original false flag, grant media-observation success, or make the run pass.

## Independent CPU verification and diagnostic proposal

The CPU audit matched all **309 source/asset files,7 harness/helper files and136
QA output files**, including file sets, bytes and SHA256. The source checkout is
clean at the exact frozen ref, source-manifest digest and builder hash match,
and the fixture hash matches the attempt. The original report/GPU cleanup fields
agree. Complete raw-file hashes, proof paths and the audit-script hash are in
`S03-evidence/eight-507c84b-attempt2/manifest.json`; compact observations are in
the sibling `summary.json`. Raw traces and the CPU audit script stay under
`/Volumes/ChillNightDev/artifacts/s03-eight-507c84b-attempt2-audit/` and the raw
paths in the manifest. No raw trace or process-command dump is committed.

Proposed separate minimal diagnostics patch; **not implemented by this PR**:

1. Persist the first resource failure phase (`source`, `qa-pin`, `ps-rss`,
   `memory-pressure`, `ownership`, `rss-parse`, `numeric-policy`), observation
   timestamp and sanitized allowlisted command error metadata: code, signal,
   killed flag and configured1000ms timeout. Never persist raw command output,
   stderr, credentials or request URLs. Parallel command failures must label
   themselves before `Promise.all` loses that distinction.
2. Record bounded ownership-error events with their caller phase and timestamps;
   retain sticky failure semantics. Preserve the last successful scalar sample
   and its time separately from the failed observation.
3. Keep application phase separate from routine telemetry. Add request-failure
   observation times, allowlisted `net::ERR_*` codes and whether the guard was
   already recorded. Event order alone must not be reported as causal proof.
4. Use CPU failure injection for each phase to verify unchanged fail-closed abort,
   no false Game acceptance or ownership-release success, and bounded/sanitized
   evidence. Do not increase caps/timeouts, retry native, reuse stale counters
   as success, pause AI, split fake participants or add a broad wrapper.

This records the failed attempt and its uncertainty. A diagnostic patch and any
future native run need separate review; no rerun is included or authorized here.
