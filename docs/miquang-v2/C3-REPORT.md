# C3 report — independent QA (Phase 1)

Not a statement that the game works. Phase 1 is CPU-only evidence. No browser, GPU, network, microphone or physical-device test was run, and the whole-game loop has not been played.

Harness commit: `5fc4cecb489e5c2070dc8d8f404eaffb09ce5167`, branch `codex/miquang-v2-claude-c3`, base checkpoint `a1a45c2bd471c2d0f8e0efa67c32e5afdfcd73f1`. PR: https://github.com/doandanh-zah/chill-night-danang/pull/39

## Done

- Plan mapping every BRIEF/CONTRACT scenario to cases and an evidence level: `docs/miquang-v2/claude-qa/QA-PLAN.md`.
- Behavioural harness, plain node: `tools/miquang-claude-qa-{lib,economy,ritual,street,authority,network,world,run}.mjs`.
- Findings: `docs/miquang-v2/claude-qa/FINDINGS.md`. Raw results and provenance: `docs/miquang-v2/claude-qa/results/phase1.json`.

## How to run

```bash
node tools/miquang-claude-qa-run.mjs --out docs/miquang-v2/claude-qa/results/phase1.json
```

```bash
QA_ROOT=/path/to/integrated/checkout node tools/miquang-claude-qa-run.mjs
```

## Actual result (2026-11-09 22:16 ICT)

PASS 72, FAIL 4, NOTE 4, BLOCKED 11, across 91 cases.

| Tested stream | Head | Uncommitted tested files |
|---|---|---|
| S01 city | e153ad0 | 2 (moving WIP) |
| S02 game | e153ad0 | 4 (moving WIP) |
| S03 network | a41bda7 | 0 |
| S05 street | e153ad0 | 4 (moving WIP) |
| S07 economy | 16f6895 | 0 |
| S08 ritual | 65eb43b | 0 |

File hashes are in the results JSON. S06 actors and S04 render were not exercised.

Failures, details in FINDINGS: convoy never fires on the real map through S02's `escapeFor` (critical); rider caps at 3.2 m/s on the generated route (high); concurrent purchases refuse each other through one economy revision (high); no gatherable fuel (medium).

Covered and passing at CPU level, on the stated fixtures: shared 3 lives and penalty dedupe, replay and double-spend, cash and goods conservation under fuzz, carrier loss including the cooked meal, firewood-or-charcoal, final-hold integrity, single win latch, street determinism, anchor reachability on S01's map, and a teleporting-bot solo round reaching `won`. That bot has no ghost and no travel, so it proves logic reachability, not balance.

## Blocked or missing

Blocked until an integrated build exists: closed walls, flashlight readability, whole-round browser play, two- and eight-context co-op, fake-microphone voice, ghost AI capture path. Physical phones, eight devices on real networks and listening tests need the owner's hardware. C1 and C2 review is Phase 2 and has not started.

## Fixtures to keep in mind

`A10`, `A11`, `A17`, `A19`, `A20` use permissive world callbacks (no collision). `S06`–`S09` use a QA `escapeFor` over S01's real collision, which is why `A18` exists as the check against S02's real adapter. Latency in `A20` is simulated, not measured on a network.
