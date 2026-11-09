# S04 baseline local managed fixture on SSD

Source basecb289439885da847bb4af64aa4d5908362536e0b. The five files in2be7e8a were not integrated in that checkpoint: config adapter, its CPU tests and plan/proof logs only; no Net/Game/provider change. They are cherry-picked on this isolated S03 SSD branch. No source from the old Mac/tmp paths is used.

## Concrete backend

```sh
cd /Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261109/s03-capture-fixture
S03_FIXTURE_OUT=/Volumes/ChillNightDev/tmp/s03-capture-baseline \
  node tools/s03-capture-service.mjs --run
```

Listener127.0.0.1:60441; only frontend Origin `http://127.0.0.1:60440` is allowed. Baseline keeps default ICE TTL600s and member lease90s, so capture does not have an intentionally short rotation inside its180s scenario. Optional `--rotation` uses the already validated120s minimum, but observer acceptance remains separate. `--prepare` starts no HTTP/server/browser.

The launcher writes fixture.json and readiness.json with its PID, Git source/hash manifest, actual health/ready/CORS/auth checks and fixture SHA256. A SIGTERM/SIGINT closes only this local process/server and writes CLOSED.json. No browser/GPU or Render/Cloudflare operation is performed. The user/runtime tokens never enter these plan/readiness files.

## Policy mismatch must be reviewed before S04 launch

The backend correctly reports `ready:true, relayReady:false, mode:development-direct`. The fixture JSON says `owner:S03, mode:local-managed-direct, requireRelayReady:false, rotationResume:null`. It cannot honestly satisfy the current S04 validateFixturePlan's requirement requireRelayReady:true. The existing frontend also defaults to requireRelay:true, so merely allowing false in the policy is insufficient.

Root/S04 can keep capture independent of rotation by reviewing a small explicit **DEV + loopback-only client configuration bridge**:

1. S04 policy accepts local-managed-direct/requireRelayReady:false only with both clean HTTP loopback service and frontend origins; retain existing relay-ready path for other fixtures. rotationResume remains null.
2. Root/S02's Main constructor options consume a named test-only Vite define (for example VITE_NETWORK_TEST_DIRECT=true), gated by import.meta.env.DEV and loopback URLs, to pass the existing Net option `requireRelay:false`. Production defaults remain strict. S04 runner supplies that define only after validated fixture mode. This is a proposal, **not implemented/approved by S03**; it avoids Net prototype/packet rewrites and needs owner review/tests.
3. Alternative is root explicitly allowing the existing S02 options-only bootstrap adapter in the S04 plan. That would need an honest policy/boundary exception because the present plan forbids prototype wrapping. No such adapter is silently installed here.

Do not set requireRelayReady:true or fabricate TURN URLs/credentials just to pass the policy. Do not use VITE_NETWORK_MODE=direct: that is the legacy PeerJS-cloud bypass, not this managed fixture. The current Net has no VITE_NETWORK_REQUIRE_RELAY flag; defining a nonexistent flag alone does nothing. The optional startCaptureCase hook runs only after both Games start and cannot fix initial admission/readiness.

No S04 policy/runner/Main/Net/Game file is changed in this handoff. The local backend is reviewable/usable once the owner-approved client/policy bridge is in the frozen source. `rotationResume:null` must remain ice.requested:false/not-run. No actual capture or rotation acceptance is claimed.
