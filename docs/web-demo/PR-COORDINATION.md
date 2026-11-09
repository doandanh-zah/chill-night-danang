# PR coordination and review

Owner instruction, 2026-11-09: continuously check the five chats, assign remaining work, require commits and PRs, then check the PRs. Publishing scoped branches and PRs is authorized; merging and production changes are not part of this review instruction.

## Isolation checkpoint

- Original checkout/branch remains preserved with its multi-stream WIP.
- Base: `3aa8be7274339bcdc73161251b81d9a9ed1dc9d7`, matching `codex/unity-port` at dispatch.
- Snapshot and manifest: `/private/tmp/chillnight-pr-20261109-162955/{snapshot,manifest.json}`.
- Five worktrees contain the complete source snapshot for dependency-aware local checks, but each stream may stage and commit **only its owned paths**. Other-stream copied changes remain uncommitted context, not part of its PR.
- Shared `node_modules` symlinks are read-only for these runs. No concurrent install or GPU profiling.
- PR base is initially `codex/unity-port`, so each stream's changes can be reviewed separately. These PRs are mutually dependent and are not individually deployable releases. The source branch differs substantially from production `main`; the final integration requires a separate review against current main, with conflicts resolved deliberately.

| Stream | Branch | Worktree | Follow-up assigned |
|---|---|---|---|
| S01 | `codex/web-demo-s01-review` | `/private/tmp/chillnight-pr-20261109-162955/s01` | Inspect native canopy darkness at VIEW/yaw120; furniture chunk choice; route regression; map PR |
| S02 | `codex/web-demo-s02-review` | `/private/tmp/chillnight-pr-20261109-162955/s02` | Gameplay lifecycle and semantic network validation; rules/quest regression; gameplay PR; combined E2E after integration |
| S03 | `codex/web-demo-s03-review` | `/private/tmp/chillnight-pr-20261109-162955/s03` | Admission/ICE/voice/security audit; tests; concrete available-infrastructure audit; network draft PR until WAN proof |
| S04 | `codex/web-demo-s04-review` | `/private/tmp/chillnight-pr-20261109-162955/s04` | Exclusive GPU benchmark slot; total walking/alternating-yaw update+render cost; culling/PostFX robustness; render PR |
| S05 | `codex/web-demo-s05-review` | `/private/tmp/chillnight-pr-20261109-162955/s05` | Vietnamese active content, event authority/lifecycle, safe default vendor route; scoped street-life PR |

## Coordinator review findings sent back

1. **Gameplay malformed-state crash, reproduced:** `validMessage({t:'st',x:1,z:2})` passes generic transport checks. `Game.onMessage` then assigns missing yaw/pitch to the remote player, and `Game.makeSnap` throws on `.toFixed()`. S02 owns semantic message validation and regression; S03 was informed that structural transport validation is insufficient. No claim of fix until the resulting commit is checked.
2. **Cleanup suspicion withdrawn after caller inspection:** `Game.destroy` alone does not dispose character views, but `main.js::disposeRound()` already invokes MonsterView/PlayerView disposal immediately afterward. Normal replay leakage was not established; S02 was informed of the correction. Verify the complete caller lifecycle before changing cleanup ownership or asserting a leak.

## Review acceptance

- Read exact PR head SHA, changed paths and staged/committed scope, not only a chat summary.
- Review behavior/security/lifecycle failures and return actionable findings to the owning chat.
- Recheck updated heads and meaningful tests after fixes; do not repeat expensive checks without a changed reason.
- Assemble commits in a clean integration worktree; use only committed files for final combined checks and identify any missing uncommitted dependency.
- Record production black-panel reproduction, public TURN/WAN and real-device/microphone checks separately from local fixtures. Missing live infrastructure keeps that release gate open.
- No PR merge or production mutation during this coordination/review cycle.
