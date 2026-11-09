# C6 — Vietnamese gameplay guidance

Base checkpoint: `d554c53d7d8067fc8e85d1569ea400967f9f1a10`, branch `codex/miquang-v2-claude-c6`.
PR: https://github.com/doandanh-zah/chill-night-danang/pull/64

## What changed

- `src/miquang/gameplay/text.js`: `selectGuidance()`, a pure selector over the published snapshot, S08 objectives and local actor id. Lives in `text.js` because this work owns only that file and `ui.js`, and `ui.js` must stay browser-only.
- `src/miquang/gameplay/ui.js`: renders the selector into the existing `#objective` as a guidance card. Lives and wallet labels now read `Mạng chung cả đội` and `Ví của bạn`. Hides itself during capture via `game.capture?.active`.
- `src/style.css`: one block at the end, every selector prefixed `#objective.mq-guide`. Off-limits files untouched.
- `tools/claude-v2-guidance/{harness.mjs,selector.test.mjs,dom-fixture.mjs}`: reducer harness, tests, DOM fixture.

## Behaviour

- Steps from real state: cash short (`collect_cash`, `pickup_cash`, `wait_cash`), `buy_water`, `sell_water`, `reply_offer`, `buy_supplies`, `build_stove`, `setup_stove`, `cook`, `wait_cook`, `serve`, `setup_altar`, `buy_banh_bao`, `offer`, ritual hold/watch. Plus `pickup_item`, `inventory_full`, `out_of_stock`, `teammate_has`.
- At most two tasks: one per branch (kitchen, altar), ranked so usable-now outranks purchase, purchase outranks earning, and waiting is last. The short-of-cash line merges across branches.
- Names the exact gap and item ("Ví của bạn thiếu 15.000 ₫ để mua bếp"). The personal wallet and the shared lives use different words everywhere, and the price warning says the whole team loses a shared life.
- Suggests only: no assignment, no player names, no input lock, no action taken. In a team the card reads "Gợi ý · đội tự chia việc". Items held by teammates are not re-suggested for purchase.
- Ghost: the selector reads no ghost state and no positions. A test mutates both and requires identical output. The existing elapsed-time line is carried over unchanged.
- Capture yield: hidden when `game.capture.active`, while the local player is recovering, when the phase is terminal, and when `checkEnd` finishes the round. The last case matters for a guest's final capture, where `update()` no longer runs: `close(false)` hides the card.
- Keyboard says `bấm E` / `giữ phím E`, touch says `chạm nút E` / `giữ nút E` (the on-screen button is labelled E). English fallback included because the HUD has a language switch.

## State reachability

Everything needed was reachable from `ui.js`, so no Codex request is required for state. The `pending` path exists for a malformed or partial projection only: it shows the old safe line and sets `#objective[data-guide-pending]`.

## Verification

- `node --test tools/claude-v2-guidance/selector.test.mjs`: 35/35. States come from `GameAuthority` over the real S07, S08 and S05 modules. The few direct edits (wallet seeding, stock zeroing, tourist cooldown, vendor state) are marked on their lines.
- `node tools/claude-v2-guidance/dom-fixture.mjs`: 18 state/viewport combinations at 1440x900, 844x390 and 390x844, real `index.html`, `style.css` and `GameplayUI`, WebGL disabled. Asserts inside viewport, no clipping, no page overflow, no overlap with team, progress, inventory, nav, feed, inventory button, joystick or touch buttons; minimum font size; yield during capture and at round end.
- Existing: `node --test --test-force-exit tools/miquang-gameplay.test.mjs` 14/14; `node --test tools/miquang-ritual-logic.test.mjs` 10/10; `node --test tools/miquang-catalog-injection.test.mjs` 2/2; `S02_UI_URL=<static server> node tools/miquang-gameplay-ui.mjs` 3/3 viewports (its regenerated evidence PNGs were restored, not committed).
- `vite build --outDir /Volumes/ChillNightDev/tmp/c6-build`: succeeds, output outside the repo.
- Screenshots read: `guide-1440x900-sell`, `guide-844x390-offer`, `guide-844x390-sell`, `guide-390x844-sell`, `guide-390x844-ritual`, `guide-1440x900-cooking`, `guide-844x390-capture-yield`. Six are committed here; all 21 are in `/Volumes/ChillNightDev/tmp/c6-guidance-shots/`.

## Pending and unverified

- Not run in the WebGL game (GPU slots are coordinated with Codex). Needs one whole-Game run, host and guest, to confirm the card over the real scene, the card disappearing during a real capture including a guest final capture, and in-game touch layout. `tools/s02-hud-layout.mjs` needs that same actual Game and was not run.
- Fixture backdrop is a flat gradient, so contrast against the lit city is unmeasured. The card has its own opaque panel.
- Portrait phones in-game show the existing rotate notice (`body.ingame #rotate`). The fixture does not set that class, so portrait is checked as a layout only.
- No physical phone.

## Observation for the owner of touch layout

Pre-existing, not caused by this change: at coarse-pointer sizes the MIC and II buttons overlap the `Bàn thờ` row of `#mq-progress` (visible in the 844x390 and 390x844 screenshots). The rules involved are `.t-mic`/`.t-menu` at `--row` and `#mq-progress`; neither changed here.
