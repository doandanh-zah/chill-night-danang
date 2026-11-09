# C3 findings

Run: 2026-11-09 22:16 Asia/Ho_Chi_Minh, `docs/miquang-v2/claude-qa/results/phase1.json`. Codex modules were moving during this pass. Each finding names the commit or the sha256 prefix of the exact file tested. Re-run before acting, because S02 and S05 were still uncommitted.

Repro for any case:

```bash
node tools/miquang-claude-qa-run.mjs --only <CASE>
```

## Reproduced

### F1 — Convoy never fires on the real map (critical)

- **Where:** `src/miquang/gameplay/adapters.js:18` (S02 WIP, sha256 `b17acd83dd42`), consumed by `src/miquang/street/simulation.js:111-114` (S05 WIP, `8381eb89569f`).
- **Expected:** with a player on a convoy route, waves occur occasionally and telegraph (BRIEF: occasional convoy).
- **Actual:** case `A18`, S01 real anchors with S02's `collisionAuthority`: 0 waves in 300 s, and `escapeFor` returned a site for 0 of 24 sampled route points. It only offers `safeRespawns` within 8 m, and there are 5 such points on the whole map. S05's `escapeAvailable` then keeps the convoy disabled permanently.
- **Control:** case `S06`/`S09` gives the same S05 code a nearest-clear-sidewalk `escapeFor` on the same map. It fires 4 waves in 15 min, and a player sprinting aside is not hit.
- **Owner:** S02, in coordination with S05's documented `escapeFor` request.

### F2 — Bánh bao rider never drives fast on the generated route (high)

- **Where:** `src/miquang/street/simulation.js:51,55` (S05 WIP, `8381eb89569f`) with `src/miquang/city/anchors.js:86` (S01 WIP, `527aba930805`).
- **Expected:** a very fast motorbike with visible crossing windows where it can be intercepted.
- **Actual:** case `S02`: top speed 3.2 m/s for the whole run, below player sprint 5.8 m/s; crossing fraction 1.0. Each 4 m navigation vertex is treated as a crossing, because `toCrossing`/`fromCrossing` measure distance to the next route vertex. Cruise (12 m/s) never engages.
- **Fix direction:** S01 should simplify the route to real junctions, or S05 should accept explicit crossing markers. Owners to agree.

### F3 — Unrelated concurrent purchases refuse each other (high)

- **Where:** `src/miquang/economy/index.js:143` (S07 `16f689541db1`), one revision for the whole economy; S02 forwards the client value unchanged.
- **Expected:** teammates shopping at different stalls at the same moment both succeed (BRIEF/acceptance: simultaneous shops).
- **Actual:** case `A12`: four players at four shops with one projected revision: 1 accepted, 3 `stale_revision`. Case `A20` (scripted clients, 8 players, 0.5 intents/s each, 150 ms projection age, simulated latency): 9.0% of intents refused as stale. That understates productive play, because 155 of the 223 attempts ran out of stock and those do not advance the revision.
- **Safety:** no money or goods are lost. The cost is a visible refusal and a retry with a new actionId, which S03's integration note describes as intended. Whether that is acceptable with 8 players is a decision for S07/S02.

### F4 — Fuel cannot be gathered (medium)

- **Where:** `src/miquang/economy/index.js:46` and `catalog.js:23` (S07 `16f689541db1`).
- **Expected:** BRIEF says players gather firewood or charcoal.
- **Actual:** case `E18`: no fuel drop appears over 20 minutes of restock cycles. Fuel exists only as a `kitchen` shop item. `CONTRACT.md` is silent, so this may need an owner decision rather than a code change.

## Design observations (reproduced, not defects)

- **O1, `E19`:** offering exactly `riskyAbove` (60,000) is always safe and returns the tourist's hidden maximum as the counter. Always asking 60,000 and accepting is the dominant strategy, so negotiation has no real tension. `src/miquang/economy/index.js:197-208`.
- **O2, `E17`:** `REQUIRED_PURCHASES` lists firewood but not charcoal. Charcoal works end to end (`R02`). Only S07's balance tool reads the list today, so this matters only if a progress UI adopts it.
- **O3, `S04`:** the rider's route is one 352 m path on the west bank. Only 2 of 10 shops are within 150 m straight-line; the farthest is 1,034 m (178 s sprint with no stamina limit). East-bank teams need a long trip per interception. Straight-line lower bound; a walked route is needed for real timing.

## Needs integration (not reproduced yet, no claim either way)

- Ghost capture reaching `loseTeamLife` exactly once, and two players caught on the same tick (`G01`).
- Closed walls, flashlight readability, and item readability under both lights (`V01`–`V03`).
- `GameAuthority.tick` refuses `dt > 0.25` and does not advance time, so the browser Game must substep long frames (`V04`).
- A captured player's cash and goods all drop at the first cash site, regardless of where they fell. On the real map that may be across the river. Worth checking in playtest.
- Replay/teardown, real network, voice, and physical-device behaviour (`V05`, `V06`, `M01`, `P01`–`P03`).
