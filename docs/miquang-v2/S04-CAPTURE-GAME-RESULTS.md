# Actual Game capture — single native attempt at588b78c

**22/22 structural checks passed; selected-ghost closeups are visible in real screenshots and the saved guest video.** One root-granted attempt only, no retry. Native GPU is released. No gameplay/runtime file was changed, merged or deployed for this evidence handoff.

Executed source: `588b78cc08a78957963b4d8145e6898cd7dbc1b1`, pristine detached worktree `/Volumes/ChillNightDev/verification/capture-588b78c`. Source remained clean/frozen through completion. Fixture JSON SHA256: `08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555`; S03 service60441/frontend60440 with the existing real broker, unchanged issued TTL and `rotationResume:null`. No DIRECT/development relay bypass or Net prototype edit.

## What actually happened

Normal UI created/joined/started two Games; scripted normal Input moved players toward/away from the live ghost. Actual AI/authority generated all three accepted losses. No seed, life/event, pose, clock, AI or resource injection. Round `53fcad66-f393-49bb-9ee0-81f3819aeed3`, observed random seed400408377. Host ghost travel observed88.97m; normal Game reached78.3746seconds.

| Authority time | Actual victim | Shared lives | Local face/capture cue |
|---:|---|---:|---|
| 30.0486s | Host | 2 | Host only |
| 66.8079s | Guest | 1 | Guest only |
| 78.3746s | Guest | 0 | Guest only, before guest result UI |

Both ledgers converged to the same three `ghost_capture` events and lost/zero terminal state. Host had one face and one capture cue; guest had two faces and two capture cues. No replay, wrong-victim face, observed face/end-panel overlap, controller error, console error or page error. The host result panel appeared immediately for its teammate's final loss; the guest's final local face was retained first.

Observed face intervals: host966.9ms; guest1119.5ms and **1100.1ms for the final life**. Each cue-count transition appeared in the same observer sample as its matching face start; this is rAF observation timing, not a measured acoustic/output delay. Final guest face ended and result panel became visible in the same observer frame. Authority stayed terminal/frozen during that interval.

Both existing contexts identified `ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)`, WebGL2, no context loss. Explicit Low/30fps cap/Light,1000×700 CSS, requested DPR1; actual renderer DPR.75. This was a functional capture scenario, not an FPS benchmark.

## Visual/video evidence

- [Actual host capture](S04-evidence/capture-game-588b78c/host-face-start-1.png).
- [Actual guest capture, second shared life](S04-evidence/capture-game-588b78c/guest-face-start-2.png).
- [Actual guest capture, final shared life](S04-evidence/capture-game-588b78c/guest-face-start-4.png).
- [Guest video frame86.5s: selected ghost face](S04-evidence/capture-game-588b78c/guest-video-86.5s.png).
- [Same guest video frame87.5s: result panel](S04-evidence/capture-game-588b78c/guest-video-87.5s.png).

The two latter frames were decoded with CPU ffmpeg `-hwaccel none`, not another browser/GPU run. Direct inspection confirms the supplied ghost's textured face is clear and centrally framed before the final result panel. Root also inspected the first host screenshot during the attempt. Complete continuous-video review remains with root; the raw harness retains `visualReviewRequired:true` rather than silently treating scalar checks as final visual acceptance.

Full original artifacts, including the untouched3.3MB report and original screenshots:
`/Volumes/ChillNightDev/artifacts/s04-capture-588b78c-attempt1/`.

| Continuous recording | Probe | SHA256 |
|---|---|---|
| `host-continuous.webm` | VP8,1000×700,25fps,87.68s,9,250,157bytes | `a3451869e118b1b37434534da28772ca9bd9f9c2f086ac8140044fe563743623` |
| `guest-continuous.webm` | VP8,1000×700,25fps,88.08s,10,261,495bytes | `3586a4e14a3dd2536fd4e2a2ae3736cfceaa4a47287a8d749f732ff0b91b5749` |

Recordings span initial UI, normal gameplay, captures, terminal UI and quit without restarting/trimming. Both contexts finalized, then both `video.saveAs()` calls completed while BrowserServer was alive, then BrowserServer closed. No remote `video.path()` was used. Videos are retained on SSD, not duplicated into Git. The committed [review.json](S04-evidence/capture-game-588b78c/review.json) includes source/fixture/harness/raw-report hashes, exact transition timestamps, images, container probes and video/cleanup hashes.

## Audio and acceptance boundary

Both AudioContexts were running; atmosphere prepared, horrorReady and captureHasScream were true; missing buffers were empty; approved vendor A was ready. Horror-state/loop observations and cue-count timestamps are retained in review.json. **Both videos contain only a video stream, no audio track.** This proves native readiness/play scheduling diagnostics and local cue routing; it does not prove human audibility, loudness, sound quality or acoustic synchronization.

The UI used its English language default. Click-to-play remained visible during ordinary world view; neither trace ever held native pointer lock. These are recorded boundaries, not capture failures. This is local DEV actual-Game automation using debug position observations and normal Input. It is not trusted public-pointer-lock, physical-phone/touch, human microphone, eight-network-player, WAN/selected-relay-path, reduced-motion native-case or ICE TTL/rotation/resume acceptance. Those claims were not tested. No deployment/public result is implied.

## Timing and cleanup

- Scenario88,917ms, below the180,000ms grant; cleanup838ms, below the45,000ms reserve.
- Both UIs returned to title; both recording contexts closed; both videos saved/nonempty and hashed; BrowserServer exited; Vite closed. Frontend60440 has no listener.
- `GPU-DONE.json` reports `released`; no S04 browser/server/test session remains. S03 owns its separate60441 broker fixture lifecycle.
- No retry or failure artifact removal. Pristine source was rechecked clean after the run. Further native work requires a new root grant.
