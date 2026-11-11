# Combined V2 assembly — 10 November 2026

Current playtest release: `507c84b044c042de8ea77988637101daee3e5439`. Hosted CI [42752158947](https://github.com/doandanh-zah/chill-night-danang/actions/runs/42752158947) passed. The isolated [public preview](https://chillnight-miquang-preview-20261110.onrender.com) is live at that commit with an exact build guard. Main `36100423d4b3a17069504c90ff5d4cc43595f05b` and canonical production are unchanged; PR33 stays draft.

## Integrated changes

Unity-derived city/map anchors and repaired exterior normals/shells; finite world fuel; complete C1/C2 item catalog/props; authoritative sale/cooking/altar/vendor/convoy loop with three shared lives; selected supplied ghost and capture presentation; brighter bounded torches, restrained analog effect and horror mix/approved vendor recordingA. Human replacement remains unselected and the current player is the labelled development fallback.

This wave reviewed/merged authored suspended ghost motion (PR80), camera/GPU verification tools and evidence(78/79/83/85/87), bundled eight-context QA preparation and retained failures(81/84/88), Claude QA/recovery/HUD(69/70/82), and stale QA contract fixtures(86). Root used exact PR heads and independent checks. Recovery now chooses an existing cash apron by straight-line distance to authenticated host pose: after safe respawn on capture, last accepted pose on disconnect. Ties/fallback are deterministic; rejoin stays empty. Cooked meal priority stays inside the existing eight-drops-per-site cap.

Current-lobby replay and transient membership-check classification (`32eb4b0`) and healthy-rotation capture preservation (`963b1c7`) are integrated. Loss of authoritative server sessions still ends the room fail-closed; no replacement admission is invented.

## Evidence and its limits

- Full normal-clock co-op round at **972ed1f**, two actual Metal Games, won1225.367s with two shared lives. Ordinary Input/DOM actions exercised fuel, typed sale, cookware, both cooking phases, altar, real moving vendor purchase, serving, offerings and six-second hold. No resource grants/clock/AI changes or page errors. Local host-to-host route, not WAN/full eight-player proof. Later recovery/art changes were not in that round.
- New motion at **6b32648**:12CPU tests and376native studio frames, frontal/45degrees at3m/6m. Skin/cloth bounds and cleanup passed. Fixed-step studio is not natural Game cadence acceptance.
- Actual Game at **99ddc81**, two native Metal clients/Low30: three real captures, host→guest→guest, shared lives2/1/0 and all22structural checks. Native markers cover a4001.5ms approach9.79→minimum3.44m. Root inspected native contact/face samples and rehashed321runtime+6harness/helper+26rawfiles without mismatch. Optional CDP diagnostic failed0bytes; one console401 lacks URL/time attribution. No human listening, FPS or complete visual-cadence acceptance is claimed. See `S04-GLIDE-99DDC81-RESULTS.md`.
- Continuous rotation at **ee47be9**: four turns at two stations before real capture interrupted the third. Inspected wall samples are closed, but a266.6ms browser-performance gap remains unexplained; bridge rotation is untested. This does not close all black-panel/glow/lag reports.
- Eight-context attempt1 at **7b1623e** stopped HTTP guard with six title contexts/zero Games. Attempt2 at **507c84b** used bundled QA bytes and reached eight verified entries/contexts, but resource/ownership observation failed before accepted Game observations. Minimum free memory25%; original GPUreleasefalse is retained alongside later independent release proof. Neither run is an eight-player pass. S03 is auditing the cause on CPU before any fresh grant.
- Root independent checks:80 C4 CPU cases,49 C5 reducer cases,76 integrated economy/ritual/game cases,112C6DOMstates/6582assertions,12S03bundler tests and78corrected legacy-QA cases passed. Three mutation controls detect stale contracts/missing ledger fields. Eleven browser/device cases remain blocked in the legacy QA suite. Root early-timer fix has19focused cases and an original-versus-fixed control; CI confirms the complete source. DOM/CPU counts do not replace native/device testing.
- Current public507c84b entry matches a pristine production managed-network build. Fresh public two-Game/two-fake-mic smoke passed50.493s with advancing clocks/frames/data/audio and relay/relay paths. HTTP54224167bytes,RTC733647bytes,lease revoked and owned resources closed. Pre-admission failures/cleanup401 remain reported. Historical26edf62 results stay separately labelled in `PUBLIC-PREVIEW-20261110.md`.

## Remaining work and ownership

S03 owns eight-client resource/ownership diagnosis and evidence. Claude C6 owns the explicitly scoped remaining notch/safe-area, keyboard/sticky-header, feed/map and tablet-control overlaps. Root narrow-portrait font fix is integrated, so do not duplicate it. C4 may independently audit the new native artifacts without launching another browser; C5 responds to concrete recovery review findings. Existing completed tasks are not to be reimplemented. Assignment: `NEXT-WAVE-20261110.md`; single Claude prompt: `/Volumes/ChillNightDev/CLAUDE-RESUME-PROMPT.md`.

Still open: human listening to the complete mix; trusted public pointer lock/continuous rotation; eight actual Games on different physical networks/human mics; representative phones and performance; more-than-eight-type recovery-pile inspection. Straight-line recovery selection does not promise shortest walk across the river. No broad difficulty/price/recipe change was made.

## Storage

Primary WIP: `/Volumes/ChillNightDev/backrooms-game`, branchparty-scaling unchanged by Root. Integration: `/Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261109/integration`. The verified migration preserved50 pre-existing worktrees and WIP; other-project migration stays paused on user priority. Location/mount instructions: `/Volumes/ChillNightDev/PROJECTS-LOCATION.md`. All raw new evidence/builds remain on SSD.
