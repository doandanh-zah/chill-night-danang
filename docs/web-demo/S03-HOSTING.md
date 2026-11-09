# S03 public hosting — verified 09 Nov 2026

The existing frontend remains on Vercel and managed TURN remains on Cloudflare. The user authorized a separate free Render test service through root after inspecting available workspaces and selecting **zah**. Only that new service was created/updated. Existing Render services, production frontend/DNS, account plan and payment method were not changed by S03.

## Current runtime

| Field | Verified value |
|---|---|
| Workspace | zah / `tea-d7ffeoa8qa3s73di13i0` |
| Service | `chillnight-network-test-20261109` / `srv-dbopuu1srm7s73cogkn0` |
| URL | https://chillnight-network-test-20261109.onrender.com |
| Runtime | **Free**, one instance, Singapore, Node 22.23.4 |
| Deployment | `dep-dboq5sijnfac73fmq080`, **live**, completed `2026-11-09T10:40:31.825579Z` |
| Running source | `03e33400fa37ecd1b9152bc87852680168f50d61` |
| Limits | **10 rooms**, eight seats each; no disk/database/add-on |
| Auto deploy | **Off**; later documentation commits do not change the running SHA |
| Relay | Existing HTTPS broker `https://chillnight.thezah.space/api/ice` |

Render's separate `buildPlan:starter` field is a builder setting; the read-back runtime plan is **free**. [Sanitized metadata](S03-evidence/render-test-service.json) records this distinction and the error-level app log review (zero entries from 10:39:46 to 10:43:42 UTC).

Exact CORS origins, with no wildcard:

- `http://127.0.0.1:5193`
- `https://chill-night-danang-git-codex-web-demo-i-0954af-lilzahs-projects.vercel.app`
- `https://chillnight.thezah.space`
- `https://chill-night-danang-git-codex-web-demo-p-7366e5-lilzahs-projects.vercel.app`

All four return ready= true / HTTP 200 with exact allow-origin. An unrelated origin returns 403; unauthenticated ICE returns 401. Current running code accepted ten owned fixture rooms, refused the eleventh with 503 `service-full`, then released all ten. [Current boundary/capacity proof](S03-evidence/public-final-boundaries.json). Earlier [broker burst proof](S03-evidence/public-release-boundaries.json) also observed one credential group for ten admissions; unit tests verify 80 concurrent requests coalesce into one upstream issuance.

## Public transport acceptance

- **Current code:** [two isolated browser contexts PASS](S03-evidence/public-final-2.json), public HTTPS admission/WSS, star round-trip, real TURN relay/relay media and data, fake microphones, positive RTP counters.
- **Earlier e3ad600 code:** [eight contexts PASS](S03-evidence/public-host-8.json), **28 voice pairs / seven host data links**, all relay/relay; [initial two-context proof](S03-evidence/public-host-2.json). Later changes add broker caching, capacity/origins and foreground capture privacy; current two-context smoke and 22 local tests pass. The eight-context run was not repeated on the final SHA.
- The public harness has no local Node fallback, forces relay and stops at 165 s / 32 MiB sampled aggregate transport counters. Those counters are not provider invoice totals. No full-game/GPU workload is involved.
- These are **warm checks after deployment**, not a measured Render idle wake. Actual 15-minute-idle wake, eight physical devices on different Wi-Fi/mobile networks, audible speech and full-duration TURN expiry remain unverified. Root owns integrated frontend/gameplay/Android acceptance.

## Cold start and broker behavior

`NetworkSession.open` retries only idempotent GET `/readyz`: 90 s total, each request at most 10 s, polling every 2 s, abortable. It emits `warming-service` and `service-ready`; create/join POST is sent **once** after readiness. Missing relay, origin, authorization and rate failures fail promptly. The 22 local tests cover delayed readiness, deadline, cancel during GET/sleep, no POST retry, broker cache and foreground microphone privacy. S02/root owns single-pending-Net generation/cancel UI and document/Android visibility hooks; see [integration contract](S03-INTEGRATION.md).

The server reuses actual issued ICE credentials without retrieving/copying a master key. The broker's actual 7,200-second expiry is preserved. Responses are cached/singleflight for at most 30 s and never beyond expiry minus 60 s; errors are not cached and each client request still requires member authorization. Direct Cloudflare-key mode (600 s) and optional Coturn remain available but are not this runtime's secret source.

## Free-plan boundaries and selection

Official references were read on 09 Nov 2026:

- [Render Free](https://render.com/docs/free): 0.1 CPU / 512 MB, idle after 15 minutes without inbound HTTP/WS messages, wake around one minute, **750 instance-hours shared per workspace/month**, arbitrary restarts. Account bandwidth/build overages may bill when a payment method exists; without one, exhausted allowance can suspend services/builds. Connector metadata did not expose remaining quota/payment state. This is a verified free compute plan, **not an account-level zero-invoice guarantee**.
- [Render WebSockets](https://render.com/docs/websocket): public HTTPS/WSS share the service port; shutdowns/redeploys close sockets. In-memory rooms are lost on process restart. No synthetic keep-awake automation is installed.
- [Vercel Daemons](https://vercel.com/docs/daemons): current beta production-only/background-worker constraints did not fit this isolated test deployment. Functions do not supply this listener's shared in-memory registry.
- [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/): adapting PeerServer, room registry and lifecycle would require a separate implementation; not needed for this authorized free Node test host.

The user initially asked S03 to inspect workspaces because they did not remember which one. Read-only inventory found zah (one existing free service) and gimmeidea-test (two); root then obtained explicit **zah** selection. No existing service in either workspace was changed. The reviewed request template is [render-free-service.json](../../infra/network/render-free-service.json). Production frontend/main integration remains root's responsibility; S03 PR stays draft and is not merged here.
