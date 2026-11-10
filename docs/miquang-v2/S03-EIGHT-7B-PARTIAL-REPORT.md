# Eight-Game attempt1: HTTP early-stop, not eight-Game acceptance

One root-granted native attempt on pristine source
`7b1623eaea2c6b7f533e84e6a31c49e8b372b982`, including the authored-glide candidate.
Runner/policy/observer/induced bytes match reviewed `d7cdf5f`. Scope `resume`, ICE
`observe`, planned8 actual Games/8 fake mics/Low480x300/30fps. No automatic retry,
mode fallback, budget increase, provider change or second native run occurred.

The run stopped at `title-5` on the **HTTP early threshold**, before Start/mic or
resume stages. **Six contexts created, zero Games started, zero mic enables,
zero guest-close faults**. `eightActualGames=false`, `passed=false`. There is no
eight-person, full56-endpoint voice mesh, Game clock/frame, native resume, capture
history, TURN/WAN or human-audio acceptance. No stills/videos were produced. The
Metal renderer-observation stage was not reached.

| Observation | Actual | Granted bound |
|---|---:|---:|
| Scenario |12.309s|240s|
| Cleanup |4.957s|30s|
| Total |17.266s|270s|
| HTTP CDP encoded bytes |235,831,773 (224.91MiB)|early224 / cap256MiB|
| RTC sampled candidate-pair bytes |140,748 (0.134MiB)|early48 / cap64MiB|
| Max browser+runner RSS |2,922,102,784 (2.72GiB)|early5.5 / cap6GiB|
| Minimum memory-free |41%|floor20%|

HTTP counts include loopback Vite assets and all browser HTTP responses; no
per-origin/asset byte breakdown was persisted. Do not attribute the stop to a
specific file or infer provider billed egress. In-flight bytes crossed the early
threshold by about0.91MiB while remaining below the hard cap. No RAM, RTC or time
guard was hit. Page errors0 and failed-request issues0 were recorded. Only RTC
cumulative bytes were preserved before this early abort; no per-path Game/mesh
snapshot was reached, so no selected-route acceptance is inferred.

The resource guard terminated the owned browser. All six contexts closed; Vite
closed; own host-lease revocation confirmed. Native media/track/PC probes and UI
quit observations were unavailable after the guard, so they are **not** recorded
as individually verified successes. The existing revocation boolean accepts
DELETE204 or already-revoked401; exact DELETE status was not persisted by this
runner. No post-run administrative room/member count query was available.

Ownership history recorded11 processes. Cleanup snapshots and an independent
post-run PID-start-time/namespace comparison both report **zero owned survivors**,
no ownership error. `GPU-DONE.json` says `released`. This process-level teardown
evidence is separate from the unavailable in-page media observations. Shared
broker PID39573 remains running for S04; runner did not stop/reconfigure it.

Independent post-cleanup SHA256 recomputation matched all **309 source/asset
files plus6 harness/helper files**, no mismatches. Source freeze stayed clean.
The fixture hash stayed
`08487b54c21acf735aba752a452ab361b6b9d41bebd9b494c7576625cbae5555`.

Compact metrics/proof links: `S03-evidence/eight-7b1623e-attempt1/summary.json`.
Raw report, complete ownership metadata, GPU marker and independent verification
remain on SSD at `/Volumes/ChillNightDev/artifacts/s03-eight-7b1623e-attempt1/`.
Exact raw file paths and SHA256 are in the compact summary. Log:
`/Volumes/ChillNightDev/tmp/s03-eight-7b1623e-attempt1.log`.

This is a bounded resource-stop result. A different loading/cache strategy or a
revised budget would require separate review and a fresh native grant. No such
change or follow-up run is included in this evidence-only PR.
