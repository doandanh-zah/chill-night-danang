# Committed web demo integration review

2026-11-09. Coordinator review of five owner-authorized feature PRs. No production branch merge or manual deployment.

| Stream | PR | Assembled head | Review boundary |
|---|---|---|---|
| S01 map | #23 | c55c8def3fa6a7b48e90560cc68c11090347f973 | Scoped code review; actual Unity source, 18 routes and 6,072 bridge samples independently pass |
| S02 gameplay | #26 | a3a0b6dc037ea9173eb993f591218a7f6da50e08 | Malformed-packet fix and rules/Game/main lifecycle pass; both-mode solo/two-context controller routes, targeted room lifecycle and final responsive HUD checks pass |
| S03 rooms/voice | #27 | 684e55140377bea5ba587a66c96d186fd6948967 | Scoped review; 11 server/voice tests independently pass; provider relay evidence reviewed, not independently rerun |
| S04 render | #24 | de05ca4658fbf9ddcfb9a926e65bc807a8b2b98f | Scoped review; bounds/budgets independently pass; added active seek benchmark reviewed |
| S05 Vietnam | #25 | dcbaf239793baaaf5b038dffdf2d353040de156f | Content/i18n/runtime/corridor independently pass; 120ms fresh-cue defect reproduced, returned, fixed and regression rechecked |

Only committed files are assembled. Other streams' uncommitted copied context and the original shared-checkout WIP are not release inputs. The integration branch includes a GitHub workflow for compilation and CPU-only gameplay/map/network/render/content tests; GitHub Actions push and PR runs at checkpoint e6a6de2 both passed, including a fresh npm ci; Vercel preview dpl_Cb6FoeLuZ6EiAawihfXv8pyvuok2 is READY. It is authentication-protected, not a verified public play link. The workflow makes no real-device, external TURN, audible-microphone or performance claim.

Coordinator independently ran the actual Game malformed-packet suite: 20 invalid/stale poses, 12 invalid requests, 20 continuing update frames, complete legacy/bike traffic and three idempotent teardown rounds. Four seeds in both modes passed quest progression; the separate active-AI fixture moved 9m and caught a target. Combined Vite build passed (118 modules, ~1,242 kB JS); bundle-size warning remains.

Normal replay already called character disposal in main; the earlier isolated Game.destroy leak suspicion was withdrawn after caller inspection. S02's new cleanup ownership is idempotence hardening, not proof of a previously observed normal-play leak.

## Remaining release gates

- Owner-reported large moving black occluder on deployed production remains unreproduced; static native tree darkness and a corrected shader border are distinct evidence.
- New admission/signaling needs a public single-instance Node host, HTTPS/WSS and exact frontend origin configuration. Existing Cloudflare TURN is available; eight-context forced relay and TLS443 evidence uses fake microphones on one machine.
- Eight physical devices on separate networks, actual two-way listening and permission/device/background behavior remain unverified. Phone frame time/thermals remain unverified.
- Feature and integration PRs target codex/unity-port at 3aa8be7 for isolated review. They do not target production main. Main differs substantially; preserve its existing api/ice.js, platform downloads and independent fixes when resolving the final migration. This review branch must not be promoted directly to production.

## Final browser QA and review fixes

At committed checkpoint `e6a6de2da2e3330bbcf92cd9a69346f36d7b30b4`, a clean detached worktree had zero source deltas across 166 tracked runtime/assets/entry files. Solo and two-context full controller routes passed in both modes, with moving AI, collision and accelerated simulated time; these are functional routes, not real-time difficulty/FPS evidence. Network fixtures explicitly use local signaling/no TURN/no mic. Numeric results are in [combined-evidence](combined-evidence/).

Additional actual Game/transport fixtures passed malformed packets without host corruption, Game-generated walking/bike packets, same-identity data recovery with forced quest repair, carrier departure/drop/recovery and host-loss cleanup. Quality-change feedback, endcard/cutscene resize, next-round settings and replay passed. Main Low/High camera sweeps retained 80 headings over five scenes; VIEW/hiding added 32 captures and full 360-degree rotations in both directions. Desktop/touch interaction checks passed. Test position/quest setups are explicitly labelled; they are not eight physical player routes.

QA found an expanded clock/inventory overlap. S02 fixed it in `a3a0b6d`; only runtime delta is CSS. The coordinator independently reran the actual browser HUD geometry suite on the assembled tree at eight desktop/touch dimensions and three long-text states (24 cases): zero overlaps, out-of-viewport text or page errors. Portrait retains the existing rotate guard; underlying HUD captures hide that guard only in the test fixture. Earlier route evidence remains valid for its unchanged gameplay code; the final CSS has its separate regression evidence.

Review findings returned and checked: malformed pose host crash (fixed), fresh zero-time audio dropped at 120ms network delay (fixed, 98 runtime checks), long clock/inventory overlap (fixed, independently rerun). Scoped COMMENT reviews are attached to all five PRs. Source/dependency limits and release gates above remain in force.

The owner has now selected a free-hosting preference. S03 is preparing a free Node/WSS test service while reuse of existing Cloudflare TURN remains the plan. Render reports two workspaces and no selection; the coordinator has asked the owner to choose before any scoped resource read/create. No workspace or paid plan was inferred.
