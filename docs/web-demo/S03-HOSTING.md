# S03 free hosting checkpoint — 09 Nov 2026

## Workspace access status (for root coordination)

Render MCP authentication works. The user has now explicitly confirmed **zah** through the coordinating chat; request-scoped workspace ID is `tea-d7ffeoa8qa3s73di13i0` (no global selector mutation needed).

| Workspace | ID | Read-only inventory |
|---|---|---|
| zah | tea-d7ffeoa8qa3s73di13i0 | One existing free web service: nhan-moc-api, Singapore |
| gimmeidea-test | tea-d4jc0iqli9vc738c8gq0 | Two existing free web services: solrem-backend, DSUC-Labs |

S03 asked the user to select a workspace with the async question. The user directly replied **“check đi, tôi cũng ko nhớ cái nào”**. On that explicit instruction S03 read both inventories without modifying them. Root subsequently requested that selection happen in the coordinating chat; **the user subsequently confirmed zah through root; only that workspace may be used now**. No service was created, modified, upgraded, downgraded or restarted. Remaining free hours/bandwidth/pipeline allocation, payment-method state and spending limit have NOT been read.

Exact source: `render_get_selected_workspace` returned “no workspace selected … ask the user which workspace to use — do NOT pick one yourself”. The loaded skill `/Users/doandothanhdanh/.codex/plugins/cache/openai-curated-remote/app-6a624c56bfe081918f7544f7d58f6faf/1.1.0/skills/render-deploy/SKILL.md` delegates access checks to `references/render-access.md`, which says “If no workspace is selected—or if the intended workspace is ambiguous—list the available workspaces and have the user identify the correct one.”

## Official platform comparison

Fetched and read official references on 09 Nov (Markdown through HTTP client when browser fetch rejected `text/markdown`):

- [Render Free](https://render.com/docs/free): free web service is 0.1 CPU / 512 MB; idles after 15 minutes without inbound HTTP or WebSocket messages; wake about one minute. 750 instance-hours **shared per workspace/calendar month**, not per service. Free instances can restart any time. No disk or scaling. Bandwidth and pipeline overage can be charged when a payment method is present; without one, exhausted allowance suspends services/builds. Service plan `free` alone is not proof of zero overage risk or remaining quota.
- [Render WebSockets](https://render.com/docs/websocket): HTTP and public WSS share the single service port; no fixed WebSocket duration, but instances/redeploys can close them. Active PeerJS heartbeat messages count as real inbound session traffic. No synthetic keep-awake automation is planned. Restart loses this service's in-memory rooms; reconnect cannot recover across a new process.
- [Render compute catalog](https://render.com/docs/compute-plans): metadata Plan ID `free` is current and accepted by the connected `create_web_service` schema. The intended request explicitly sets `plan:free`, one instance by free-plan constraint, no datastore/add-on/disk. The create response must be read back to verify free, region, branch and single instance before testing.
- [Vercel Daemons](https://vercel.com/docs/daemons): long-running containers are available on Hobby, but current beta runs only with production deployments, **not preview**, and is described for pull-based/background workers. Not selected for this authorized test-only task; WebSocket Functions do not supply a single shared in-memory room registry.
- [Cloudflare DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) / [Node compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/): SQLite-backed DO are available on Free with daily hard quotas. Using them safely would require adapting PeerServer/registry lifecycle/hibernation, not just deploying this Node listener unchanged. No Cloudflare management connector or authenticated Wrangler CLI was available; plugin search found no Cloudflare management plugin. Do not rewrite PeerServer to DO while a free Node host is viable.

**Selected technical candidate: Render Free, separate TEST admission/signaling service, Singapore**, existing Cloudflare TURN for media. Workspace is confirmed; actual free-usage/no-charge metadata must still be checked before creation.

## Concrete prepared deployment

`infra/network/render-free-service.json` is the reviewed direct-create request template: repo/branch PR27, Node 22, `npm ci --omit=dev`, `node server/network.mjs`, `plan:free`, `autoDeploy:no`, exact test origin `http://127.0.0.1:5193`, maximum one room, no extra resources. No full-game Vercel preview or DNS change is part of this deployment.

Secret-free reuse option: `TURN_PROVIDER=broker`, `TURN_CREDENTIAL_ENDPOINT=https://chillnight.thezah.space/api/ice`. The Node service obtains **actual issued ICE credentials** over HTTPS from the already deployed broker, preserves its true 2-hour expiry and bounds the response. It never downloads/decrypts/copies a TURN master key/token, nor treats encrypted Vercel metadata as a usable token. Its client-facing room/session ICE endpoint remains bearer-authenticated. The existing public broker retains its own best-effort guard/quota limitations and is not claimed to be newly account-authenticated. Direct Cloudflare-key mode (600 s) remains available when a secure authorized runtime secret mechanism is supplied.

Cold start: `NetworkSession.open` polls only idempotent `GET /readyz` within a 90-second total deadline, each GET bounded to 10 s; cancel aborts GET/poll sleep. It emits `warming-service` / `service-ready` status with timing. Only after readiness is create/join POST issued **once**. Missing relay/origin/rate errors fail promptly. Root/S02 should map these status phases and `network-service-startup-timeout` to readable UI. Local test suite covers delayed-ready HTML/503, cancel before allocation, deadline and fail-closed relay; current 16 tests pass. Live cold-start latency is not yet measured.

## Deployment/acceptance gate

1. Workspace selection is complete (zah). Inspect that workspace's actual included usage/payment/spending controls if available; do not change its account plan or services. If no-charge conditions cannot be established, report that missing metadata rather than assuming `free` prevents overages.
2. Commit/push the request/config + cold-start change to PR27. Create only the named TEST service with explicit `plan:free`, no automatic deploys or add-ons; verify returned plan/instance/branch before any smoke.
3. Capture actual deploy ID/commit and wait for `live`; test public HTTPS `/healthz` + `/readyz`, authenticated room admission and WSS. Reusing a local Node result is not public-host proof.
4. Run 2-/8-context **public-service** forced-relay smoke from fixed allowed origin with hard wall-clock/volume limits; save sanitized counts/candidate types/RTP only. No SDP, candidate IPs, credentials or master secrets.
5. Report whether testing was warm or followed actual idle spin-down. Unit cold-start scenarios are not proof of Render idle wake. Do not claim physical different-Wi-Fi/listening or full gameplay acceptance.

Confirmed creation target: `zah` / `tea-d7ffeoa8qa3s73di13i0`; test service name `chillnight-network-test-20261109`, source PR27 branch with auto deploy OFF. Exact origins: `http://127.0.0.1:5193` and `https://chill-night-danang-git-codex-web-demo-i-0954af-lilzahs-projects.vercel.app`. This is not permission for production DNS/frontend or any other Render service.
