# S04 baseline: local managed service with real broker ICE

Root selected the existing broker path; no DIRECT bypass or frontend/runtime/policy change is needed. The local signaling/room service uses the existing real https://chillnight.thezah.space/api/ice issuer. No master token is read/copied. The approved one-room probe validates issued ICE, then revokes its own room. This is credential readiness, not a selected TURN allocation/browser/Game proof.

## Running instance on SSD

- Listener: **http://127.0.0.1:60441**; allowed frontend origin **http://127.0.0.1:60440** only.
- PID **73161**, execution session24726, launched from committed **ae71b89bdd69a5594b09dfb3435d247bb3e9ac09** in `/Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261109/s03-capture-fixture`.
- Fixture: `/Volumes/ChillNightDev/tmp/s03-capture-baseline/fixture.json`.
- SHA256: **08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555** (exact pretty JSON +newline bytes).
- Readiness/probe record: `/Volumes/ChillNightDev/tmp/s03-capture-baseline/readiness.json`; log: `/Volumes/ChillNightDev/tmp/s03-capture-baseline.log`.

```json
{
  "owner": "S03",
  "serviceUrl": "http://127.0.0.1:60441",
  "frontendOrigin": "http://127.0.0.1:60440",
  "requireRelayReady": true,
  "rotationResume": null
}
```

Actual config is exactly the approved readConfig input:

```js
readConfig({
  TURN_PROVIDER: 'broker',
  TURN_CREDENTIAL_ENDPOINT: 'https://chillnight.thezah.space/api/ice',
  NETWORK_ORIGINS: 'http://127.0.0.1:60440',
  NETWORK_MAX_ROOMS: '1',
});
```

The real room returned201; validateIssuedIce succeeded with maxTtlMs7205000, actual remaining expiry7199902ms at probe. Issuer TTL7200s is preserved, not rewritten to120/600s. Probe room DELETE204, old lease ICE401, counts0/0 after release. Health/ready200, mode internet/relayReady:true, exact ACAO, OPTIONS204 and unauthenticated ICE401. Credentials, bearer, room and peer IDs were never written to readiness/fixture/log files. No public provider configuration, account, environment or DNS mutation was made; one existing-broker credential request was explicitly authorized.

## S04 use

Current S04 validateFixturePlan accepts these exact bytes. Keep the existing Vite define VITE_NETWORK_URL from the fixture; app default requireRelay stays enabled. No Net prototype/packet/source/clock patch. S04 must still receive root's fresh exact-SHA GPU grant before browser launch.

```text
S04_CAPTURE_FIXTURE_PLAN=/Volumes/ChillNightDev/tmp/s03-capture-baseline/fixture.json
S04_CAPTURE_FIXTURE_SHA256=08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555
```

rotationResume:null means ice.requested:false/not-run. No startCaptureCase adapter or automatic rotation assertion is supplied for this baseline. Capture may proceed independently under its owner gate. Root can stop the fixture after capture with `kill -TERM 73161`; launcher writes CLOSED.json after closing only its local listener/process. Do not start another copy while this instance is running.

For later restart after the old PID is stopped:

```sh
cd /Volumes/ChillNightDev/workspaces/chillnight-miquang-v2-20261109/s03-capture-fixture
S03_FIXTURE_OUT=/Volumes/ChillNightDev/tmp/s03-capture-baseline \
  node tools/s03-capture-service.mjs --run
```

Every startup runs one credential-bearing room probe and releases it; no retry/DIRECT fallback. Errors report phase/status/safe code and exit rather than advertise false readiness. Default/--prepare starts no listener/HTTP/browser. --rotation/--direct are refused in this broker baseline launcher.

## Difference from2be7e8a and cb28943

All five files in2be7e8a were absent from cb289439885da847bb4af64aa4d5908362536e0b: local DIRECT120s config helper, its three CPU tests and plan/proof logs. They were cherry-picked as3454c88 onto this isolated branch. They do not alter Net/Game/server runtime and are **not used as the selected capture transport**. Local DIRECT correctly has relayReady:false and cannot satisfy the current relay-ready S04 policy. The earlier DEV bridge proposal is withdrawn; none was implemented.

Current baseline adds only owned launcher/docs/proof on the cb source. Server/network-config/turn-provider/protocol hashes match cb28943; no Main/Net/Game/validator/S04 policy file changes. Fixture-source/hash is separate from the Game frozen source/grant. All work/start commands use SSD paths; migration compatibility aliases are not used.
