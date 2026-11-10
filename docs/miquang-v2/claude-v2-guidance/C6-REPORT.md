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

## Touch HUD follow-up, 10 November 2026

Base checkpoint: `a615635`, branch `codex/miquang-v2-claude-c6-touch`. Evidence level for everything in this section: DOM in one headless Chromium with GPU and WebGL off (the fixture asserts `getContext('webgl')` is null). No Game, WebGL scene, GPU, RTC or physical phone. A DOM background is not actual street contrast.

### Root cause

Two separate faults, measured at 844x390 before the change:

1. `--row` (`T + 78px`, set for the attribution line) places MIC and II at y 84..130, x 12..102. `#mq-progress` has its own fixed `left:18px; top:80px`, so its rows sit at x 18..192, y 80..101 and 103..124. Nothing relates the two positions.
2. `.t-mic, .t-menu` offset II by `--btn`, but the later `.tbtn` rule (same specificity) sizes both at `--s`. II therefore starts inside MIC. The old guidance fixture missed the true sizes because it never ran `Input`, so `--ui` stayed 1.

### What changed

- `src/style.css`: `#mq-progress` starts after the two buttons on their row, and one size drives both buttons, never below 44 CSS px (the old `--s` reached 28.6 at `--ui` 0.55). The guide card follows the same row and uses the safe-area left inset. At 340 px tall or less the card drops tag, hint and second task; at 300 or less it keeps only the task title. At 320 px wide in portrait it is compact too. The non-coarse `.t-mic` / `.t-menu` base rules moved right of the progress column for touch hardware with a fine primary pointer.
- `src/miquang/gameplay/ui.js`: lives read `♥♥♡ 2/3 · Mạng chung cả đội`. `#mq-progress` yields during capture and after the round finishes, as the guide already did, so nothing in this column sits over the capture face. Progress shows only the part of a step label before ` — `, so `Bếp · Đang nấu` stays on one line.
- Not changed: selector logic, `input.js`, button `data-act` routing, voice, capture rendering.

### Verification

`node tools/claude-v2-guidance/touch-layout-fixture.mjs` uses the real `index.html`, `style.css`, `GameplayUI` and `Input`, and reducer-produced states. 16 viewports (phone landscape down to 800x270, portrait down to 320, tablets, desktop, a fine-pointer touch hybrid, notch insets through CDP), 7 HUD states each, including six long items, a 12.345.000 ₫ wallet and the last life.

- Asserts measured rects: MIC and II against each other, progress rows, team, guide, route panel, inventory, notice, map buttons and REC text; 44 px targets; safe areas for the in-scope elements; hit tests at button centres; capture, recovery and finished-round yield.
- Real touch taps reach `Input` as `mute` and `menu`, and only those. `V` and `P` route on keyboard. In a modal, MIC behind it cannot be hit and a tap there does not toggle the mic; Tab stays inside; Escape closes and restores input. Pause and end actions stay reachable above the touch layer.
- Same checks against the old stylesheet (`TOUCH_FIXTURE_CSS`): 800 failures of 6582, including every overlap above. With this change: 0 failures, 5 known limits below.

Committed `touch-*.png` carry a visible `WebGL-disabled` label.

### Follow-up: safe area, notices, thumb controls, keyboard

Later pass on integration `14a3fce`, after the lead role moved to Claude. The items this section previously listed as out of scope are now fixed in one block at the end of `src/style.css`, and the fixture asserts them.

- `#mq-team`, `#hud #inv`, `#feed` and `#nav-guide` respect the safe area.
- Tablets and touch hybrids keep the map and inventory buttons left of the thumb cluster. On phones in landscape that column now follows the right inset, which also fixes the 932x430 notch case.
- `#feed` no longer overlaps the map column at 568x320 and 800x270. At 568x320 a wide wallet stays clear of `#hud #inv`.
- Under 200 px of height the dialog title stops being sticky, so it no longer covers the focused price field.

Fixture on this stylesheet: 16 viewports, 112 HUD states, 9.606 assertions, 0 failures, 20 known limits. Same checks on the `14a3fce` stylesheet: 247 failures.

### Known limits

- All 20 are coarse portrait layouts: open `#route-panel` meets `#mq-progress` at 320, 360 and 390 wide, `#feed` meets the inventory button at 320 and 360, and `#mq-team` meets `#hud #inv` on a tablet in portrait with long text. Coarse portrait sits behind the `#rotate` notice in game, so these layouts are not playable.
- `#feed` clips long notices where it is narrow: at 568x320 and 800x270. The 800x270 case keeps 70 px so it stays above the thumb cluster.
- Keyboard height is approximated by shrinking the layout viewport, not a real on-screen keyboard. Safe areas are emulated through CDP.

Still unverified: the real Game on a phone, real safe areas, real on-screen keyboards, contrast over the lit city.
