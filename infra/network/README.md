# S03: room/signaling service and authenticated TURN

No infrastructure has been purchased, created or changed. The owner confirmed frontend **Vercel + Cloudflare**, no Render service. Fresh review found an existing Cloudflare TURN provider: prefer `compose.cloudflare.yaml` (see its section below), which needs Node + Caddy only. The Coturn stack in the earlier sections is an optional self-hosted alternative, not a requirement. Both use a separate single-process Node admission/signaling service. Frontend remains on Vercel. The service's in-memory admission registry requires one process/replica; restart expires rooms. Do not run this registry as independent serverless instances or scale replicas without shared state and signaling routing.

Vercel now supports [WebSockets](https://vercel.com/docs/functions/websockets); that does not make this in-memory registry shared or supply the TURN UDP listener. Cloudflare supports [proxied WSS](https://developers.cloudflare.com/network/websockets/). Its ordinary [HTTP proxy port list](https://developers.cloudflare.com/fundamentals/reference/network-ports/) is not a UDP/TURN relay. `TURN_HOST` must resolve directly to the TURN host (DNS only). A Worker/Durable Object signaling replacement is possible future work; it is not implemented by this Node deployment.

## Local development (explicit direct-only fixture)

Node 22+:

```sh
npm ci
NETWORK_ALLOW_DIRECT=true NETWORK_ORIGINS=http://127.0.0.1:5173 PORT=8787 npm run network:dev
```

In a separate shell:

```sh
VITE_NETWORK_URL=http://127.0.0.1:8787 npm run dev -- --host 127.0.0.1
```

For a deliberately local test use `new Net({serviceUrl:'http://127.0.0.1:8787',requireRelay:false})`; the normal UI retains relay-required behavior. Production rejects `NETWORK_ALLOW_DIRECT=true`. Missing TURN returns `503 relay-not-configured` from `/readyz` and room creation; it never claims internet readiness on STUN alone. `VITE_NETWORK_MODE=direct` is a separately explicit legacy PeerJS-cloud escape hatch, not the recommended deployment.

## Deploy on an owner-authorized existing Linux VM

Prerequisites: Docker Engine + Compose; static public IPv4 (or configure Coturn external/public mapping yourself for a NAT'd VM); two DNS records such as `signal.example.com` and `turn.example.com`; a publicly trusted ACME certificate for TURN. This stack is configured for a directly routed public address. No Cloudflare Origin CA or self-signed TURN certificate: browser ICE TLS must trust the CA.

1. Create the two DNS records in the intended Cloudflare zone. TURN: **DNS only**. Signal may be proxied with WebSockets enabled, or DNS only. Use the real frontend origin(s) exactly; no `*` or preview wildcard. Cloudflare zone access was not inspected in S03.
2. Prepare `/etc/cnd/network.env` from `infra/network/network.env.example`. Set every example hostname/IP/path. Do not put server secrets in `VITE_*` or frontend files.
3. Generate a master secret on the server, without printing it:

```sh
sudo install -d -m 700 /etc/cnd
sudo sh -c 'umask 077; node --input-type=module -e '\''import {randomBytes} from "node:crypto"; import {writeFileSync} from "node:fs"; writeFileSync("/etc/cnd/turn-secret",randomBytes(48).toString("base64url"),{mode:0o600,flag:"wx"});'\'''
```

4. Obtain a TURN certificate through your existing ACME setup. Example with Certbot's Cloudflare DNS plugin installed: `certbot certonly --dns-cloudflare --dns-cloudflare-credentials /etc/cnd/cloudflare.ini -d turn.example.com`. Use a zone-scoped DNS-edit token in that private credentials file, not chat/source. Copy the resolved PEM files into `/etc/cnd/turn-tls/` (regular files, not the `live/` symlinks that point outside the container mount):

```sh
sudo install -d -o 65534 -g 65534 -m 700 /etc/cnd/turn-tls
sudo install -o 65534 -g 65534 -m 400 /etc/letsencrypt/live/turn.example.com/fullchain.pem /etc/cnd/turn-tls/fullchain.pem
sudo install -o 65534 -g 65534 -m 400 /etc/letsencrypt/live/turn.example.com/privkey.pem /etc/cnd/turn-tls/privkey.pem
```

Refresh those copies after ACME renewal and restart the TURN container during a maintenance window. Coturn runs as UID 65534; its private generated config and pidfile use an owner-writable tmpfs. The master secret is shared through Compose secrets, never a client bundle or command argument.

5. Open inbound TCP 80/443 for Caddy ACME/API/WSS, UDP/TCP 3478, TCP 5349 (TURN TLS), UDP 49160–49559 (relay allocations). Keep Node 8787 loopback only. Outbound traffic to peer addresses must be allowed. Default relay capacity is intentionally limited to one 8-person room (`NETWORK_MAX_ROOMS=1`), 64 allocations per credential, 256 total allocations. Measure and change these limits deliberately before serving more rooms.
6. Review and start only when deployment is authorized:

```sh
docker compose --project-name cnd-network --env-file /etc/cnd/network.env -f infra/network/compose.yaml config --quiet
docker compose --project-name cnd-network --env-file /etc/cnd/network.env -f infra/network/compose.yaml build network
docker compose --project-name cnd-network --env-file /etc/cnd/network.env -f infra/network/compose.yaml up -d
curl --fail https://signal.example.com/readyz
```

`ready:true,relayReady:true` confirms service configuration, **not** a successful relay allocation. Caddy access logs are off because PeerJS query strings contain short-lived signaling tokens. Do not log full WebSocket URLs, authorization headers, `/api/ice` responses or SDP.

7. In a **reviewed Vercel preview**, set only `VITE_NETWORK_URL=https://signal.example.com` and build. The public frontend needs no TURN master secret. Keep production untouched until the cross-network checks below pass.

TLS 5349 handles TLS-capable networks that permit that port. For restrictive networks permitting only TCP 443, run TURN TLS on a dedicated public IP/host with `TURN_TLS_PORT=443`, its own certificate, firewall and permission to bind 443; do not conflict with Caddy on the same IP:443. The supplied one-IP Compose defaults to 5349. A second TURN instance can be deployed with the same REST-auth secret; otherwise split API/signaling and TURN stacks. TLS-443 runtime/capability changes on that second host remain to be validated. UDP, TCP and TLS URIs are all sent to the browser; actual selection must be checked with diagnostics.

## Security and lifecycle contract

- Invite-code rooms intentionally allow anonymous players. Server-issued opaque **member bearer tokens**, bound to a room and peer ID, authenticate ICE/heartbeat/leave requests; this is not user-account authentication. API limits: body 4 KiB, IP rate 240/min, explicit origins, bounded rooms, 90 s lease, 8 h room lifetime. Secrets and tokens are omitted from diagnostics.
- Authoritative admission reserves 8 seats including pending joins; clients must match network/gameplay/map versions. Host also reserves before P2P hello and validates membership through the server. Host locks forbid new players; only an existing admitted ID may resume for 12 s. Intentional leave/kick removes its admission; stale heartbeat/host departure cleans the room. No host migration/persisted reconnect ticket after page reload.
- Signaling WebSocket upgrade checks leased ID/token/origin, bounds payloads and message rate, restricts signaling to the same room, and disables peer discovery. `peer` 1.0.2 has private cleanup timers without a public stop API: the standalone server exits after socket/HTTP shutdown; test runners use `--test-force-exit` after assertions. `createNetworkService.close()` should not be treated as an embeddable reusable lifecycle API for many instances in one long-lived process.
- `/api/ice` returns a 10-minute username plus HMAC-SHA1 credential per [Coturn REST authentication](https://github.com/coturn/coturn/blob/master/README.turnserver). Only the master key stays server-side; issued expiring credentials necessarily reach the browser. Refresh runs every 15 s when expiry approaches. PeerJS lacks a public renegotiation API, so voice redials and client data links are replaced before expiration, preserving player ID. Newer voice calls replace half-open older calls, using per-caller serials. Bounded recovery may pause sound briefly; it is not seamless media migration.
- Game data is a star; voice stays a full mesh. Packets are bounded to 64 KiB, finite numeric values, bounded nesting/arrays and rate/backpressure limits. Full gameplay state/authorization still belongs to S02's host validation.
- TURN disallows loopback/private/link-local/multicast peers; quotas bound resource use. No unauthenticated ICE endpoint or static TURN password is shipped in JS.

## Verification

```sh
npm run verify:s03
npx playwright install chromium # only if this machine lacks the matching browser
npm run verify:s03:browser
```

The browser runner starts local signaling + isolated Vite itself and uses eight separate contexts, no production service. It labels permission/autoplay mocks and fake microphone evidence. JSON/PNG are under `raw/verification/s03-*`.

A configured public relay can be exercised without changing a deployment:

```sh
S03_SERVICE_URL=https://signal.example.com S03_FORCE_RELAY=true npm run verify:s03:browser
```

Add the runner's local origin to a **test service's** exact allowlist first; the local runner currently chooses an ephemeral port, printed in its log. For a fixed allowlist use `S03_TEST_PORT=5193` and allow `http://127.0.0.1:5193`. Relay mode must assert `localType=remoteType=relay` for all 28 voice pairs and the data links. Follow with UDP-blocked / TLS-only firewall tests, credentials expiry/renewal, device changes and an actual listening test with eight devices on different Wi-Fi/mobile networks. The local direct fixture cannot prove any of those WAN/TURN transport claims.

Current status, exact results, bandwidth/resource measurements and remaining prerequisites: [S03-REPORT.md](../../docs/web-demo/S03-REPORT.md).

## Existing Cloudflare TURN (preferred discovered path, 09 Nov review)

Fresh inventory: current Vercel metadata has `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`; existing `https://chillnight.thezah.space/api/ice` returns managed TURN credentials (UDP/TCP/TLS, including TLS 443). Values were not printed or persisted. Main commit `6bdc78df2ceb2def44f31bbf1cdf24f50355cb74` owns that endpoint; preserve it during integration. The new Node service can reuse this provider directly:

- `TURN_PROVIDER=cloudflare`
- `TURN_KEY_ID` = existing key identifier
- `TURN_KEY_API_TOKEN_FILE` = private token file, or server-only `TURN_KEY_API_TOKEN`
- `TURN_TTL_SECONDS=600` (validated 120–3600)

Use `infra/network/compose.cloudflare.yaml` with `SIGNAL_HOST`, `NETWORK_ORIGINS`, `TURN_KEY_ID`, `TURN_API_TOKEN_FILE`. It starts Node + Caddy only and requires inbound 80/443, no TURN port range or self-hosted TURN TLS certificate. Put the existing key/token into the chosen server's secure configuration directly; do not paste it into chat, download it into this checkout, or use `VITE_*`. Review/build/start commands are the same as above with `-f infra/network/compose.cloudflare.yaml`. No infrastructure is created by preparing/reviewing this configuration.

The remaining host input is for **single-instance admission/signaling**. A Linux Coturn host is no longer a prerequisite when using this managed provider. Do not replace default admission with unguarded public PeerJS.

Provider specification: [credential generation](https://developers.cloudflare.com/realtime/turn/generate-credentials/) and [TURN transports](https://developers.cloudflare.com/realtime/turn/). Cloudflare documents a shared 1,000 GB free tier and $0.05/GB after it in its [pricing FAQ](https://developers.cloudflare.com/realtime/turn/faq/); account usage/remaining allowance was not inspected, so no zero-bill guarantee is made. Existing-relay tests have a 120-second hard duration limit; they purchase no resource and change no deployment. New code reports provider failures without upstream bodies/tokens and rolls back the reserved room/member on issuance failure.

TLS-443-only regression: `S03_FORCE_RELAY=true S03_RELAY_TRANSPORT=tls443 S03_ICE_ENDPOINT=https://chillnight.thezah.space/api/ice npm run verify:s03:browser`. This keeps local authenticated admission/signaling, uses the existing endpoint only for expiring ICE credentials, persists no credentials, and asserts relay candidate types. It is not a public deployment or physical-mic test.

## Verified free Render TEST host

The direct-create request is `infra/network/render-free-service.json`: Node 22, Singapore, **plan `free`**, one instance under Free constraints, `autoDeploy:no`, no disk/database/add-on and no production frontend/DNS change. It reuses the existing HTTPS broker with `TURN_PROVIDER=broker` / `TURN_CREDENTIAL_ENDPOINT`; no provider master token is required. Actual broker expiry is preserved (currently 2 h), not relabelled as a 600-second credential. The user selected zah through root; this separate test service is live with ten rooms, one Free instance and auto deploy off. Other services were untouched. Account allowance/payment metadata remains unverified.

Current official [Free limits](https://render.com/docs/free): 750 running hours shared per workspace/month, idle after 15 minutes without inbound HTTP/WS messages, wake around one minute, possible arbitrary restarts and no persistent disk. In-memory rooms are lost on restart. Outbound bandwidth and pipeline-minute overage can be billed if a payment method exists; `plan:free` is not proof of remaining allowance or zero overage. No keep-awake cron or automatic paid upgrade is provided.

Client readiness retries only GET `/readyz` for at most 90 s and can be aborted; room creation/join POST happens once after readiness. See S03-INTEGRATION.md for exact phases/error names and the S02 cancellation/generation guard. Public acceptance uses `S03_SERVICE_URL=https://chillnight-network-test-20261109.onrender.com S03_PLAYERS=2 npm run verify:s03:public`, then eight players. The harness accepts only that TEST onrender hostname family, has no local server fallback, uses allowed origin `http://127.0.0.1:5193`, forces relay, and stops at 165 s or 32 MiB sampled aggregate transport counters. This is not provider invoice accounting or physical-device evidence. The public TEST host is now live and both public 2-/8-context smoke runs pass; see S03-HOSTING.md for source SHA, plan metadata, proofs and warm-only limits.

Current deployed SHA, exact origins, public proofs and remaining acceptance limits are recorded in [S03-HOSTING.md](../../docs/web-demo/S03-HOSTING.md).
