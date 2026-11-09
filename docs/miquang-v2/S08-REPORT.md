# S08 delivery report — 2026-11-09

Implementation commit: `a3e9cadd149353876deb2c17d1ee85f5e859a871`.
Branch: `codex/miquang-v2-s08`, based on shared checkpoint `e153ad058f0a7024e8dfb075e19fff33a0e41e71`.
Draft PR, base main: https://github.com/doandanh-zah/chill-night-danang/pull/34 . No merge or production deployment.
Worktree: `/private/tmp/chillnight-miquang-v2-20261109/s08`. Original repository WIP is untouched. Only S08-owned source/tools and S08 integration/report documents are committed. Local node_modules symlink reuses installed dependencies and is ignored by git.

## Delivered

- Pure immutable recipe/kitchen and parallel altar reducer; no dependency on game/main, player life counters, wallets or inventory internals. Exact consume/grant plans for S07 atomic transaction, placed state persists, one cooked meal token, host-authoritative round/time/proximity/health and per-actor action receipts. Wood OR charcoal; reusable lighter; stock/proteins → noodles/garnishes → serve.
- Altar table/incense/candles/flowers/plate independent of cooking; purchased bánh bao and cooked meal offerings; six-second continuous host-observed final interaction, cancelled on missing/released input, disconnect/incapacitation, distance, abort or tick stall. One `won_requested` event only. S02 remains the only shared THREE-life and end-state authority; no special Cô Ba/Night1 identity or story.
- Independent actionable objective branches and isolated JSON snapshots. Host receipt cache/seed are not transmitted.
- C2 factory injection with explicit per-item art-gap reporting; original interim procedural brazier, handled pot, fuel, turned-leg altar, incense, candles, vase flowers, plate, pleated buns and shallow-broth pork/shrimp noodle bowl. Static detail batched by material; no box proxies. Optional borrowed censer model from the existing CC0 Poly Haven brass-pot asset, caller-owned. No hard import of missing Claude files.
- Exact S02 action/context/tick/event/render/disposal/recovery hooks and unit conversion boundaries in S08-INTEGRATION.md. Those hooks are required, not already integrated into active gameplay.

Recipe ingredient categories follow the authoritative BRIEF's already checked MICHELIN baseline. No additional factual recipe claim was researched here. Fixed quantities/timers, and the altar plus offerings arrangement, are fictional gameplay choices rather than claims about authentic ritual or cooking safety.

## Actual verification

`node --test tools/miquang-ritual-*.test.mjs`: 14 passed, 0 failed. These are data/CPU scene-graph tests, not a browser playtest. Includes complete solo loop; eight serialized contributor actions; independent altar while cooking; both fuel options; replay/round/pose/time/phase/alive checks; no held-time shortcut; input/capture/disconnect/abort interruption; six-slot serving failure atomicity/retry; carrier recovery fixture; reset; isolated snapshots; bounded 256 receipts; 3,000 host ticks (roughly 0.15–0.19s in this run); finite non-box geometry, <=12 material draws per fallback item, <20k triangles per item; injected factory precedence, asset failure reporting, snapshot updates and teardown/reset disposal.

Actual S07 transaction run:

```
S08_ECONOMY_MODULE=/private/tmp/chillnight-miquang-v2-20261109/s07/src/miquang/economy/inventory.js node --test tools/miquang-ritual-*.test.mjs
```

14 passed against the other stream's actual `applyInventoryTransaction`, including six-slot full serving rejection without ritual/inventory changes. S07 inventory git blob at evidence capture: `68d5ffccf6132713ec0a286cd30f27da3f4c8e78` (parallel worktree source, not a claimed S07 final commit).

Actual cross-module lifecycle and purchases:

```
node tools/miquang-ritual-s07-smoke.mjs /private/tmp/chillnight-miquang-v2-20261109/s07/src/miquang/economy/index.js
```

Solo: 110 accepted actions, one victory request. Eight players: 112 accepted actions, one victory request, actual `recoverPlayerEconomy(...,{disconnect:true})` creates a meal drop and actual `take_item` recovers it to a teammate. Both scenarios use actual cash pickups, bought water, stable counteroffer + accepted sale, actual paid ingredient/prop purchases, S07 transaction commits, cooking/altar and final hold. S07 index git blob at evidence capture: `6880adc7782ee1232e0ca4b7abe032533a0a1837`. This source was under active parallel development. The script is an optional cross-worktree test; no copied economy implementation or runtime dependency was added.

This smoke uses labelled fixture anchors/proximity and jumps host time for cash replenishment (roughly 30–31 simulated minutes). No ghost simulation, travel, motorbike interception, real network or balance claim is made from it.

Repository `npm run build`: passed, existing >1200kB chunk warning. The legacy main does not yet import S08, so additionally built the S08 ESM entrypoint with Vite lib mode and Three externals: passed, 6 modules, about 18.96kB / 6.54kB gzip. No GPU or browser used, respecting S01/S04 benchmark queue. `git diff --check`: passed.

## Remaining integration and art gaps

S02 must preserve actionId/roundId into reducer, supply phase and inventory observations, use milliseconds at S07/S08 module boundary, dispatch host ritual ticks and genuine held-input observations, commit both states atomically, route won_requested to centralized finish, keep pursuit active, clear remote held state on heartbeat expiry, attach/update/dispose view, and use S07's actual lifecycle export. Source-level hooks are spelled out in S08-INTEGRATION.md. Host migration from render-only snapshots needs root/S03 strategy.

S01 real anchor reachability/clearance is not established by CPU fixture tests. No real end-to-end active-ghost solo/co-op run, eight-device/Wi-Fi/mic test, physical phone/FPS or integrated GPU visual review was performed. No production site was changed.

C2 final art is unavailable. All interim fallback items remain asset gaps even though geometry and lifecycle tests pass; no final screenshot/contact-sheet/material approval is claimed. Lighting recognition, real-world scale and collisions must be checked after S02/S01 integration and C2 delivery. Root owns release review.

The report-only delivery commit follows the implementation SHA above; obtain current exact delivery head from the PR headRefOid. This avoids self-referencing a commit hash inside its own contents.
