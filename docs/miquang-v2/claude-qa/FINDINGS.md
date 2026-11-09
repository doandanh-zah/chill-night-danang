# C3 findings

Latest run: Phase 2, 2026-11-09, `results/phase2.json`. Phase 1's `results/phase1.json` is kept as the historical record of the first pass. Streams kept moving during this review, so every status below names the commits it was tested against.

Tested heads: S01 `51d086f` (1 uncommitted file), S02 `c5f0b11`, S03 `a998a68`, S05 `a5b47af`, S07 `195314c`, S08 `65eb43b`, C1 `408fee2`, C2 `6c1f002`.

Repro for a Phase 1 case:

```bash
node tools/miquang-claude-qa-run.mjs --only <CASE>
```

Whole Phase 2 run:

```bash
node tools/miquang-claude-qa-phase2.mjs --out docs/miquang-v2/claude-qa/results/phase2.json
```

## Result

Phase 1 harness: PASS 76, FAIL 0, NOTE 5, BLOCKED 11. C1 behaviour: PASS 12 of 12, and C1's own 62 tests pass. C2 checks: PASS 7 of 7, and C2's verifier passes.

FAIL 0 means no defect reproduced in cases that can run without an integrated game. It does not mean the game works. Eleven cases are still blocked, including every browser round, network and device case.

## How the counts moved

| Run | PASS | FAIL | NOTE | BLOCKED | Cause of the change |
|---|---|---|---|---|---|
| Phase 1 (mine) | 72 | 4 | 4 | 11 | S02, E18, A12, A18 failing |
| Parent rerun | 73 | 3 | 4 | 11 | S02 went FAIL to PASS, S05 `9923fa4` |
| Phase 2, first full run | 75 | 1 | 4 | 11 | A18 harness repaired, A12 went FAIL to PASS, S07 `195314c` |
| Phase 2, final | 76 | 0 | 5 | 11 | E18 now tests S07's delivered hook, E18b added as the open half |

The parent's 73 had a hidden harness break in it. `A18` was failing with `TypeError: collisionAuthority is not a function`, because S02 `e94539c` removed that export. That was my harness going stale, not the convoy defect. `A18` now uses S01's `createMiquangWorldQueries`, which is what the real Game uses.

## Resolved, confirmed by rerun

### F1, convoy never fires on the real map (was critical)

Not reproduced at the tested heads. The original evidence was S02 WIP `adapters.js` `b17acd83dd42`, whose `escapeFor` only offered `safeRespawns`. That code is gone. `A18` with S01 `queries.js`: 1 wave in 300 s and an escape site for 24 of 24 sampled route points, no action rejected. The sample is 24 route points, so this does not establish escape coverage across the whole map. S02's own note reports 58 of 102 verified sidewalk cases, which I did not rerun.

### F2, rider never drives fast (was high)

Fixed by S05 `9923fa4`, which simplifies the route to real bends and keeps explicit crossing windows. `simulation.js` sha moved `8381eb89569f` to `2e8444104c61`, `routes.js` `0610d2c57f46` to `4ac706b350fa`. `S02` at `a5b47af`: top speed 12 m/s, average 9.37 m/s, crossing fraction 0.223, player sprint 5.8 m/s. `S03` still shows the rider stops for an intercepting player, at t=157.8 s for a player at the route midpoint.

### F3, unrelated concurrent purchases refuse each other (was high)

Fixed by S07 `195314c`, which scopes revision checks to the resources an action touches. Confirmed by differential: the same harness against a clean clone of S07 `1cca978` gives `A12` FAIL with 1 accepted and 3 `stale_revision`, and against `195314c` gives PASS. `A20` stale refusals fell from 9% to 5.4% (12 of 223 at 150 ms projection age). The remainder is real contention on the same shop stock.

## Open, reproduced

### F4, fuel gathering is delivered but not reachable in a round (medium, needs integration)

- **Where:** `seedWorldFuelDrops` in `src/miquang/economy/index.js:292` (S07 `195314c`).
- **Expected:** BRIEF says players gather firewood or charcoal.
- **Actual:** `E18` now passes against the real hook: a host-approved site seeds a drop, an unapproved site is refused, `take_item` picks fuel up for free. `E18b` is a NOTE because a round offers none unless the host calls the hook, which needs S01 fuel anchors, the S03 `fuelSites` snapshot section and a S02 call. S07 documents this as deliberately off.

## C1 review (`408fee2`, PR #36)

No defect found.

- Own tests: 62 of 62. Validator clean, and it refused all 6 independent bad bundles in `C1-12` (dear water, buyable meal, per-player life line, real-ritual notice, swapped ingredient, unknown source).
- Behaviour through real S07 and S08 (`C1-02` to `C1-07`): both language catalogs normalise. All 20 purchasable items sold at the right shop kind for exactly the C1 price, with stock falling. From zero cash, honest cash pickups and water sold at the guaranteed floor funded a complete recipe across 20 seeds and both fuels, ending in exactly one `won_requested`. That took at most 21 sales and 71.2 s simulated, with no walking time, so it is a lower bound. C1 durations are honoured at both boundaries.
- Fiction and price wording (`C1-08`): notices state fiction in both languages, no real-money amount in shipped data, no per-player life wording.
- Sources: 5 cited pages read in a headless browser through the gstack browse skill. All claims checked were supported, listed in `phase2.json`.

Observations, not defects:

- `src/miquang/claude/catalog/dialogue.js:144`: the prompt is "Giữ để khấn" / "Hold to pray". It makes no claim that the ritual is real, and the fiction notice covers it, but it is a real devotional verb on a fictional altar. Owner's taste.
- S07 has a six-slot bag and the lighter stays in it after lighting. A solo player must carry the five altar pieces in two trips once holding the bowl. C1 does not claim otherwise, and the slot message explains it, but solo pacing needs a playtest.

## C2 review (`6c1f002`, PR #42)

No high or medium defect found. Three low findings.

Checked: C2's verifier passes. Bytes, sha256, triangles, draw calls and script hash recomputed from the GLB files all match the manifest and report totals (3,417,896 bytes, 57,710 lod0 triangles). All 21 contract ids build at three qualities. The real S08 `createRitualView` with the real adapter gave no asset gap at either LOD, and every placed position and yaw equals S08's offsets at headings 0 and 1.1. A deliberately failing factory is reported as a gap, so that check can fail. Altar pieces stay on the table top. Pot rests at 0.43 m on the stove's 0.43 m top, with firewood topping out at 0.419 m and charcoal at 0.399 m.

Provenance: the build script has no network or model import, and its only font is Blender's bundled `Inter.woff2`. The three atlases that carry labels were read by eye, and text comes only from generic words: NƯỚC UỐNG, NƯỚC MẮM, MUỐI, BỘT NGHỆ, DIÊM, CHILL NIGHT. The cash note has no portrait or issuer and does not resemble a Vietnamese note. I did not rerun the Blender build, so byte-reproducibility is unconfirmed.

### C2-L1, water label text collides and clips (low)

- **Where:** `tools/miquang-claude-props-build.py:290-291`, `p_label_water`.
- **Expected:** a clean label.
- **Actual:** "500 ml" overlaps the bottom of "UỐNG". The side repeats at u=.09 and .91 are clipped at both UV edges, leaving "ƯỚC UỐNG" and "NƯỚC UỐN" meeting at the seam.
- **Repro:** extract `street_basecolor` from `public/assets/miquang/claude/street.glb`.

### C2-L2, stove reads as a wooden tub (low)

- **Where:** `p_clay`, `tools/miquang-claude-props-build.py:375`, with the dark hoop bands on `stove_frame`.
- **Expected:** a recognisable clay charcoal stove.
- **Actual:** the streaked orange surface and the two dark bands read as staves and hoops, most strongly at low quality under streetlight.
- **Repro:** `results/c2-placed-streetlight-low.jpg`, right panel.

### C2-L3, low quality shows holes in the noodle pile (low)

- **Where:** `rice_noodles` lod1. `src/miquang/claude/props/index.js:134` picks lod1 from quality alone, with no distance switch.
- **Expected:** low quality simplifies silhouettes without exposing what is beneath.
- **Actual:** the banana leaf shows through large gaps in the coil. Phones on low see this at every distance.
- **Repro:** `results/c2-lod-closeup-streetlight.jpg`, rightmost panel against the second panel.

### Item notes, judged from C2's sheets and my stills

Readable and specific: `mi_quang`, `banh_bao`, `shrimp`, `pork` (the even stripes lean towards bacon), `rice_noodles`, `bowl_set`, `pot`, `firewood`, `altar_table`, `candles`, `incense` (low drops to two or three sticks), `offering_plate`, `lighter` (also shows a matchbox), `bottled_water`, `seasoning`.

Weaker: `sesame_cracker` reads as flatbread until close enough to see seeds. `herbs` reads as generic leafy greens. `charcoal` reads as dark rock and gets angular at low. `flowers` reads as sunflowers and thins out at low. `peanuts` loses most nuts at low.

None of this was seen in the game scene or under S04's lights.

## Design observations (reproduced, not defects)

- **O1, `E19`:** offering exactly `riskyAbove` (60,000) is always safe and returns the tourist's hidden maximum as the counter, so always asking 60,000 and accepting is dominant. S07 `index.js` `offer_water` branch.
- **O2, `E17`:** `REQUIRED_PURCHASES` lists firewood but not charcoal. Charcoal works end to end (`R02`, `C1-04`).
- **O3, `S04`, updated:** the rider's route is now 144 vertices over 5,506 m on the west bank. 7 of 10 shops are within 150 m straight-line, the worst is `fuel-west` at 288 m (about 50 s sprinting, no stamina). East-bank teams must cross the river. Straight-line lower bound.

## Needs integration (no claim either way)

- Ghost capture reaching `loseTeamLife` exactly once, and two players caught on the same tick (`G01`).
- Closed walls, flashlight readability, item readability in the real scene and lights (`V01`-`V03`).
- `GameAuthority.tick` refuses `dt > 0.25`, so the browser Game must substep long frames (`V04`).
- C1 data and C2 props running inside Game. Both were exercised only against S07, S08 and fixtures.
- A captured player's drops all land at the first cash site, which on the real map may be across the river.
- Replay and teardown, real network, voice, physical devices (`V05`, `V06`, `M01`, `P01`-`P03`).
