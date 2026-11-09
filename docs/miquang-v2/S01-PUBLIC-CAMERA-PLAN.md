# S01 single deployed Solo/camera video attempt

Target: https://chillnight-miquang-preview-20261110.onrender.com ; root-declared deployed source8dfeb0476515f70495fa73d6bd892683ee763293. Root granted one GPU attempt after S03 closed its rooms/media/browser. Production/provider resources are not changed.

Harness: `tools/miquang-public-camera.mjs`, pure policy/byte meter and five CPU guards. `--prepare` imports no browser, sends no HTTP and prints the plan. `--run` requires both `S01_PUBLIC_GPU_GRANT=8dfeb0476515f70495fa73d6bd892683ee763293` and `S03_GPU_RELEASED=yes`. An exclusive ATTEMPT-STARTED marker prevents retry/overwrite at the output path. Commit/hash is recorded before launch.

One browser/context/page/navigation, fresh permissions with no microphone grant or mic clicks, service workers blocked. Normal read HTTP passes unchanged; unexpected mutating methods are blocked and fail the attempt. No response-body rewrite, local server, private Game handle, production-dev hook, localStorage setting override or seed/pose/clock/AI mutation.

Flow: wait for public title → save title screenshot/backend → click Solo → wait for actual in-game HUD → save screenshot → obtain pointer lock with at most one normal canvas click if needed. Walk withW for2s, then normal trusted mouse movement left/right for the remainder of a20s wall-clock sequence. Cursor positions remain150–850px inside1000x700; no direct camera calls. Record the entire page continuously to WebM from load through cleanup, with input segment timestamps and real input log. Save a few direction screenshots as well. If pointer lock, loading, page/console error or budget fails: preserve artifacts and stop, never reload/retry.

Hard budget90s including cleanup; scenario deadline72s reserves18s for quit/context/video/browser shutdown. HTTP streamed/final CDP encoded receive totals avoid double counting; completed Playwright request+response transfer totals provide a cross-check. Stop immediately at28MiB, fail if final observed total exceeds32MiB. In-flight overflow remains a failure, not an omitted counter. No full-dist fetch; observed normal HTML/main entry response hashes are recorded without a second request. Source8df provenance remains root-declared, not independently attested by a browser bundle hash alone.

Cleanup uses Escape/pause/quit UI where possible, then closes video context and the owning browser server, with bounded kill fallback. Report UI quit separately from process exit; retain failure video. No external Solo room is provisioned. Final GPU-DONE marker and explicit release are required regardless of result.

Acceptance is deliberately narrow: actual public boot/Solo, clock advancement, trusted left/right camera movement and continuous video review at spawn/short walk. Sent mouse events alone are not proof of camera motion; inspect the saved video. GPU backend and console/page errors are recorded. No full-city/full-round/voice/phone/FPS acceptance, and no claim that all historical black-panel cases are resolved.

Post-attempt CPU-only corrections: remote video uses saveAs before server close; native pointer diagnostics are passive DOM observations with readable event fields, not application handles or API overrides. The original failed attempt used457bd7e and did not collect those added diagnostics. No new run is authorized by the code change.
