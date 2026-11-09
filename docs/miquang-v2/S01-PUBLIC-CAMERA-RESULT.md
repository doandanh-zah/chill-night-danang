# Public Solo attempt — boot observed, camera/video acceptance failed

Exactly one attempt on https://chillnight-miquang-preview-20261110.onrender.com, declared source8dfeb0476515f70495fa73d6bd892683ee763293, using pre-run harness commit **457bd7eb554c5cdd4d2d8d913323c5ac2ba0045b**. Root subsequently assigned GPU to S03. **No retry, reload or new browser run was performed.** Original report.json is preserved unchanged.

## Collected evidence

- Public title loaded and real Play solo UI entered a rendered in-game scene. [Title](S01-evidence/public-solo-20261110/01-title.png), [in-game](S01-evidence/public-solo-20261110/02-ingame.png), [failure state](S01-evidence/public-solo-20261110/failure.png). HUD clock progresses00:00→00:02 in retained images; no clock/state edits.
- Existing WebGL2 context reports **ANGLE Metal / Apple M2**, contextLost=false. Page/console errors array is empty;102HTTP200responses, no blocked mutating HTTP writes.
- Wall **21.056s** including cleanup, HTTP max-observed **26,513,974bytes (25.29MiB)** under32MiB. CDP encoded receive counter26,469,709bytes; completed SDK request+response transfer total26,513,974bytes. These are browser observations, not provider billing/unique egress.
- Normal HTML SHA256 `33cbec8d291b0bc43bb1485b5fc9b4fa142563fbe6b00c1e312acc70f4415c6b`; observed entry `/assets/index-DyTnO2Ko.js` SHA256 `2b1605924bb2073ac04080215d12fde3c3b883d352e7c48d48c5787919e8f103`. No second fetch/full-dist download was used. A browser entry hash alone is not independent commit attestation.

**Failure:** stage `solo-ui`, exact recorded message: `page.waitForFunction: Timeout 2500ms exceeded.` The predicate was `document.pointerLockElement === document.getElementById('game')`. The20s input loop never started (`inputs:[]`), so there are no direction captures and no camera-sequence pass.

## Video loss: harness defect, not app evidence

The report records `video.finalizationUnconfirmed=true`; no WebM exists under the output after inspecting it with hidden/ignored files included. The original catch did not retain the video exception text. Installed Playwright implementation confirms that Video.path() rejects remote connections with: `Path is not available when connecting remotely. Use saveAs() to save a local copy.` This is source-confirmed API behavior, not a captured original exception message.

This attempt used launchServer→chromium.connect. Its server dispatcher clears recordVideo.dir for remote clients, writing into server-owned artifacts. The harness incorrectly tried path()/rename after closing that owning server. Thus no partial video was copied before artifact teardown. The title/in-game/failure PNGs survive; a20s continuous video cannot be recovered from those stills, and none is claimed.

The CPU-only follow-up fixes the harness to call **video.saveAs(destination) after context closure and BEFORE server closure**, retains future copy-error text and adds a mock/static order regression. All7CPU guards pass. This fix was NOT run against the preview; the original failed attempt retains its457bd7e source hashes/provenance. No app patch was made.

## Pointer-lock CPU review: known path versus unknown cause

Frozen8df source paths:

- `src/main.js:680–683`: the canvas click resumes audio and requests lock only for an active started round, current play screen, unlocked input and no dialog. `src/input.js:43–54`: desktop requests unadjustedMovement first, then normal pointer lock as fallback; both promise errors are swallowed.
- `src/style.css:33`: canvas covers the viewport. `#hud` and `#lock-hint` have pointer-events:none. The attempted click was(500,350); in the saved in-game frame that point is unobstructed world content. This makes the named HUD/hint overlays an unsupported explanation, but no actual elementFromPoint or trusted-click target was logged, so another hit-test/activation issue is not ruled out.
- `src/input.js:1`: touch detection can early-return from requestLock. Its actual isTouch inputs were not recorded. Browser pointer-lock support, document focus and user activation were also not observed; **no root cause among these is established**.
- `pointerlockerror` and pointerlockchange events were not captured. Empty console/page-error lists do not prove lock success because the app suppresses request promise errors. The hint blinks, so its appearance/disappearance in stills cannot prove a lock transition.
- Desktop pause normally follows pointerlock loss (`main.js:685–688`); actions.menu explicitly opens pause only for touch (`main.js:829`). If a desktop never obtained lock, Escape need not generate a loss event or open pause. This is consistent with the failed cleanup UI step, not an independent runtime proof of isTouch.

For a future separately granted attempt: passive DOM/browser diagnostics should capture click/pointerdown target and isTrusted, elementFromPoint, userActivation.isActive/hasBeenActive, focus/activeElement, pointer-coarse/ontouchstart/maxTouchPoints, pointerLockElement and native pointerlockerror/change details around the real click. Preserve readable errors. Do not merely extend timeout, wrap Game state or patch requestLock to make a test pass. S03 now owns the next GPU slot; S01 will not run this again.

## Cleanup: distinguish observations from assumptions

- **Observed:** contextClosed=true and owning browser process exited=true. No capture/encoder process remains. GPU-DONE.json records released; GPU was explicitly handed back before CPU review.
- **Not confirmed:** uiReturnedToTitle=false. Do not report normal Quit/Net teardown as passed.
- **Public room:** no mutating request was observed/allowed by the guard and only Solo UI was clicked. Frozen startSoloRound uses Net.solo and closes/nulls voice rather than executing host/join paths. This supports no owned public room creation; no room/lease token was obtained. It is not an instrumented private Net-state observation.
- **Tracks/PCs:** not instrumented in this UI-only attempt; zero live/ended tracks or PeerConnections was NOT measured. No microphone permission was granted and no mic UI action was performed, but this alone must not be converted into a track/PC cleanup pass. Browser process exit is recorded separately.

Scope achieved: public boot and rendered Solo scene. Scope not achieved: continuous input camera/video inspection, artifact-between-keyframes acceptance, normal quit confirmation, full round/city/phone/voice/FPS acceptance. Production/provider resources remain unchanged.

## Exact-source pin and future diagnostic preparation

`pointer-source-audit.json` was generated from `git show 8dfeb0476515f70495fa73d6bd892683ee763293:<path>`, with hashes independently matching the detached8df worktree. It records the actual **game.dialogOpen** handler and actions.menu&&isTouch branch. The old S01 checkout's game.naming/journalOpen logic is not used for this diagnosis.

The follow-up harness now has passive native DOM diagnostics after title load: pointerdown/click target and isTrusted, elementFromPoint, active/focused document, userActivation, touch capability/source isTouch expression and pointerlockerror/change. It does not wrap requestPointerLock, synthesize a lock, access Game/dev handles or mutate camera/time/AI. The diagnostic sink is browser-to-Node logging only. This code has a CPU observer regression and was **not executed in the original attempt or rerun**; therefore no retroactive event/activation evidence is implied. Original report JSON remains byte-identical to raw output.
