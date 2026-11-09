# C3 independent QA plan — Mì Quảng V2

Scope: independent verification against `BRIEF.md`/`CONTRACT.md` at coordination checkpoint `a1a45c2bd471c2d0f8e0efa67c32e5afdfcd73f1`. C3 only writes `tools/miquang-claude-qa-*` and this folder. It reports defects, it does not patch Codex-owned code.

Harnesses call the public module APIs named in the contract and assert observable results. They do not read source text to mirror an implementation.

## Evidence levels

These are different kinds of proof and are never merged.

| Level | Means | Does not prove |
|---|---|---|
| `cpu-fixture` | Node, real module code, invented QA anchors or world callbacks | Anything about the real map, rendering or the network |
| `cpu-real-map-data` | Node, real module code on S01's generated level and anchors | Rendering, frame rate, what the player sees |
| `scripted-browser` | Playwright on an integrated local build, including multi-context | Different devices, real NAT, thermals |
| `scripted-fake-microphones` | Chromium fake audio devices | Voice quality or real microphones; only signalling and track flow |
| `physical-device` | Real phones and networks, heard and held by a person | Nothing needed beyond this; only the owner can run it |

Phase 1 stops at the two CPU levels. Nothing here is a claim that the game runs.

## Scenario map

| Requirement | Cases | Highest level reachable now | Still needed |
|---|---|---|---|
| Exactly 3 lives shared by the team, no per-player or tourist pool | A01, A02, N04 | cpu-fixture | scripted-browser HUD for all clients |
| One contact costs one life across retransmits and snapshots | A03, A05, E12, S07 | cpu-fixture | G01 once ghost AI is integrated |
| Anti-chain grace after a nonfinal loss | A04 | cpu-fixture | scripted-browser |
| Replay and double-spend refused | E01, E02, R04, N01, A05 | cpu-fixture | V06 |
| Malformed, negative, fractional and huge prices | E03, A06, N02 | cpu-fixture | — |
| No money lost or created without cause | E05, E07, E13 | cpu-fixture (fuzz) | V06 |
| Atomic buy and sale; two buyers for the last unit | E05, E06 | cpu-fixture | — |
| Solo has no softlock, including after losses | E16, A17, R01, R02 | cpu-fixture, teleporting bot, no ghost | V04 |
| Simultaneous shops, cooking and shrine | R06, R07, A12, A20 | cpu-fixture with simulated latency | V05, V06 |
| Item carrier disconnects, including the cooked meal | E08, E09, R15, A13, A14, R09 | cpu-fixture | V05 |
| Bánh bao rider is fast and interceptable | S02, S03, S04, S05, A11, A17 | cpu-real-map-data | V04 |
| Convoy warning, lead time, sidewalk clearance, one hit per wave | S06, S07, S08, S09, A18 | cpu-real-map-data | V04, P03 |
| Anchors reachable, altar in front of Cầu Rồng, no anchors in buildings | W01–W06 | cpu-real-map-data | V01 |
| Closed building walls in every heading | V01 | blocked | scripted-browser |
| Flashlight readability | V02 | blocked | scripted-browser, then owner judgement |
| Win and final damage on one tick resolve once | A07, R12 | cpu-fixture | V04 |
| Firewood OR charcoal, never both | R02, R08, E17 | cpu-fixture | — |
| Fuel can be gathered | E18 | cpu-fixture | V04 |
| Cash recoverable and restocked, bounded | E08, E10, E16 | cpu-fixture | — |
| Stable seeded tourist valuation, understandable negotiation | E11, E12, E19 | cpu-fixture | owner playtest |
| No legacy egg, naming, soul or Cô Ba content | L01 | exported strings only | V04 for real HUD |
| Eight-player bounds | E15, A15, N04 | cpu-fixture | V06, P02 |
| Eight players with microphones across networks | M01, P02 | blocked | scripted-fake-microphones, then physical-device |
| Module and asset teardown on replay | — | blocked | V04 |
| C1 catalog and C2 art adapter review | Phase 2 | blocked until pushed | — |

## How to run

Against the moving per-stream Codex worktrees:

```bash
node tools/miquang-claude-qa-run.mjs --out docs/miquang-v2/claude-qa/results/phase1.json
```

Against one integrated checkout:

```bash
QA_ROOT=/path/to/integrated/checkout node tools/miquang-claude-qa-run.mjs --out /tmp/qa.json
```

`--only E07` filters by case-id prefix. `QA_VERBOSE=1` prints details for passing cases. Exit code is 1 when any case fails. Each result file records the root, git HEAD, uncommitted-file count and sha256 of every tested file.
