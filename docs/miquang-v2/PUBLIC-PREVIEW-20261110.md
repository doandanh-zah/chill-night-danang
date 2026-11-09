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

S03's single public browser attempt confirmed UI host/join, both two-player lobby rosters, relay/relay data channels and positive synthetic-microphone RTP in both directions. At Start, its metrics probe exceeded the 1.8s recorder deadline; the harness aborted before confirming two active Game HUDs. This establishes the lobby path, not the two-Game flow. No page errors were captured. Two console fingerprints exactly match the standard resource HTTP401 message, but missing per-event timestamps prevent attributing them to startup versus cleanup. See `S03-PRODUCTION-PREVIEW-REPORT.md`. Full cooking/bun/altar co-op completion remains unverified. S02's one bounded normal-clock attempt on this source stopped at approximately202.55s after three navigator failures, with two shared lives remaining. A water resale and transfer were later confirmed from canonical trace despite a missed harness milestone. Full-round victory remains unverified. S03 has closed its tracks, PCs, contexts, browser and owned room and is correcting the recorder with CPU regressions before any new attempt. S01 owns the next bounded public Solo/camera-video slot.

S04's 12 actual Game render cases at `80c20f9` passed instrumentation/error guards on Apple M2/Metal. High quality with eight torch/actor fixtures has p95 frame time 17.8–18.6ms; this is not a 60 fps or eight-network-player guarantee. The later facade correction preserves geometry counts but has not received a repeated performance matrix.

Integration also includes PR49's conservative Low default for new profiles, retaining desktop 60 FPS and saved settings; this one-line change is not yet deployed to the frozen preview. Coordinator production build passed.

Human review of the complete game mix, real cross-WiFi devices, human microphones and representative phones remain open. The replacement human model is still unselected. No full-game completion or production-readiness claim is made.

## Free-tier boundary

Render static-site compute is free. Current public Hobby pricing states 5 GB/month outbound bandwidth and 500 standard build minutes/month, with potential overage charges after those limits. Remaining workspace usage and payment-method state were not inspected. Existing free backend can sleep after inactivity and cold-start. No paid resource was selected; this is not a claim of unlimited free usage.

Sources: https://render.com/pricing and https://render.com/docs/free .
