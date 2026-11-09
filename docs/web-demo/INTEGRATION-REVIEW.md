# Committed web demo integration review

2026-11-09. Coordinator review of five owner-authorized feature PRs. No production branch merge or manual deployment.

| Stream | PR | Assembled head | Review boundary |
|---|---|---|---|
| S01 map | #23 | c55c8def3fa6a7b48e90560cc68c11090347f973 | Scoped code review; actual Unity source, 18 routes and 6,072 bridge samples independently pass |
| S02 gameplay | #26 | fe00eb460d5811786405b83f5b5d7f84b88a111e | Malformed-packet fix and rules/Game/main lifecycle pass; current combined browser E2E pending |
| S03 rooms/voice | #27 | 684e55140377bea5ba587a66c96d186fd6948967 | Scoped review; 11 server/voice tests independently pass; provider relay evidence reviewed, not independently rerun |
| S04 render | #24 | de05ca4658fbf9ddcfb9a926e65bc807a8b2b98f | Scoped review; bounds/budgets independently pass; added active seek benchmark reviewed |
| S05 Vietnam | #25 | dcbaf239793baaaf5b038dffdf2d353040de156f | Content/i18n/runtime/corridor independently pass; 120ms fresh-cue defect reproduced, returned, fixed and regression rechecked |

Only committed files are assembled. Other streams' uncommitted copied context and the original shared-checkout WIP are not release inputs. The integration branch includes a GitHub workflow for compilation and CPU-only gameplay/map/network/render/content tests; CI and browser results will be recorded after readback. The workflow makes no real-device, external TURN, audible-microphone or performance claim.

Coordinator independently ran the actual Game malformed-packet suite: 20 invalid/stale poses, 12 invalid requests, 20 continuing update frames, complete legacy/bike traffic and three idempotent teardown rounds. Four seeds in both modes passed quest progression; the separate active-AI fixture moved 9m and caught a target. Combined Vite build passed (118 modules, ~1,242 kB JS); bundle-size warning remains.

Normal replay already called character disposal in main; the earlier isolated Game.destroy leak suspicion was withdrawn after caller inspection. S02's new cleanup ownership is idempotence hardening, not proof of a previously observed normal-play leak.

## Remaining release gates

- Owner-reported large moving black occluder on deployed production remains unreproduced; static native tree darkness and a corrected shader border are distinct evidence.
- New admission/signaling needs a public single-instance Node host, HTTPS/WSS and exact frontend origin configuration. Existing Cloudflare TURN is available; eight-context forced relay and TLS443 evidence uses fake microphones on one machine.
- Eight physical devices on separate networks, actual two-way listening and permission/device/background behavior remain unverified. Phone frame time/thermals remain unverified.
- Feature and integration PRs target codex/unity-port at 3aa8be7 for isolated review. They do not target production main. Main differs substantially; preserve its existing api/ice.js, platform downloads and independent fixes when resolving the final migration. This review branch must not be promoted directly to production.
