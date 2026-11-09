# C3 report: independent QA

This is not a statement that the game works. No integrated round has been played. Evidence is CPU behaviour plus one headless software-rendered page for C2 stills. No GPU benchmark, network, microphone or physical-device test was run.

Branch `codex/miquang-v2-claude-c3`, base checkpoint `a1a45c2bd471c2d0f8e0efa67c32e5afdfcd73f1`. PR: https://github.com/doandanh-zah/chill-night-danang/pull/39

## Phase 2 result (2026-11-09)

| Suite | Result |
|---|---|
| Phase 1 harness rerun | PASS 76, FAIL 0, NOTE 5, BLOCKED 11 |
| C1 own tests at `408fee2` | 62 of 62 |
| C1 behaviour through real S07 and S08 | PASS 12 of 12 |
| C2 verifier at `610f3c6` | VERIFY OK |
| C2 manifest, S08 placement and vertex-colour checks at `610f3c6` | PASS 8, NOTE 2 |

Tested against S01 `4a9aae8`, S02 `c80afe3`, S03 `1be9bbc`, S05 `566e594`, S07 `30b5994`, S08 `65eb43b`. These streams kept moving, so the counts apply to these heads.

Findings and how each count changed: `docs/miquang-v2/claude-qa/FINDINGS.md`. Raw results and hashes: `docs/miquang-v2/claude-qa/results/phase2.json`. Stills: `docs/miquang-v2/claude-qa/results/c2-*.jpg`.

Against C1: no defect, one wording observation. Against C2 at `610f3c6`: C2-L1, L2 and L3 are fixed and confirmed, and one new low finding is confirmed: no pack has `COLOR_0`, so every `shade=` value in the build script is inert. None high or medium. Phase 1's F1, F2 and F3 are resolved and each was confirmed by rerun. F4 remains open as needs-integration.

## Tools added in Phase 2

`tools/miquang-claude-qa-c1.mjs`, `tools/miquang-claude-qa-c2.mjs`, `tools/miquang-claude-qa-phase2.mjs`.

```bash
node tools/miquang-claude-qa-phase2.mjs --out docs/miquang-v2/claude-qa/results/phase2.json
```

## Still blocked

`V01`-`V06`, `M01`, `P01`-`P03`, `G01`: closed walls, flashlight and item readability in the real scene, whole-round browser play, two- and eight-context co-op, fake-microphone voice, physical phones and networks, listening tests, ghost capture. They need an integrated build or the owner's hardware.

## Limits to keep in mind

- C1's solvency figure (21 sales, 71.2 s) excludes walking time and uses fixture anchors.
- `A10`, `A11`, `A17`, `A19`, `A20` use permissive world callbacks. Latency in `A20` is simulated.
- C2 stills were rendered outside the game on SwiftShader, without S04's lights. The Blender build was not rerun.
