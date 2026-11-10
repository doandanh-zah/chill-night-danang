# S04 authored glide — one actual Game attempt

**22 structural capture checks PASS; choreography/audio/FPS acceptance remains open. Optional CDP profiling FAILED.** Exactly one root-granted native job, no retry, no runtime/harness edits. Native Apple M2 Metal on both Games, Low /30 setting /Light /1000×700 DPR1. Runtime `99ddc814c1c8f6ba24c37202d93d9eb38ddd180f`; harness `7cc5325f9c2fc4be87dfe14534ef53253b050e3e` from PR83. Frozen runtime `/Volumes/ChillNightDev/verification/s04-glide-99ddc81`. Full raw output `/Volumes/ChillNightDev/artifacts/s04-glide-99ddc81-attempt1`.

## Execution and release

Two actual Games used normal clocks/AI/authority and scripted ordinary Input. Seed3391710330, round`fe704d6c-f12a-4025-9e61-030e22623459`. The three accepted ghost losses were host→guest→guest at Game30.0324 /69.0809 /79.8786 s, shared lives2→1→0. Host/guest ledger converged, only each victim received its local face, no replay/wrong victim or face/end-panel overlap was observed. Face intervals were host1059.5 ms; guest1123.2 ms and1086.1 ms. Guest's final face ended before/with its end panel edge; the frozen final Game clock stayed79.8786 s. Audio diagnostics had prepared horror/scream assets and correct cue counts, **not recorded or human-heard audio**.

Scenario90,593 ms, cleanup2,430 ms, external supervisor94,113 ms from runner spawn: within180 s +45 s /225 s outside deadline. Both videos saved, both contexts closed, UI quit returned both clients to title, BrowserServer exited, Vite port60440 closed. The external supervisor reused the reviewed owned-process helper (SHA`ebdec8549dafcb804ea8834aea4033455094641ed7247e424e9140def3520264`), retaining PID/start-time history and exact token`--user-data-dir=/Volumes/ChillNightDev/tmp/playwright_chromiumdev_profile-Kq8cNI`. Independently checked owned survivors were empty; no deadline kill was needed. GPU released. Broker PID39573 was preserved.

321 runtime files and6 harness/helper files were independently hashed before and after and matched; runtime/harness HEADs stayed exact and clean. Harness's own guards also passed. Full process histories, hashes, guards, cleanup, reports and original videos remain on SSD; their fingerprints are in the committed manifest. No High matrix, mic job, full round, public/phone acceptance, main merge or deploy.

## Matched native approach view

The guest's single gait target window ran4001.5 ms (Game64.6804→68.6809), world distance9.7942→minimum3.4377 m, ended normally at the4 s target. This is an unprotected approach; the ghost closed faster than backwards walking. It is not4 seconds at6–10 m.

Checksummed visible IDs decoded from the actual saved guest video establish100 recorded frames in the gait window at native PTS71.680–75.640, observed distance9.7605→3.7433 m. Both full videos have2,051 known marker frames, zero unknown middle markers and no ID regression. Renderer counters/timecode do not measure GPU presentation or FPS. The DOM marker and canvas are separate composited surfaces; the scene itself still needs review. No perf→PTS clock offset was assumed.

Committed contact cells are six **full native1000×700 frames**,3 columns×2 rows, left-to-right/top-to-bottom:

| Native PTS | ID | Observed distance |
| ---: | ---: | ---: |
|71.680|1938|9.7605 m|
|72.480|1962|8.2853 m|
|73.280|1986|7.0874 m|
|74.080|2010|6.0369 m|
|74.880|2034|4.6871 m|
|75.600|2056|3.7433 m|

The sampled native views show the ghost approaching under actual scene lighting with changing arm silhouettes and suspended feet. No large mesh explosion is evident in these six views. This establishes a readable recorded approach, **not convincing continuous choreography, all-pose clipping clearance or public sensory acceptance**. I inspected the native contact/single decoded frame; sparse views cannot accept cadence/head lag/hand choreography. Root should inspect the included continuous clip and original video independently. Camera/ground change as the guest backpedals; this is not a locked synthetic art comparison. No prescribed corner, genuine stop or High LOD boundary review was completed. Click-to-play remains visible in parts of the recording; no trusted pointer lock was faked.

`guest-approach-capture-71.4-77.6.mp4` is a CPU-only export of the retained native video from PTS71.400 to77.600:155 frames,6.200 s,1000×700, H.26425 fps container, no audio. It includes the gait approach and the second shared-life capture. It is re-encoded at CRF18 without enhancement/interpolation; original VP8 recordings remain unchanged. Contact is native-sized, unenhanced; exact source indices/camera snapshots are in`selected-native-frames.json`. Final guest face/end-panel screenshots are included separately.

## Diagnostic failure and retained console401

The separately granted CDP hook started near guest perf71847.6 ms, requested a25 s/64 MiB window, and was asked to finish early at scenario cleanup. `Tracing.tracingComplete` did not arrive within its existing bound: **`trace completion timeout`,0 bytes saved, no diagnostic trace file**. Session detached and owned browser teardown completed. No timeout widening, profiling wrapper or second native run was attempted. This attempt supplies no Chrome profiling events to separate GC, compile, renderer, observer, video transport or other causes of the prior S01 High stall. Do not infer that stall's cause or an FPS regression from these records. Tracing, recording, timecode, scripted control and250 ms ownership polling perturb workload. Node source/harness guard observations reached303.0 ms; correlation alone is not causation.

Raw report retains one guest console error:`Failed to load resource: the server responded with a status of 401 (Unauthorized)`. It is **not suppressed**, and the whole run is not labelled error-free. The runner would throw if it saw this entry at any loop error gate. It passed the final gate after both end panels were observed, so the entry was delivered later in the final screenshot/export/cleanup window. The recorded message lacks URL, method, request ID and timestamp; the original request's initiation phase and exact endpoint cannot be recovered from it. It must not be asserted as a proven cleanup-only request.

The frozen code supplies a concrete cleanup candidate: concurrent end-menu UI quits invoke`NetworkSession.close()`→`release()`→`DELETE /api/session`; broker host deletion invalidates the whole room, so a later guest deletion may receive401. The session release intentionally catches that response while Chromium can still emit a resource console error. This static correlation does not identify the native message's request. No new endpoint, fixture, browser run, runtime suppression or source change was added to investigate it.

## Broker empty-room proof boundary

Broker has no live counts endpoint. Root explicitly approved indirect proof using its reviewed`maxRooms=1` configuration. Precheck at03:31:04.476 UTC: ordinary room creation201, host lease deletion204, old probe ICE request401. Postjob at03:35:08.841 UTC, after both Game UI quits: another ordinary room creation201 succeeded under the same single-room cap, then its host deletion204 and old probe lease401. Thus no other room occupied the broker at either successful probe, and the probe itself was removed. **These are not direct live`counts()` reads or401 tests of the original Game tokens**, which this frozen harness did not export. No bearer/ICE credential values were persisted. Broker ready/relayReady internet mode and original PID/start time stayed intact; shared broker was not stopped or modified.

## Evidence

`S04-evidence/glide-99ddc81/summary.json` separates structural pass, trace failure, console uncertainty, visual/audio/FPS boundaries, cleanup and indirect room probes. `manifest.json` fingerprints retained raw reports, supervision/helpers, marker mappings, video exports and images. The evidence-only change does not modify either frozen runtime or harness. No additional native jobs are authorized by this report.
