# S03 V2 live relay regression and backlog fix

**Completed; browser and Vite closed.** [Release marker](S03-LIVE-DONE.json). Root/S02/S06/C2 may resume their capture window. No running test room, browser or local server is retained.

Runtime fix **1a984be530be99ee9c6304c079a36246205668fb**, trace foundation **36ca0680e76058acaca431b8f84e1695a8e1d9b6**,47/47 CPU tests pass. These commits change the real owned `src/net.js` / `server/s03-trace.test.mjs`; they are not only a test overlay. Root may take those two paths at1a984be for runtime-only assembly. Test tools/proofs are separate owned paths. No S02/voice/provider/env/DNS/production edit or purchase.

## Exact source and boundary

All public runs freeze committed root **9bae3d8f677c769cbb21c8ee8a30b77d79883510**, with a declared Net-only overlay. Before:36ca068. After:1a984be. [Full fixed proof](S03-evidence/v2-live-fixed-pass.json) used harness1a984be; [RTP-after-retry extra run](S03-evidence/v2-media-retry-pass.json) used739e447. Source files/overlays/lock hashes are recorded in each JSON and the [manifest](S03-evidence/live-source-manifest.json). Mutable root worktree files are never served: only src/package/data assets from the selected Git archive; no selected GLB or game scene is loaded.

Actual module assertions: **GAMEPLAY_VERSION=cnd-mi-quang-1**, **MAP_VERSION=danang-6-miquang-city-3362b5ec7800-f6ad839a3605**. Net admission/hello use those values, not legacy defaults. Real S02 GameAuthority/S07/S08/S05/S01 exports create the semantic projection. Actor poses, travel and clock are explicit host fixtures; Game class/rendering/controller/chase/full cooking loop are not invoked. The first kitchen/altar are setup-state projections, not a claim of completed ritual gameplay.

Chromium is headless with GPU/WebGL/software rasterizer disabled and fake mic/permission/autoplay flags. Eight peers are eight contexts on one machine. Media is only **two peers/one voice pair**, never eight physical devices or28 new voice pairs. No listening, physical permission/device test, phone FPS, TLS-only V2 or full credential-expiry acceptance.

## Public acceptance

| Check | Actual result |
|---|---|
| Effective service | Existing zah `srv-dbopuu1srm7s73cogkn0`, HTTPS/WSS at chillnight-network-test-20261109.onrender.com; plan Free /1 instance /auto deploy off read back. Backend stays03e3340. Fresh readiness200 /relayReady/internet, exact local5193 CORS, unauthenticated ICE401. Connector has **no env-read operation**, so private env flags were not retrieved/claimed verified. Actual leased ICE is expiring Cloudflare credentials, policy relay. [Preflight](S03-evidence/v2-service-preflight.json). |
| Eight-peer admission | Eight real public leased peers and seven host data paths; ninth409. Old gameplay and incompatible map are409. No public PeerJS/local-server fallback. |
| New action/projection | Eight simultaneous same-pile cash intents yield one5000 credit; replay cannot mint more. One real water purchase yields one inventory item and all seven guests receive it. Forged actor/old round/fractional price have no effects. All eight share three lives. |
| Recovery/authority | An intentionally closed data channel resumes same identity, with complete inventory/kitchen/altar/vendor/lives projection. Duplicate/other-round/old-version snapshots are rejected. All seven selected data paths assert relay/relay. |
| Two fake mics | Both directions have positive RTP deltas and relay/relay UDP paths; mute preference survives foreground roundtrip, background disables capture, deafen toggles incoming elements, replacing input stops old tracks, media retry reconnects. Extra two-peer run confirms positive sent/received RTP **after** retry on relay paths. Voice code/DSP is unchanged. |
| Final limits/bytes | Full fixed run:16:45:50–16:46:44 UTC, **3,999,548 sampled aggregate candidate-pair bytes**. Extra post-retry media: **144,806**. Each run bound210s/24MiB, neither limit reached. Counters include sent+received on both endpoints and retained closed pairs; they are not JSON serialization, unique provider egress or TURN invoice totals. No bandwidth-improvement claim is inferred from differences between runs. |
| Cleanup |12 pages/three own host leases in full fixed run, then two pages/one lease in extra run. Voice tracks ended, peer destroyed, AudioContext closed, host deletion204, old lease ICE401. No other player's room was closed. |

All attempts, including fixture preparation failures and the initial old-policy run, are in [attempt ledger](S03-evidence/v2-attempts.json): **15,258,796 aggregate sampled bytes across all attempts**. One initial virtual-HTML entry failed before room creation; two initial bad-packet fixture attempts omitted the action envelope and were rejected client-side. These harness defects are not called network/provider failures. Each created fixture lease was revoked. The final corrected runs pass; earlier8-voice/Night1 results are not republished as V2 acceptance.

## Reproduced transport bug and correction

S02's historical incident was a **local managed** two-context Game run, not public TURN. It retained host counters but no guest trace; the empty title separately came from the missing hostLost copy key. That historical trace cannot prove server, ICE, timeout or packet-budget causality. A renderer lifecycle freeze did not reproduce rejection and is recorded as such, not proof of a stall.

A targeted owned-fixture test then held application delivery9s while actual relayed15Hz snapshots +15Hz motion arrived, and replayed the real received messages. [Before fix](S03-evidence/v2-queued-delivery-before.json): **274 queued /246 dispatched**, guest records **packet-rate-limit while connection=connected and ICE=connected**, then data close/recovery/resume. Thus the limiter itself can drop a healthy admitted guest on reliable catch-up bursts. This is a demonstrated susceptibility; it is **not** retroactive proof that it caused the earlier Game incident.

After fix: **274/274 dispatched**,28 excess replaceable host state frames throttled,0 rejected, no data close, guest remains joined, final lost/zero-life projection delivered. Only admitted-host mq_motion/nonterminal mq_snapshot use the separate bounded state budget. ACK/control/terminal snapshots retain independent priority capacity. Guest→host/unadmitted traffic still closes on rate excess; all malformed packets still close. No increase in send frequency or priority trust for guests. This fixes false disconnects, not the15Hz full-catalog bandwidth issue assigned to S02.

[47 tests](S03-evidence/backlog-tests.txt) cover privacy of traces, bounded rings/maps, distinct failure causes, strict guest ingress, burst skipping, terminal/control priority and all prior room/semantic/voice tests. `transport` events /diagnostics traces are local-only, bounded64 records, no SDP/candidate addresses/credentials/room codes/peer IDs/raw error strings. `hostlost` now provides a sanitized summary before close. S02 should retain that summary before leaveAll destroys its Net reference, so a future real Game drop can be classified rather than guessed.
