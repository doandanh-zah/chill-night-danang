# Public production preview: two-Game relay smoke passes

**GPU released; browser, two contexts, PCs/tracks and the owned room are closed.** [Release marker](S03-PRODUCTION-PREVIEW-SECOND-DONE.json). Root granted exactly one new attempt after reviewing the recorder correction and after S01 released the GPU. One attempt ran under that grant; no reload or automatic scenario retry, and no further run.

## Exact source and scope

- Public frontend: https://chillnight-miquang-preview-20261110.onrender.com ; **`8dfeb0476515f70495fa73d6bd892683ee763293`**. Read-only Render get_deploy confirmed `srv-dbp1b97f3r2c73ctrbd0` /`dep-dbp1b9ff3r2c73ctrc30` live at that source immediately before launch. [Source proof](S03-evidence/production-preview-second-deploy.json).
- Committed harness **`c3df45451b8076c7dc0f61ac0bf37dbfb4c7e0d0`**, including recorder correction. Exact harness/recorder SHA256s are in the [unaltered runtime result](S03-evidence/production-preview-second-pass.json).
- Two isolated Chromium contexts on one Mac; low graphics,30fps setting, light analog. Actual production host/create, join, enable-mic and Start controls. Browser-native RTC/media observation plus forced `iceTransportPolicy:relay`; no Game handle, imported development modules, source/bundle/packet interception, pose/clock/AI change or teleports. No provider/env/deploy/restart/DNS mutation.
- This is a short **startup/data/voice smoke**. It establishes neither controller/pointer-lock behavior nor travel, cooking, altar, pursuit/life loss, win/loss, full-game completion, physical phones, different WiFi, human microphone capture or listening quality. The five-second observation finishes before pursuit activation.

## Observed acceptance

| Check | Actual evidence |
|---|---|
| Public UI and admission | Both production titles booted with no private dev handle. Host/create201, guest/join201, both lobby rosters2. Both actual mic controls enabled generated Chromium microphone tracks. |
| Two actual Game HUDs | Actual host Start clicked at12,648ms. By15,757ms both pages have `body.ingame`, visible HUD, `screen:play`, clock00:00 and three shared-life hearts. At20,766ms both remain playing/HUD visible and clocks read00:05. |
| Frame callbacks/data | Frame callback counters277→580 and269→570; these are callback observations, **not measured FPS**. Active data PCs remain connected/relay-only with selected relay/relay UDP. Host messages sent7→93, received2→65; guest sent4→65, received7→92. |
| Voice during actual Game | Both generated live enabled audio tracks and connected relay/relay UDP audio PCs. During the Game interval, host RTP sent+19,537 /received+19,543 bytes; guest sent+19,325 /received+19,424 bytes. Both directions advance. No hearing/audibility claim. |
| Corrected recorder | One scene-start native observation remains pending, then completes after**2,214ms**, exceeding the prior1800ms cutoff without aborting. Five pending reads; no15s gap or recorder error. This validates tolerance in this run, not the cause of the earlier attempt's delay. |
| Diagnostics | Zero pageerror or pre-cleanup console-error entries. Two public resource401 console errors occur at20,945/20,947ms with explicit `stage:cleanup`, after cleanup starts20,766ms. Their text is retained: `Failed to load resource: the server responded with a status of 401 ()`. Associated session-api401s and successful old-host-lease revocation are retained; no SDP, tokens, room/peer IDs or candidate addresses persist. |
| Cleanup | Both UI quit handlers invoked; every captured track ended and PC closed, contexts/browser closed. Own host lease DELETE204 and old ICE401. No local server started. |

## Separate budgets and artifacts

Started**2026-11-09T19:19:02.491Z**, completed19:19:23.645Z; recorded wall**21,172ms** includes cleanup. Budget120s; no time stop reached.

- **RTC:726,396 sampled aggregate candidate-pair bytes**, against24MiB cap. Both endpoints' sent+received and retained closed-pair maxima; this can double count and is not unique TURN egress or an invoice.
- **Browser HTTP:52,926,901 encoded bytes**, against64MiB cap. Static preview52,884,002; third-party38,726; backend/API4,173. Separately metered from RTC. Zero served-from-cache/disk/service-worker/prefetch flags. Only normal Game requests were loaded; no whole-dist download or cache warming/reload scenario. Provider metadata and Node cleanup requests are not static asset transfers.
- Original JSON: `raw/verification/s03-production-preview-1794251942473/result.json`. Sanitized stdout/stderr log: `/private/tmp/s03-production-preview-second-attempt.log`. Committed exact copy: [production-preview-second-pass.json](S03-evidence/production-preview-second-pass.json).

The [first authorized attempt](S03-PRODUCTION-PREVIEW-REPORT.md) remains unchanged and incomplete; this separately authorized run uses the fixed recorder and has its own source pin, result and marker. The earlier52 CPU tests/CI belong to harnessc3df454; the current report adds evidence only. No additional GPU work is implied or authorized.
