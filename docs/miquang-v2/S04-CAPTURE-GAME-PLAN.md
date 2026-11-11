# S04 actual-Game capture harness — prepared, not run

This handoff adds only owned S04 render tooling/docs on top of capture-module commit `771f908056212006e8aabe82dd85467d8ebe41d1`. No browser/server/GPU was opened. The module's original 2fb checkpoint does not yet have the final S02 binding/S03 schema2; it is **not** an eligible execution source. Root will provide a separate pristine frozen worktree and a fresh grant after composition/review.

## One short scenario

| Limit | Plan |
|---|---|
| Attempts / contexts | One attempt, exactly two contexts, no reload/retry |
| Scenario wall time | <=180 seconds, including browser launch, both boots, room admission, actual gameplay and optional S03 ICE case |
| Separate cleanup reserve | <=45 seconds; controller/UI quit, fixture cleanup, both contexts finalization, saveAs, BrowserServer close/kill, Vite close |
| Rendering | Local DEV Vite frontend;1000×700 each, DPR1, explicit Low /30fps /Light. Native existing WebGL contexts must identify Metal; no software renderer fallback |
| Microphone / output | No microphone request, fake mic or voice test. Playwright videos have **no audio track**; horror readiness/count/timestamps are diagnostics, not proof of human audibility |
| Scope | Capture behavior only. No benchmark matrix, urban sweep, gameplay economy completion or deployment |

Sequence: ordinary UI host/create, guest/join, host/start. No seed override. Record the actual seed/round IDs. For the first shared-life event, the host bot walks toward the observed ghost while guest retreats; then guest approaches while host retreats. The guest is intended to receive events2 and3. Travel uses the existing S02 navigation and **normal Input keys/look deltas**; normal Game/rAF, collision, AI and authority remain running. Recovery/protection lasts normally. A different victim, tourist/convoy penalty, unreachable path or failure to finish within180s fails the one attempt; never repair it with forced lives/events/pose/time/resources.

Next motion-source attempt: before guest receives the second shared-life loss, request one4-second world view when the live ghost is visible at6–10m. Turn only through `input.lookDX`; backpedal with KeyS, or side-step with KeyA/KeyD if retreat is blocked. Then resume the existing approach. LocalPlayer cannot sprint backwards, so the live AI may close inside6m or capture early; keep that actual short/absent view without retry, speed/pose/AI changes or protection. `gait-start`/`gait-end` record wall/Game timestamps, start/end and min/max distances, duration and interruption reason;100ms samples include actual distance and observation-active state. These numbers describe the opportunity, **not a motion/visual pass**. Root must review the uninterrupted video for visible gait. Two contexts, one attempt,180s+45s, source/grant/fixture policy and video retention remain unchanged. No High or benchmark case is added.

Preparation checks only: Node syntax passed;7/7 CPU VM fixtures exercised the actual observer with explicitly fake Game/tactics/timers (full4s, early capture, no window, lost LOS, blocked retreat/side-step, unchanged host, disabled input). Existing6/6 harness-policy tests passed. No browser/GPU run or native gait acceptance is claimed.

This is **automation of actual Game using debug position observations**. It is not trusted public-pointer-lock acceptance, human play, physically tested touch input, WAN/relay performance or listening acceptance. Input.locked is observed and never assigned. No Net prototype, packets, response bodies, Game.update/render, clock, actor pose, AI, life ledger or inventory is patched. LocalStorage sets only normal render/audio preferences before boot.

## Observer and assertions

`tools/s04-render/capture-game-observer.mjs` observes via an independent rAF without stepping/rendering Game. Every100ms it stores bounded samples; it records transition edges at the observer's actual rAF cadence:

- Normal Game elapsed/authority time, local pose, observed ghost pose and cumulative host ghost travel; source/settings/model identity, actual pointer-lock/visibility state.
- Authoritative bounded lifeEvents projection `{eventId,actorId,reason,remaining,at}`. It neither requests nor writes a life event. Host and guest must finish with the same three-entry ledger.
- `capture.active/timeRemaining` start/end, correlated with that local victim's ghost receipt. Host must have one reveal; guest two; other-player receipts must not create faces; no receipt repeats.
- Horror diagnostics: prepared/running/horrorReady/captureHasScream, AudioContext state/currentTime, captureCount transitions, observation epoch/performance/Game timestamps. Each capture-count edge must match its local face event within200ms. These are observation-time bounds, not a wrapped/intercepted AudioBufferSource start call.
- Final guest `remaining=0` must have a face interval700–1500ms long before the end panel. No observed frame may have both face-active and end-panel-visible. Gameplay/authority can finish immediately; only UI presentation is checked.
- Selected model contrast/composite cannot be certified by scalar flags. The runner writes `structuralPassed`, always retains `visualReviewRequired:true`, and requires human/root frame/video review before claiming visible acceptance.

Both contexts record continuous video from initial title through end and UI quit; neither recording is restarted or selectively trimmed. During active reveals/end panels, the runner requests screenshots tagged with victim/eventId; a missed frame is not relabeled using a later reveal. On failures, keep the partial trace and whatever video can finalize.

## Frozen-source and launch gates

`capture-game-run.mjs` defaults to preparation. This command was executed and opens **no** server, browser, HTTP request or GPU:

```sh
node tools/s04-render/capture-game-run.mjs --prepare
```

Execution requires all of the following, checked before Vite/Playwright imports or attempt allocation:

```text
S04_CAPTURE_SOURCE_ROOT=/absolute/pristine/frozen-worktree
S04_CAPTURE_SOURCE_REF=<root final exact 40-hex SHA>
S04_CAPTURE_GPU_GRANT=<new root grant matching that SHA>
S04_CAPTURE_FIXTURE_PLAN=/absolute/S03-reviewed-fixture.json
S04_CAPTURE_FIXTURE_SHA256=<reviewed fixture JSON bytes SHA256>
S04_CAPTURE_OUT=/absolute/unique/ignored/evidence-directory
node tools/s04-render/capture-game-run.mjs --run
```

The source must stay at the exact HEAD, with no tracked changes or untracked served source. Check again during/end of run. Stream-hash tracked src/public, entry/manifests and S02 navigation tooling; record separate hashes of all three harness files. No HMR, source overlay or source mutation. One `ATTEMPT-STARTED` file with exclusive creation prevents silent reuse/retry of the evidence directory. Root must give the final SHA; a previous GPU release/grant is not authorization.

## S03 fixture boundary / optional ICE rotation-resume case

S04 found the older optional ICE endpoint helper and historical resume tests, but no new reviewed TTL/rotation/resume fixture plan in the checkpoints inspected. The proposed adapter interface below is **not an existing S03 implementation or agreement**. Root/S03 must review it or provide the actual interface before freezing/granting. S04 starts only its frontend, not a network provider/service, and does not alter Net or credentials.

S03 supplies/owns a normal configured service allowed to admit the frontend origin with the app's existing `requireRelay` behavior. The Vite define supplies `VITE_NETWORK_URL` as ordinary environment configuration; it does not weaken relay readiness, mutate a prototype or rewrite endpoint responses. Baseline fixture JSON (example only; ports are not currently open):

```json
{
  "owner": "S03",
  "serviceUrl": "http://127.0.0.1:60441",
  "frontendOrigin": "http://127.0.0.1:60440",
  "requireRelayReady": true,
  "rotationResume": null
}
```

For one actual S03 TTL/rotation/resume case **inside the same180-second scenario**, S03 may replace null with:

```json
{"path":"tools/s03-capture-ice-case.mjs","sha256":"<64-hex of committed S03 adapter>"}
```

The path must be a frozen S03-owned tool. Proposed export:

```js
// S03 owns triggering/observing TTL rotation and the normal resume path.
export async function startCaptureCase({pages, contexts, deadlineEpochMs, fixture}) {
  // Start one bounded asynchronous fixture case; do not wait for expiry here.
  // Prefer completion before the first ghost capture; do not hide the victim's
  // tab while its 1.1s final reveal is playing.
  return {
    async finish() { return {passed: true /* only after actual rotation + resume proof */}; },
    async close() { /* release only S03-owned fixture resources */ },
  };
}
```

S03 must record sanitized actual credential-generation/rotation evidence (no tokens/SDP/candidate IPs), resume mechanism/time, same round/player IDs, advancing snapshots, and no old capture replay. S04 checks that the Game instance is not silently replaced/destroyed and that local face/cue counts match the ledger after resume. No S04 call to refreshIce, recoverHost, peer close, synthetic packets, Date.now changes or fake expiresAt. With null adapter, report `ice.requested:false/status:not-run`; never call that rotation/resume acceptance. Do not create a TTL fixture simply to satisfy this plan.

## Video retention and cleanup

Apply PR50's observed BrowserServer lesson directly:1) stop controllers and use ordinary UI to leave each owned room,2) close **both recording contexts**,3) `await video.saveAs(destination)` for **both videos while the BrowserServer is still alive**,4) close/kill BrowserServer,5) close Vite. Do not call `video.path()` across a BrowserServer connection. One copy failure must not discard the other recording or prevent server cleanup. Record sizes/hashes only from saved local videos. The GPU-DONE marker is `released` only when owned browser/frontend cleanup is confirmed; otherwise root must inspect `cleanup-required`.

Artifacts: report.json with source/harness hashes, seed/round identity, native Metal strings, both time-aligned observation traces, transition timestamps, screenshots and optional S03 sanitized results; host-continuous.webm and guest-continuous.webm with SHA256/bytes; GPU-DONE.json. Audio remains diagnostics-only, silent video must be labeled.

## Checks actually performed

CPU only:6/6 policy tests passed (grant/prepare/refused run, fixture validation, context→saveAs→server ordering and partial failure, receipt/face/audio/final-UI assertions); Node syntax checks passed for runner/observer. Browser/controller/navigation reachability, network admission, actual shader/visual/audio transitions, captures and videos are **not executed or proven**. The frozen final source and S03 fixture are pending. No GPU or server was launched, no deployment or merge was performed.
