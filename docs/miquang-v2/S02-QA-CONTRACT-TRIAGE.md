# S02 — C5 QA version/fixture triage (CPU only)

Source baseline: `c5ca8d7585eb9b43bb98cffa6a849e85687edce1`. Isolated SSD worktree: `s02-qa-contract`; branch `codex/miquang-v2-s02-qa-contract`. C5 PR70 source was read-only at `2c4ece8bc07575e7d305cd938a8211858df37ca4`. The three original QA files are byte-identical between those commits. No runtime, wire/version, economy/ritual, C4/C5/C6, Main/Net/voice/art or integration files were edited.

## Finding

The reported eight failures are reproduced exactly with the original runner's **default moving-WIP resolution**, not an integrated source: **68 PASS / 8 FAIL / 5 NOTE / 11 BLOCKED**. Its current provenance pins Game to `dc7cc820d55ca392c5568e74706ef3341728261f` (contract v2), network to `c8f91c536dd44b913f4c47acce99bd57203e7f1a`, economy to `30b599463dabcbcd0d492aac6122772c3b39be02`, and ritual to `65eb43bfe583de30ba4ef6d50acb1dd7df9a11b7` (all three contract v1). Existing `/private/tmp/...` alias resolves to SSD workspaces; this run only read those trees.

- A05/A06/A08/A11/A12/A13/A17 send the hardcoded v1 fixture to v2 GameAuthority and correctly get `incompatible_version` before the intended behavior is exercised.
- A19 constructs economy/ritual snapshots from v1 worktrees and checks them with v2 Game section validators; both sections correctly fail. It passes unchanged on a coherent integrated checkout. This is mixed-source QA evidence, not a C5 recovery regression.
- With `QA_ROOT` set to the isolated coherent `c5ca8d7` checkout, the original runner instead produces **64 PASS / 12 FAIL / 5 NOTE / 11 BLOCKED**: the same seven authority action failures plus N01–N05. Those network cases also use hardcoded v1, and their snapshot samples lack required v2 `elapsed`/`lifeEvents`. A19 passes. A read-only run of the identical original harness with `QA_ROOT` pointing to C5 exact `2c4ece8` has the same 64/12/5/11 result.

Thus the eight reported failures arise from obsolete fixture versions and mixed source resolution. No runtime defect was identified by this bounded reproduction. This does not validate every C5 behavior or waive any other open finding.

## Correction and checks

Valid action fixtures now load `MIQUANG_VERSION` from the **selected source stream's contract**, and the Game/network provenance includes that contract's SHA-256. Envelope-only snapshots supply `elapsed: 0` and an empty ledger for three remaining lives. Their domain-section callbacks stay explicitly permissive; these network tests do not claim domain-schema coverage. A08's fixture label now states why its bun is injected rather than claiming A11 is blocked. Default WIP resolution is retained for compatibility; use an explicit `QA_ROOT` to assess one integration source. No compatibility bypass or runtime version bump was introduced.

A21 and N06 explicitly reject legacy, unknown and missing versions, verify zero effects/host commits, and accept a valid retry using the same action ID. N06 rejects missing clock/ledger and a life count without matching history. Existing replay/peer/revision negatives now require their specific reason, so unrelated schema rejection cannot accidentally satisfy them.

Result against unchanged runtime source `c5ca8d7`: **78 PASS / 0 FAIL / 5 NOTE / 11 BLOCKED** (76 existing cases plus two new cases; NOTE/BLOCKED remain separate). All original eight IDs pass. Three independent mutation controls pass: restoring the obsolete authority version makes A05 FAIL `incompatible_version`; restoring the obsolete network version makes N01 FAIL `gameplay-version-mismatch`; deleting the snapshot clock/ledger makes N04 FAIL `invalid-snapshot-envelope`. Each control first asserts the unmutated case passes, changes only a temporary QA copy on SSD, and removes that copy afterward. No runtime source is mutated. Final network six cases, syntax and diff checks pass.

```sh
QA_ROOT="$PWD" node tools/miquang-claude-qa-run.mjs --out /Volumes/ChillNightDev/tmp/s02-qa-contract-after.json
QA_ROOT="$PWD" node --test tools/miquang-claude-qa-contract.test.mjs
```

Evidence under `s02-evidence/qa-contract-cpu/`: `moving-wip.json` reproduces 68/8; `before.json` pins the coherent integration before correction; `c5.json` pins the C5 source before correction; `after.json` records the corrected full suite; `network-final.txt`, `authority-final.txt` and `mutation-controls.txt` record final focused checks. `source.json` hashes QA source and evidence. The last focused run tightened negative reason assertions after the full suite started; authority A08 label wording also changed afterward. These assertion-only/label differences and the explicit missing-version authority packet were covered by final network, A21 and mutation runs, with no valid-fixture/runtime behavior change.

Only CPU module/data fixtures ran. No browser, GPU, native rendering, RTC/socket/microphone, real-time full round, provider, deploy or production action. The 11 blocked rows remain unexecuted by this runner. Root owns review/integration; this branch must be reviewed as a separate PR before integration.
