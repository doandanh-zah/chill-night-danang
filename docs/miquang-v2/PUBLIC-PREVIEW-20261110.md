# Public preview — 10 November 2026

Preview: https://chillnight-miquang-preview-20261110.onrender.com

This is an isolated playtest deployment. The canonical production URL and GitHub main have not been promoted.

## Frozen source and hosting

- Source: `8dfeb0476515f70495fa73d6bd892683ee763293`; remote branch `codex/miquang-preview-20261110`.
- Render static site `srv-dbp1b97f3r2c73ctrbd0`; live deploy `dep-dbp1b9ff3r2c73ctrc30`. Auto deploy disabled. Build refuses a different `RENDER_GIT_COMMIT`; output `dist`.
- Public build variables: Node 22.23.4, managed network mode, network URL `https://chillnight-network-test-20261109.onrender.com`. No credentials embedded by this deployment change.
- Existing free backend `srv-dbopuu1srm7s73cogkn0`; adding this exact preview origin triggered live deploy `dep-dbp1bkutlv9c73f67vm0` at `f85110d5a264b733cfaf096968d58c1fb995c7a5`. This is a documentation-only child of the previous deployed source; `server`, `package.json` and `package-lock.json` have no diff.
- Only `NETWORK_ORIGINS` was updated, preserving the existing four origins. No wildcard, credentials, ICE broker, paid plan, spending limit or domain changes.

## Verified by coordinator

- CI at the frozen source passed: https://github.com/doandanh-zah/chill-night-danang/actions/runs/42676789245 . The previous zero-job failure annotation reported a GitHub internal server error; see `CI-STARTUP-20261110.md`.
- Public HTML and entry JavaScript return successfully. Entry `index-DyTnO2Ko.js` contains the intended managed backend URL.
- Published approved vendor audio `vendor-maenavarro-new-10s-xueyeQ9T.mp3` is 80,950 bytes, SHA256 `dd911fd3131451cd732f272de9529322a131d13850898e12b60ad657ed36ac5c`, matching the tested selected source.
- All five allowed origins returned OPTIONS 204 and their exact `Access-Control-Allow-Origin`. Backend `/healthz` reported `relayReady:true`.
- Coordinator inspected actual Game before/after images at original heading, +45, +90 and 180 degrees from S01 source-pinned capture. The see-through ground facade is closed. The identified overhead canopy remains. This does not certify every intermediate rotation frame or device; see `S01-FACADE-ACTUAL-CAPTURE.md`.

## Pending acceptance

S03's first public attempt confirmed lobby admission and synthetic voice but aborted on its recorder deadline. After the bounded asynchronous recorder correction, one separately authorized attempt on the same deployed source passed: two real UI-created Game scenes, both clocks00:00→00:05, advancing frame callbacks/data and bidirectional synthetic microphone RTP over relay/relay UDP. It used21.172s,726,396 sampled candidate-pair bytes and52,926,901 HTTP bytes. No page/console errors appeared before cleanup; the two standard HTTP401 messages were timestamped in cleanup. Owned room, tracks, PCs, contexts and browser were closed. Coordinator reviewed exact JSON; see `S03-PRODUCTION-PREVIEW-SECOND-REPORT.md`. This is a short two-Game smoke, not human microphones, physical cross-WiFi, eight Game clients or a completed round.

S02's8df attempt stopped at202.55s after three navigator failures with two shared lives remaining. Canonical trace confirms a water resale and transfer despite a missed harness milestone. Controller endpoint/sale-detection corrections pass14CPU cases, and empty-water dialog feedback passes25gameplay cases plus three DOM viewports. Coordinator independently passes the39CPU cases and production build. The subsequent normal-clock attempt on committed candidate `2fb660908656b07246a8d1008ce54080c6fa91ce` confirmed stove, pot, fuel and ignition. Host continued to672.86s but guest left at541.26s; no complete meal/altar/bun/win. The final guest title reports started, with null transport retention. S03 reproduced the corresponding directed-start header defect through real Net/Main callbacks and fixed canonical sender headers in3aacaee (three coordinator CPU regressions pass); the original initiating rotation is not recorded, and live resume/full-round confirmation remains open.

S01's separate public Solo attempt reached the rendered scene on Metal but did not establish pointer lock or the requested continuous camera sequence. Browser/context were closed; UI quit remains unconfirmed; no video survived the original recorder error. PR50 fixes remote video saving and adds passive pointer diagnostics with7passing coordinator CPU checks, but has not repeated the live attempt. Existing actual-Game keyframe capture remains the targeted facade evidence; do not claim the broad camera artifact resolved.

S04's 12 actual Game render cases at `80c20f9` passed instrumentation/error guards on Apple M2/Metal. High quality with eight torch/actor fixtures has p95 frame time 17.8–18.6ms; this is not a 60 fps or eight-network-player guarantee. The later facade correction preserves geometry counts but has not received a repeated performance matrix.

Candidate2fb6609 (hosted CI passed) includes the empty-water UI feedback and PR49's conservative Low default for new profiles, retaining desktop60FPS and saved settings; these are not deployed to the frozen preview. Coordinator production build passed.

After the user's public playtest reported stiff ghost motion, missing horror music and no capture jumpscare, integration added contract revision2 and separate CPU-ready motion (PR51/b71b553), selected-ghost closeup (PR52/771f908), horror bed/sting (PR53/038bd35) and reconnect transport correction (PR54/3aacaee). Coordinator passes3motion,15capture/render and3resume regressions, actual OfflineAudio horror checks and shipped source hashes. These counts do not establish the new behaviors in Game: lifeEvents schema/persistence and Game/main lifecycle binding are still being assembled. No new revision2 deploy or native Game capture is claimed. See `CAPTURE-PRESENTATION-CONTRACT.md`.

Human review of the complete game mix, real cross-WiFi devices, human microphones and representative phones remain open. The replacement human model is still unselected. No full-game completion or production-readiness claim is made.

## Free-tier boundary

Render static-site compute is free. Current public Hobby pricing states 5 GB/month outbound bandwidth and 500 standard build minutes/month, with potential overage charges after those limits. Remaining workspace usage and payment-method state were not inspected. Existing free backend can sleep after inactivity and cold-start. No paid resource was selected; this is not a claim of unlimited free usage.

Sources: https://render.com/pricing and https://render.com/docs/free .
