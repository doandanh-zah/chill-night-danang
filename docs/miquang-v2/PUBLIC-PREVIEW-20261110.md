# Public preview — current release, 10 November 2026

Playtest: https://chillnight-miquang-preview-20261110.onrender.com

This isolated preview is live at `111cdcc3d68fdb722214755ef5067bf323d1c4c8`, branch `codex/miquang-preview-20261110`, Render deploy `dep-dbpdc16c6qcc73abu930` (id from `/Volumes/ChillNightDev/artifacts/codex-deploy-111cdcc-iindG2jX/deployment-proof.json`). The build-command guard and deploy were changed in Render outside the Claude session, which has no Render access, so the guard text and auto-deploy setting were not read back. Canonical main and https://chillnight.thezah.space were not touched by this release.

The only deployable change from `507c84b` is 38 lines in `src/style.css`: HUD safe-area and thumb-control layout, checked at DOM level in `tools/claude-v2-guidance/touch-layout-fixture.mjs`. This is a playtest, not a claim that all eight-player, device or performance gates passed.

- Hosted CI [42775363254](https://github.com/doandanh-zah/chill-night-danang/actions/runs/42775363254) passed at this exact release.
- `index.html` and all JS/CSS under `assets/`, 29 files, matched a pristine managed-network build byte for byte. The entry `./assets/index-DX8amCjg.js`, 478075 bytes, SHA256 `c97df18ddd8a002c7cdb05aa8a9ed25b30edb93fb92443162766726758fd4f72`, has the same bytes as the `507c84b` entry under a new file name, so the stylesheet `./assets/index-BjbNDVJ7.css`, 31312 bytes, SHA256 `e75967b54ff93ec4fe6044d5fe6dcc504f0056f4e34042cd659b37a1368b5bbb`, is what identifies this release. Proof: `/Volumes/ChillNightDev/artifacts/preview-111cdcc/entry-check.json`.
- Backend stays `https://chillnight-network-test-20261109.onrender.com` (`srv-dbopuu1srm7s73cogkn0`). No provider, credential, paid plan, domain or backend policy change was made by this release.
- Fresh public two-Game/two-fake-mic smoke **PASS**, 50.124 s, HTTP 54224738 bytes, sampled RTC 713802 bytes. Clocks 00:00 to 00:04 and 00:00 to 00:05, frames, data and audio RTP advanced, data and audio selected relay/relay, both loaded-entry pins matched, no private DEV hook. The same four issues as the `507c84b` smoke are retained: two pre-admission backend request failures and a cleanup request failure with a 401. Old host lease revoked; tracks, peer connections, contexts and browser closed; external supervisor `ownedSurvivors` empty. Evidence: `S03-evidence/public-111cdcc/`.
- Local eight-Game attempt 4 at this commit passed in one machine with fake microphones and a QA bundle. Raw evidence: `/Volumes/ChillNightDev/artifacts/s03-eight-111cdcc-attempt4`. It is not eight physical users.

Not established by this release: human listening, trusted pointer lock, eight devices on separate Wi-Fi, a full round on this build, phone performance, real safe areas or real on-screen keyboards.

Shared free-resource quotas and cold starts still apply; remaining workspace allowance was not inspected and no unlimited-free claim is made.

---

## Historical deployment 507c84b (superseded, retained evidence)

Everything in this section describes the former release and must not be attributed to `111cdcc`.

This isolated preview is live at `507c84b044c042de8ea77988637101daee3e5439`, branch `codex/miquang-preview-20261110`, Render deploy `dep-dbp9dpgm7kps73a8iaug`. The build guard permits exactly this commit; auto-deploy remains off. Canonical main and https://chillnight.thezah.space remain unchanged.

The release includes authored suspended ghost motion, capture face/horror routing, C6 guidance and touch MIC/pause layout, nearest-known-site recovery/meal draw priority, reconnect corrections and the approved bánh-bao recording A. CPU/module/build/DOM checks and source-pinned native evidence have distinct boundaries; this is a playtest, not a claim that all eight-player/device/performance gates passed.

- Hosted CI [42752158947](https://github.com/doandanh-zah/chill-night-danang/actions/runs/42752158947) passed at this exact release. The early-timer budget defect and Linux narrow-HUD regression are covered by new checks.
- Public entry `./assets/index-F95ngbR9.js`,478075bytes,SHA256 `c97df18ddd8a002c7cdb05aa8a9ed25b30edb93fb92443162766726758fd4f72` matched a pristine managed-network build byte-for-byte. Proof: `/Volumes/ChillNightDev/artifacts/preview-507c84b/entry-check.json`.
- Existing backend stays `https://chillnight-network-test-20261109.onrender.com` (`srv-dbopuu1srm7s73cogkn0`,source`f85110d5a264b733cfaf096968d58c1fb995c7a5`). No provider, credential, paid plan, domain or backend policy change.
- Fresh public two-Game/two-fake-mic smoke **PASS**,50.493s,HTTP54224167bytes and sampled RTC733647bytes. Both clocks00:00→00:05, HUD/frames/data/audio RTP advance, and data/audio selected relay/relay. Both loaded-entry pins matched; no private DEV hook. Two pre-admission backend request failures and cleanup request/401 remain retained. Old host lease revoked; tracks/PCs/contexts/browser closed, external supervisor ownedSurvivors[]. This is not eight-user, human-mic/listening, pointer-lock or full-round acceptance. Evidence: `S03-evidence/public-507c84b/`.
- Local eight-context attempt2 at507c84b stopped on `resource-observation-failed`/`ownership-snapshot-failed` at31.922s, before any accepted Game observation. All8entry pins matched; HTTP209317314bytes,RTC5481934bytes,RSS3964928000bytes,minimum free memory25%,pageErrors0. It is a retained failure, not eight-player acceptance. Original cleanup says GPUreleasefalse/mediaunavailable; later independent exact-namespace/PID/start-time/port check confirms release separately. S03 owns the CPU diagnosis; no third native attempt has been granted.

Raw release evidence lives on SSD. Shared free-resource quotas and cold starts still apply; remaining workspace allowance was not inspected and no unlimited-free claim is made.

---

## Historical deployment26edf62 (superseded, retained evidence)

Everything below describes the former release and must not be attributed to507c84b.

# Public preview — 10 November 2026

Playtest: https://chillnight-miquang-preview-20261110.onrender.com

This isolated deployment is separate from main and https://chillnight.thezah.space. Auto deploy is disabled.

## Current frozen deployment

- Source `26edf62c4c5cc4a317d92613c14bac94a9da5b4c`, branch `codex/miquang-preview-20261110`.
- Static service `srv-dbp1b97f3r2c73ctrbd0`, live deploy `dep-dbp44eutlv9c73ef7nv0`.
- Build command refuses any other `RENDER_GIT_COMMIT`; Node 22.23.4, `npm ci --include=dev && npm run build`, output `dist`.
- Managed backend `https://chillnight-network-test-20261109.onrender.com`, service `srv-dbopuu1srm7s73cogkn0`, source `f85110d5a264b733cfaf096968d58c1fb995c7a5`, deploy `dep-dbp1bkutlv9c73f67vm0`.
- Backend keeps five exact allowed origins. No wildcard, ICE credentials, paid plan, spending limit or canonical domain was changed.

Public entry `./assets/index-qqsM7Zvn.js` is 466,361 bytes, SHA256 `30b841be40bc5e239878966bb63c9ed3056d283b5560182da88789003fc31760`. Coordinator fetched it over validated HTTPS and matched a pristine managed-network build. Proof: `/Volumes/ChillNightDev/artifacts/preview-26edf62/entry-check.json`.

This runtime is `588b78c` plus bounded transient character-loader retry. It includes initial ghost motion smoothing, the supplied-model capture face, horror bed/sting, approved bánh-bao recording A, brighter torch and conservative Low defaults. It does not include the later gait candidate, C6 guide or subsequent reconnect edge-case work.

## Actual public test

Two UI-created production Games advanced their clocks 00:00 to 00:05 with increasing frame/data activity. Two fake microphones sent bidirectional RTP; data and audio selected relay/relay paths. Both browser entry hashes matched the pinned build and no development-only hook was present.

The test took 49.34 seconds, received 51.7 MiB HTTP and sampled about 0.68 MiB candidate-pair traffic. No static-asset failure or page error was recorded. Two backend request failures before admission and cleanup request/401 messages remain in the report; this is not a claim of zero network errors. Lease DELETE returned 204, the old host token was revoked, and tracks, peer connections, contexts and browser closed.

Artifact: `/Volumes/ChillNightDev/artifacts/s03-public-smoke-26edf62-69cf248-1794261729057/result.json`.

This is a short two-Game smoke with synthetic microphone samples. It does not establish human listening, trusted pointer lock, eight devices on separate Wi-Fi or a complete public round.

## Retained failure and loader correction

The preceding public `588b78c` smoke failed before title/room creation with one static QUIC request error and actor-loader failure. The failed asset path was not retained, so no individual model can be named as the culprit. Evidence is preserved at `/Volumes/ChillNightDev/artifacts/s03-public-smoke-588-ea02bbf-1794260703436/result.json`.

All three actor GLBs were subsequently fetched HTTP 200 over validated HTTPS and byte-matched source. The hotfix retries recognized transient failures at most three attempts, waiting 200/600 ms, retains accurate asset/stage errors and cleans up resources after failure. Abort, 404, malformed assets and responses requiring Retry-After are not retried. Five independent CPU tests include the installed Three loaders. The successful public hotfix smoke did not induce another QUIC failure and is not a live fault-recovery test.

## Integration and acceptance

Integration `972ed1f` passed CI and a complete normal-clock two-Game local round at 1225.367 seconds with two shared lives. Actual capture/final-life and induced resume evidence also exist at their respective frozen sources. See `INTEGRATION-STATUS.md` for the current assembly and remaining reconnect/gait/device work. These results must not be attributed to this older public runtime.

Approved recording A remains SHA256 `dd911fd3131451cd732f272de9529322a131d13850898e12b60ad657ed36ac5c`. Human mix review is pending. The replacement player model is unselected. Continuous public camera-artifact acceptance, eight physical networks/microphones and representative phone performance remain open.

## Hosting boundary

The static site and existing backend use the selected free resources. Shared build/bandwidth allowances and backend cold starts still apply. Remaining workspace usage was not inspected; no unlimited-free or billing-balance claim is made. No paid resource or plan upgrade was selected.
