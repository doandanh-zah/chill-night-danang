# Short automatic rotation: local managed fixture for S04/S02

CPU preparation only. No GPU/browser/Game/public TURN/provider/deploy operation was run. Wait for root's GPU grant before a single actual Game attempt. Root has separately integrated the directed-start fix3aacaee and fixes the updated Main Function sandbox imports; this adapter does not edit the repro or Main.

## Small adapter, existing real fixture

The real server's readConfig rejects TURN_TTL_SECONDS90; its minimum is**120 seconds**. NETWORK_LEASE_MS90,000 is a different member/session lease maintained by heartbeats; shortening that does not create the intended ICE rotation. Keep it unchanged.

`tools/s03-local-rotation-fixture.mjs` exports `localRotationConfig(readConfig, origin)` and metadata LOCAL_ROTATION_PLAN. It starts nothing. Use readConfig/createNetworkService from the **same frozen source** as the Game, exactly where S02's tools/s02-coop-v2/run.mjs already creates its local registry:

```js
// Existing frozen-source imports, not a replacement Net or signaling server.
const {createNetworkService} = await import(frozenServerModuleUrl);
const {readConfig} = await import(frozenConfigModuleUrl);
const network = createNetworkService(localRotationConfig(readConfig, origin));
await new Promise(resolve => network.server.listen(0, '127.0.0.1', resolve));
```

The equivalent minimal change in the owner runner is:

```js
createNetworkService({
  ...readConfig({NETWORK_ALLOW_DIRECT:'true', TURN_TTL_SECONDS:'120'}),
  origins: [origin],
});
```

The existing runner calls readConfig with an explicit object, so setting a shell TURN_TTL_SECONDS alone will not reach it unless the runner forwards that option. S03 does not edit the S02-owned runner. The adapter rejects public/non-HTTP/noncanonical origins and any production/TURN/provider configuration; it does not read process.env or secrets. Its origins list belongs only to a newly isolated local server, never the public Render service.

Reuse the existing S02 bootstrap adapter that sets the actual Net's serviceUrl to this loopback registry and requireRelay=false. Do not replace Net, override connectHost/recoverHost, call a manual refresh/reconnect, alter incoming frames or change Game clocks/AI/lives/poses. Record the frozen Game SHA and exact adapter/harness hash separately if the test adapter is an explicit overlay.

## Timing and acceptance

Actual issued ICE expires about120s after HTTP room admission. NetworkSession checks refresh during its ordinary heartbeat (15s for the normal90s member lease), with a60s refresh lead. Expect the first natural refresh around**60–75s after issuance**, with up to1s quantization and real scheduling delays; record actual timings, not a guaranteed fixed delay. No gameplay time acceleration or Date mock in the live fixture. No TURN allocation is configured; ordinary STUN/direct candidate behavior remains the existing local fixture behavior.

Budget at most180s wall; stop scenario by160s to reserve cleanup. Stop once a valid natural resume and post-resume observation have been captured. No reload/retry/new round if the scene ends or fails; report the boundary. If a normal round reaches terminal before rotation, keep the original instance/round and distinguish terminal-state network recovery from active-game continuation.

Observe, without changing implementation:

1. Before refresh: preserve both Game object references and round/seed identities in memory. Export only equality booleans/counters, never raw room/member IDs or ICE credentials.
2. Native session expiry advances; actual Net host and guest traces include data-admitted/resumed:true. The test never asks Net to reconnect manually. Member registration/identity remain the same; no fresh join POST.
3. Subscribe to the actual guest Net message event and record only type, header-match booleans and reason. Host→guest directed start must be accepted with network/gameplay/map headers and same-round identity; the actual Main handler returns ready and does not reinitialize Game.
4. Both original Game objects survive, round/seed match, both stay in the expected play/terminal UI with no misleading started title. Data continues after resume. No semantic reject/version-mismatch, hostlost or guest `_bye` before cleanup. Closing the old replaced channel during make-before-break is expected and is not itself failure.
5. Capture bounded timestamped/redacted console, pageerror and transport events before leaveAll can discard Game/Net. A stopped controller's cached time is not fresh canonical Game evidence.
6. Invoke owner cleanup: controllers stop, own UI leave, browser/contexts close, local room/session revoked and Node/Vite stopped. Verify all closed and release GPU on either outcome. Keep pre-cleanup events separate from cleanup401/bye.

This verifies local managed automatic expiry/resume only, not public Render cold start, TURN credential expiry, WiFi/human mic, eight peers or complete gameplay. Capture visuals/audio have their own S04/S05 acceptance. The previous recorded guest packet remains unavailable; a successful new run would validate the corrected path, not reconstruct the old missing frame.

## CPU evidence

Three adapter tests cover actual90s rejection/120s acceptance, fail-closed origin/provider configuration and real createNetworkService HTTP issuance/revocation (relayReady:false, no TURN URLs). The standalone [config proof](S03-evidence/local-rotation-config-proof.json) records real local issued expiry and cleanup. These are not a live natural rotation or Game result. No new framework/server implementation or provider change is introduced.
