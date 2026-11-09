# S03 — admitted internet rooms and microphone

**09 Nov 2026:** 22 local server/session/voice tests pass. A separate Render **Free** admission/signaling service is live at **03e33400fa37ecd1b9152bc87852680168f50d61**, with 10-room capacity, exact production/release-preview CORS and current public two-context forced-relay smoke passing. Earlier public eight-context proof passed 28 voice pairs / seven data links. Root owns integrated frontend/gameplay/Android verification and production deployment.

Draft PR [#27](https://github.com/doandanh-zah/chill-night-danang/pull/27), branch `codex/web-demo-s03-review`, base `codex/unity-port` / `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7`. Worktree `/private/tmp/chillnight-pr-20261109-162955/s03`. Only [allowlisted S03 files](S03-evidence/committed-paths.txt) are committed; other streams' snapshot WIP and the original checkout were preserved. Shared node_modules was used read-only.

## Implemented

- **Net:** star data, eight reserved seats including concurrent handshakes, network/map/gameplay versions and explicit host admission before join resolves. Structural packet/size/rate/backpressure guards, lease heartbeat, graceful leave/kick, signaling reconnect, same-ID data recovery (10 s retry / 12 s host reservation). Locked rooms admit existing resumed identities and refuse fresh joins. No host migration or page-reload rejoin ticket.
- **Server:** member bearer authentication for ICE/heartbeat/locks/cleanup; authenticated same-room PeerServer forwarding, one live socket per leased identity, serialized socket replacement, raw-frame rate limits and no peer discovery. Anonymous room creation intentionally remains public, bounded by IP rate/room limits; it is not account authentication. Startup validates numeric limits and exact origins; malformed provider responses fail closed and roll back reservations.
- **Cold start:** abortable GET-only readiness polling for at most 90 s before exactly one create/join POST. Explicit warming/ready/signaling/error phases. Cancellation during pending GET/sleep and lost POST response without retry are tested.
- **TURN:** existing Cloudflare HTTPS broker, actual expiry preserved, bounded 30 s singleflight cache, no failure caching, per-client authorization. Direct server-key Cloudflare mode and optional Coturn remain available. No master key was retrieved/copied. Renewal rebuilds media and replaces data because PeerJS lacks public renegotiation; actual credential-expiry timing remains untested.
- **Voice:** eight-person/28-pair mesh, 40 kb/s Opus cap, trusted roster, deterministic dialer with serial-numbered call replacement, bounded retries, mic permission/device/input/output handling, mute/deafen, autoplay recovery, RMS and sanitized diagnostics. WebAudio setup is transactional; pending captures stop on close and replaceTrack waits are bounded to 3 s.
- **Foreground privacy:** restored `setForeground`/status contract. Background disables current sender and invalidates pending captures while preserving mute preference. Checks after getUserMedia and replaceTrack stop late captures even after resume; final enable state uses current mute/foreground. Background sample is zero. Root/S02 wires document and Android visibility hooks.
- **Interpolation:** nonfinite pose channels cannot poison interpolation. Gameplay semantics remain S02's responsibility; structural validMessage alone does not validate required gameplay fields or authority.

## Validation

| Check | Evidence / boundary |
|---|---|
| **22 local tests PASS** | [server-tests.txt](S03-evidence/server-tests.txt): admission/leases/versions/locks, auth/origins/limits, provider rollback, duplicate sockets/cross-room isolation, warmup/deadline/cancel/no-POST-retry, 80-request broker cache, mic transaction/teardown/foreground races. Root independently reran 22/22 at 03e3340. |
| Build and audit | [Build](S03-evidence/build.txt) passed; [dependency audit](S03-evidence/dependency-audit.json) reports zero vulnerabilities. |
| **Current public two-context smoke PASS** | [public-final-2.json](S03-evidence/public-final-2.json): public HTTPS/WSS, data round-trip, relay/relay media/data, positive RTP, current deployed 03e3340. |
| Current public boundaries/capacity PASS | [public-final-boundaries.json](S03-evidence/public-final-boundaries.json): all four exact origins, unrelated 403, unauthenticated ICE 401, ten rooms accepted, eleventh 503, all ten released. |
| Public eight-context smoke, earlier e3ad600 | [public-host-8.json](S03-evidence/public-host-8.json): 28 voice pairs / seven data links, relay/relay, fake mic, bounded counters; not repeated on final SHA. [Initial two-context result](S03-evidence/public-host-2.json). |
| Broker live burst, b0ebbd3 | [public-release-boundaries.json](S03-evidence/public-release-boundaries.json): ten admissions shared one credential group; all fixtures released. |
| Earlier local / Cloudflare WAN relay | [Direct](S03-evidence/network-browser.json), [forced relay](S03-evidence/s03-browser-relay.json), [TLS 443 only](S03-evidence/s03-browser-relay-tls443.json): 17 browser checks, eight contexts, 28 voice pairs. TLS run filtered to turns:443/tcp and all voice paths reported tls. Not physical-device or OS-firewall proof. |
| Initial commit-only export 24b2247 | [Browser](S03-evidence/commit-only-browser.json), [build](S03-evidence/commit-only-build.txt): 11 tests + 17 browser checks passed on that historical exported tree. Current source hashes are recorded separately in [review manifest](S03-evidence/review-source-manifest.json). |

## Public host and limits

URL **https://chillnight-network-test-20261109.onrender.com**, service `srv-dbopuu1srm7s73cogkn0`, workspace **zah**, **Free / one instance / Singapore / ten rooms / auto deploy off**. Deployment `dep-dboq5sijnfac73fmq080` is live at **03e33400fa37ecd1b9152bc87852680168f50d61**. Later documentation pushes do not redeploy. [Service proof](S03-evidence/render-test-service.json), [hosting details and origins](S03-HOSTING.md).

Only this new test service was created/updated. Existing Vercel frontend, Cloudflare TURN, other Render services, DNS, account plan and payment method were not changed by S03. The service reuses main's existing `/api/ice`; preserve it during root integration. Free compute does not prove remaining account allowances or zero overage. Render rooms are in-memory and lost on restart; no keep-awake cron, paid disk/add-on or scaling is installed.

All public tests were warm after deploy. **Unverified:** real idle wake, eight physical devices on distinct Wi-Fi/NAT/mobile networks, audible speech/real permission-autoplay/device-loss/background return, long TURN expiry/renewal, full gameplay rounds/replay and phone rendering performance. Do not hold root's pilot for a fabricated idle result; report these limits explicitly.

Earlier forced-relay bandwidth measured roughly 259–271 kb/s upstream and 264–267 kb/s downstream RTP per player across seven mesh connections. Counters exclude overhead/signaling and are not billing totals. Mesh remains appropriate for this eight-person pilot; no SFU runtime/CPU benchmark was performed. Earlier resource samples are aggregate browser-audio contexts without the game renderer.

## Integration handoff

1. Integrate S03 code through **03e3340** (foreground privacy), including earlier e3ad600 warmup and b0ebbd3 broker cache. Documentation-only head is reported separately in the final handoff.
2. S02 must supply semantic required-field/range/authority validation, full snapshot after reconnect, status/device/deafen/retry UI, single-pending-Net generation/cancel guard, and Voice-before-Net teardown. Root/S02 owns main/Android visibility hooks and complete release tests. [Exact API contract](S03-INTEGRATION.md).
3. Root owns integration with diverged main, preserving its ICE broker, frontend VITE_NETWORK_URL, preview/full-game E2E, production deployment and DNS. The server already permits the exact authorized production/release-preview origins. No merge is performed by S03; PR #27 remains draft.
4. PeerServer 1.0.2 has private cleanup timers without public dispose. Standalone shutdown closes sockets/HTTP and exits; tests use --test-force-exit. Repeated embedded services in a long-lived process are unsupported. Docker daemon was unavailable; optional Compose/Coturn is configuration validation, not runtime acceptance.
