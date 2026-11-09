# S03 — admitted internet rooms and microphone (draft PR)

**09 Nov 2026, Asia/Ho_Chi_Minh. Code + local admission/signaling + actual Cloudflare forced-relay tests pass. Release remains blocked on production signaling/admission hosting, combined semantic Game validation and physical-device listening.** No production deployment, merge, service purchase or secret download. Publishing authorization now permits S03-only commits/push and a draft PR; earlier no-commit wording is superseded.

Worktree: `/private/tmp/chillnight-pr-20261109-162955/s03`; branch `codex/web-demo-s03-review`; base `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7` / `codex/unity-port`. Other streams' snapshot WIP is excluded from staged/committed files. Package installs were not run against the shared, read-only `node_modules` symlink.

## Implemented and reviewed

- **Net:** data star, max eight reserved seats including simultaneous handshakes, network/map/gameplay checks and explicit host admission before `join()` resolves. Bounded structural packets, per-connection rate/backpressure, heartbeats, hello/admission timeouts, graceful leave/kick, cleanup, signaling reconnect and bounded same-ID data recovery (10 s retry / 12 s host reservation). Existing admitted identities can resume while locked; fresh locked joins are refused. No host migration or page-reload/in-round rejoin ticket.
- **Server:** authenticated PeerServer upgrades, same-room signaling, one live socket per leased identity, concurrent-upgrade serialization, raw-frame rate limits (including malformed JSON), no peer discovery; member bearer authentication for ICE/heartbeat/lock/cleanup. Anonymous invite-room creation remains intentionally public, bounded by IP rate and room limits; this is not account authentication. API bucket registry capped at 4,096 IPs. Startup rejects NaN/Infinity/out-of-range numeric limits and non-origin/wildcard allowlists.
- **TURN:** server-only Cloudflare key/token adapter requesting 600-second credentials, sanitized provider errors and rollback of failed admission reservations. Existing managed provider is preferred; optional Coturn HMAC REST deployment remains available. UDP/TCP/TLS, including managed TLS 443. Refresh rebuilds media and replaces client data make-before-break because PeerJS lacks a public renegotiation API. Accelerated renewal is tested; actual credential-expiry timing is not.
- **Voice:** eight-person / 28-pair mesh, 40 kb/s Opus cap per sender, trusted roster, receive-only silence, deterministic dialer/serial-numbered replacement of half-open calls, bounded retries, mic capture/denial/device-loss/input switching, supported output selection, mute/deafen, autoplay recovery, RMS and sanitized on-demand diagnostics. Transactional Web Audio setup preserves the working mic on setup failure. Closing while `replaceTrack` is pending immediately stops every pending captured stream; replacement waiting is bounded to 3 s.
- **Interpolation:** nonfinite pose channels cannot poison interpolation.
- **Deployment:** single-instance Node + Caddy with existing Cloudflare TURN (`compose.cloudflare.yaml`), or optional Coturn stack. Readiness distinguishes configured relay from proven allocation. No paid resource is provisioned. Server restart invalidates in-memory rooms; do not scale independent replicas without shared state/routing.
- **Dependencies:** Express 5.3.0, PeerServer 1.0.2, patched ws 8.22.2, Playwright 1.62.1. Final dependency audit: zero reported vulnerabilities.

## Test evidence and boundary

| Check | Result |
|---|---|
| `npm run verify:s03` | **11 passed**: atomic 8-seat contention/version/host lock/release, lease cleanup, missing-relay fail-closed, HMAC/expiry, unauthorized signaling/origin/body bounds, structural packets/finite poses, invalid startup limits, provider-failure reservation rollback, duplicate-socket replacement, cross-room isolation, unauthenticated API rate guard, and two mic transaction/teardown regressions. [Output](S03-evidence/server-tests.txt). |
| Local direct suite (earlier shared snapshot) | Eight isolated contexts / 28 voice pairs, all 17 checks. [Compact result](S03-evidence/network-browser.json). Source hashes distinguish this earlier snapshot from current review changes. |
| **Actual Cloudflare forced relay** | Eight separate Chromium contexts, owned local admission/signaling server, temporary credentials from the existing production broker. All **28 voice pairs and 7 host data links** assert relay/relay; all 17 checks pass. UDP/TCP relay protocols observed. [Result](S03-evidence/s03-browser-relay.json). |
| **TURN TLS 443 only** | Same eight-context regression, with every offered URL filtered to `turns:…:443?transport=tcp`, `iceTransportPolicy:relay`. All 17 checks pass; all voice candidate paths report **relayProtocol=tls**; data paths are relay/relay. [Result](S03-evidence/s03-browser-relay-tls443.json). This proves TLS relay, not an OS firewall policy or separate Wi-Fi devices. |
| Browser lifecycle checks | Ninth rejected, bad map rejected, star round-trip, fake-mic RTP, mute/deafen, input replacement, voice retry, signaling recovery, leave/replacement, locked join refusal, locked data recovery, ICE refresh retaining roster IDs, host loss and teardown. Permission denial/delayed result/autoplay rejection are explicit fixtures; real OS permission UI and hardware are not claimed. |
| Build / dependency audit / config | Vite build, npm audit, both Compose schema checks and `sh -n` pass. Docker daemon unavailable, so no container image build/start or self-hosted Coturn runtime claim. [Audit](S03-evidence/dependency-audit.json). |

These browser runs use the copied combined S01–S05 source snapshot. They exercise S03 transport/voice with an isolated HTML fixture, not a full 3D gameplay round. HMR is disabled and Vite cache isolated; no rendering/GPU benchmark was run. Temporary provider usernames/passwords and SDP/IPs are never persisted in evidence. Existing-relay tests have a 120 s hard runtime limit and buy no service; provider account remaining free allowance/billable usage was not inspected.

## Hosting discovery (fresh verification supersedes earlier inventory)

Authenticated Vercel metadata for project `chill-night-danang` lists **names only** `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` for preview/production. Current `https://chillnight.thezah.space/api/ice` returns expiring Cloudflare TURN credentials; `/readyz` is 404, so this is **not** the new admission/signaling service. No master key/token values were printed, decrypted, downloaded or committed; temporary browser ICE credentials were held only in memory.

`origin/main` at `6bdc78df2ceb2def44f31bbf1cdf24f50355cb74` contains existing `api/ice.js` and `src/rtc-config.js`; root must preserve that endpoint when integrating main. They are not copied into this PR from the diverged base. The broker currently issues **7,200-second** credentials. The fixture holds them only in memory and conservatively caps its refresh metadata at one hour; it does not claim to shorten/revoke the actual credential. The **new** Node adapter requests 600 s through the official API; mock-provider tests cover that request/error contract, while actual relay tests use the existing broker rather than retrieving its master token.

The owner confirmed Vercel + Cloudflare, no Render. No Render workspace was selected or service created. No general Cloudflare zone/account management access was available; account quota, deployment rights and remaining free allowance were not verified. Managed TURN removes the need for a new Coturn IP/certificate. What is still missing: an owner-selected **single-instance Node admission/signaling host**, its HTTPS/WSS hostname/deploy access, server-only provider configuration and exact frontend allowlist. Code and concrete Compose configuration are ready for that target; no production changes were authorized.

## Bandwidth/resource decision

| Run | Upload RTP per player | Download RTP per player | Voice pairs |
|---|---:|---:|---:|
| Forced Cloudflare relay | 259.18–267.28 kb/s | 263.65–264.72 kb/s | 28 |
| TLS 443 only | 262.94–271.21 kb/s | 264.83–266.77 kb/s | 28 |

Counters are RTP payload sampled on each page's monotonic clock after warm-up, excluding transport overhead, game/signaling bytes and provider billing. Resource samples in the linked JSON measure aggregate Chromium CPU/RSS for all eight audio contexts/controls, without 3D; they are not phone requirements or SFU/server benchmarks. Initial invalid RTP-stat clock samples were discarded during development rather than used as throughput claims.

Keep mesh for the eight-person pilot: seven encodes/PCs per participant, at the 7×40 = 280 kb/s ceiling. An SFU projection gives one ~40 kb/s upstream stream per participant, seven downstream streams, ~320 kb/s server ingress / 2.24 Mb/s server egress; no SFU CPU/latency benchmark was run. 2.24 Mb/s is about **1.01 GB per room-hour** payload before overhead. Actual Cloudflare billing is outgoing relay bytes including overhead, not these RTP counters. Its [FAQ](https://developers.cloudflare.com/realtime/turn/faq/) documents a shared 1,000 GB free tier then $0.05/GB; the remaining account allowance is unknown, so there is no zero-bill claim. No purchase/new recurring service was made. See [SFU architecture](https://docs.livekit.io/reference/internals/livekit-sfu/) for the projection, not a claim this app uses LiveKit.

## Root review, dependencies and release blockers

1. **S02 semantic validation is required.** `validMessage` is a generic structural/numeric/size guard, not a gameplay schema. Root reproduced `{t:'st',x:1,z:2}` passing it and corrupting Game yaw/pitch. S02 owns required-field/range/action/authority checks and regressions. S03 intentionally does not edit Game/main/config. Integrate and verify that fix before release.
2. S02 must retain UI device/deafen/retry/status wiring, close Voice before Net, remove its conflicting silence kick and send a full snapshot after `reconnected`. Combined Night 1 rounds/replay and real-time rendering evidence belong to S02/S04; S03's transport fixture cannot establish them.
3. S01 map/version PR [#23](https://github.com/doandanh-zah/chill-night-danang/pull/23) and S02's integration PR are reviewed against the same `codex/unity-port` base. S03-only server/fixture changes are separately checkable; combined gameplay depends on their reviewed commits. Root owns integration with the substantially diverged main.
4. Deploy the new admission/signaling service only to an approved target, then verify its public WSS/session lifecycle and set preview `VITE_NETWORK_URL`. Preserve main's existing broker. Do not substitute unadmitted public PeerJS for the default path.
5. Still required: eight physical devices on distinct Wi-Fi/NAT/mobile networks; audible two-way speech; real permissions/autoplay/device loss/output selection/background-return; long actual TURN expiry/renewal. Local/browser relay success does not establish those.
6. PeerServer 1.0.2 owns two private cleanup timers with no public dispose API. Standalone shutdown closes sockets/HTTP and exits; tests use `--test-force-exit`. Repeated embedded services in a long-lived process are not supported.

Exact API/call-site requests: [S03-INTEGRATION.md](S03-INTEGRATION.md). Deploy steps: [infra/network/README.md](../../infra/network/README.md). PR remains **draft**, no merge/deploy. Publication identity and commit-only validation are recorded below when created.
