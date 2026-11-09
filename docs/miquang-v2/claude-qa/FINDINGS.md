# C3 findings

Latest run: Phase 2, 2026-11-09, `results/phase2.json`. Phase 1's `results/phase1.json` is kept as the historical record of the first pass. Streams kept moving during this review, so every status below names the commits it was tested against.

Tested heads: S01 `4a9aae8`, S02 `c80afe3`, S03 `1be9bbc`, S05 `566e594`, S07 `30b5994`, S08 `65eb43b`, C1 `408fee2`, C2 `610f3c6`. None had uncommitted files at this run.

Repro for a Phase 1 case:

```bash
node tools/miquang-claude-qa-run.mjs --only <CASE>
```

Whole Phase 2 run:

```bash
node tools/miquang-claude-qa-phase2.mjs --out docs/miquang-v2/claude-qa/results/phase2.json
```

## Result

Phase 1 harness: PASS 76, FAIL 0, NOTE 5, BLOCKED 11. C1 behaviour: PASS 12 of 12, and C1's own 62 tests pass. C2 checks at `610f3c6`: PASS 8, NOTE 2, and C2's verifier passes.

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

Fixed by S05 `9923fa4`, which simplifies the route to real bends and keeps explicit crossing windows. `simulation.js` sha moved `8381eb89569f` to `2e8444104c61`, `routes.js` `0610d2c57f46` to `4ac706b350fa`. `S02` at S05 `566e594` on S01 `4a9aae8`: top speed 12 m/s, average 9.63 m/s, crossing fraction 0.223, player sprint 5.8 m/s. `S03` still shows the rider stops for an intercepting player, at t=37 s for a player at the route midpoint.

### F3, unrelated concurrent purchases refuse each other (was high)

Fixed by S07 `195314c`, which scopes revision checks to the resources an action touches. Confirmed by differential: the same harness against a clean clone of S07 `1cca978` gives `A12` FAIL with 1 accepted and 3 `stale_revision`, and against `195314c` gives PASS. `A20` stale refusals fell from 9% to 5.4% (12 of 223 at 150 ms projection age). The remainder is real contention on the same shop stock.

## Open, reproduced

### F4, fuel gathering is delivered but not reachable in a round (medium, needs integration)

- **Where:** `seedWorldFuelDrops` in `src/miquang/economy/index.js:292` (S07 `30b5994`).
- **Expected:** BRIEF says players gather firewood or charcoal.
- **Actual:** `E18` passes against the real hook: a host-approved site seeds a drop, an unapproved site is refused, `take_item` picks fuel up for free. `E18b` is a NOTE because a round offers none unless the host calls the hook. S01 `9077d57` now supplies four fuel anchors and S03 `1be9bbc` validates the `fuelSites` section, but S02 at `c80afe3` has no call to the hook. Only the S02 call is still missing, and S07 documents the hook as deliberately off until then.

## C1 review (`408fee2`, PR #36)

No defect found.

- Own tests: 62 of 62. Validator clean, and it refused all 6 independent bad bundles in `C1-12` (dear water, buyable meal, per-player life line, real-ritual notice, swapped ingredient, unknown source).
- Behaviour through real S07 and S08 (`C1-02` to `C1-07`): both language catalogs normalise. All 20 purchasable items sold at the right shop kind for exactly the C1 price, with stock falling. From zero cash, honest cash pickups and water sold at the guaranteed floor funded a complete recipe across 20 seeds and both fuels, ending in exactly one `won_requested`. That took at most 21 sales and 71.2 s simulated, with no walking time, so it is a lower bound. C1 durations are honoured at both boundaries.
- Fiction and price wording (`C1-08`): notices state fiction in both languages, no real-money amount in shipped data, no per-player life wording.
- Sources: 5 cited pages read in a headless browser through the gstack browse skill. All claims checked were supported, listed in `phase2.json`.

Observations, not defects:

- `src/miquang/claude/catalog/dialogue.js:144`: the prompt is "Giữ để khấn" / "Hold to pray". It makes no claim that the ritual is real, and the fiction notice covers it, but it is a real devotional verb on a fictional altar. Owner's taste.
- S07 has a six-slot bag and the lighter stays in it after lighting. A solo player must carry the five altar pieces in two trips once holding the bowl. C1 does not claim otherwise, and the slot message explains it, but solo pacing needs a playtest.

## C2 review (`610f3c6`, PR #42)

First reviewed at `6c1f002`, then rerun at `610f3c6`, which rebuilt the bottle, the stove and the noodles. No high or medium defect found. L1, L2 and L3 are fixed. One new low finding, self-reported by C2 and confirmed here.

Checked at `610f3c6`: C2's verifier passes. Bytes, sha256, triangles, draw calls and script hash recomputed from the GLB files all match the manifest and report totals (3,492,796 bytes, 58,312 lod0 triangles). All 21 contract ids build at three qualities. The real S08 `createRitualView` with the real adapter gave no asset gap at either LOD, and every placed position and yaw equals S08's offsets at headings 0 and 1.1. A deliberately failing factory is reported as a gap, so that check can fail. Altar pieces stay on the table top. On the rebuilt stove the pot rests at 0.43 m on the 0.43 m top, firewood tops out at 0.419 m and charcoal at 0.399 m, both inside the stove radius (`C2-09`).

Provenance: the build script has no network or model import, and its only font is Blender's bundled `Inter.woff2`. Label text comes only from generic words: NƯỚC UỐNG, NƯỚC MẮM, MUỐI, BỘT NGHỆ, DIÊM, CHILL NIGHT. I read the atlases by eye at `6c1f002` and the rebuilt street atlas at `610f3c6`, and the rebuild's `text_cov` call sites introduce no new wording. The cash note has no portrait or issuer and does not resemble a Vietnamese note. I did not rerun the Blender build, so byte-reproducibility is unconfirmed.

### C2-L1, water label text collides and clips (low): fixed, confirmed at `610f3c6`

Found at `6c1f002`, `p_label_water`: "500 ml" overlapped "UỐNG", and the side repeats were clipped at both UV edges. In the rebuilt `street_basecolor` atlas the three front lines are separate, and both side repeats sit fully inside the label, clear of the seam. `focus-back-neutral-high.jpg` shows no text damage from behind.

### C2-L2, stove reads as a wooden tub (low): fixed, confirmed at `610f3c6`

Found at `6c1f002` on `stove_frame`. The rebuilt stove has a bellied clay body, rolled lip and arched firebox mouth, with no hoops or staves. It reads as a clay brazier in all `focus-*.jpg` lights at both qualities, and in my own placed still with pot and firewood (`results/c2-placed-neutral.jpg`). In my low-quality streetlight still (`results/c2-placed-streetlight-low.jpg`) the lower body and mouth fall almost entirely dark, which is lighting rather than form.

### C2-L3, low quality shows holes in the noodle pile (low): fixed, confirmed at `610f3c6`

Found at `6c1f002` on `rice_noodles` lod1. The rebuilt lod1 has 1,794 triangles, 0.34 of lod0, as C2 reports. `focus-neutral-low.jpg`, `focus-streetlight-low.jpg` and `focus-flashlight-low.jpg` show no leaf through the coil, and neither does my closer still (`results/c2-lod-closeup-streetlight.jpg`, rightmost panel). The leaf is visible only at the rim, where it belongs. `src/miquang/claude/props/index.js:134` still picks lod1 from quality alone, which is now harmless for this item.

### C2-N1, no vertex colours reach the GLBs, so `shade=` is inert (low): confirmed

- **Where:** all four packs under `public/assets/miquang/claude/`. `tools/miquang-claude-props-build.py` writes shade values to a Blender colour layer (line 1666) and exports with `export_vertex_color='ACTIVE'` (line 1711).
- **Expected:** values authored through `shade=` affect the shipped look.
- **Actual:** `C2-08` read every primitive from the GLB JSON: 0 of 50 have `COLOR_0` (street 0 of 6, food 0 of 18, kitchen 0 of 14, altar 0 of 12). `C2-10` confirmed it at runtime: 0 of 48 adapter meshes have a colour attribute and no material uses vertex colours. The 26 non-default `shade=` arguments in the build script therefore have no effect on what ships.
- **Impact:** no visible defect in itself. Every judgement in this file is of the shipped look, where darkening comes from painted tiles. The risk is a future art edit through `shade=` that silently does nothing. I did not determine why the exporter drops the layer.
- **Decision for C2 or the owner:** C2 reports that exporting the colours would change the look of every item, so they left it. Removing the dead arguments is the alternative.
- **Repro:** `node tools/miquang-claude-qa-c2.mjs`, cases `C2-08` and `C2-10`.

### Item notes, judged from C2's sheets and my stills

Readable and specific: `stove_frame` (after the `610f3c6` rebuild), `mi_quang`, `banh_bao`, `shrimp`, `pork` (the even stripes lean towards bacon), `rice_noodles`, `bowl_set`, `pot`, `firewood`, `altar_table`, `candles`, `incense` (low drops to two or three sticks), `offering_plate`, `lighter` (also shows a matchbox), `bottled_water`, `seasoning`.

Weaker: `sesame_cracker` reads as flatbread until close enough to see seeds. `herbs` reads as generic leafy greens. `charcoal` reads as dark rock and gets angular at low. `flowers` reads as sunflowers and thins out at low. `peanuts` loses most nuts at low.

None of this was seen in the game scene or under S04's lights.

## Design observations (reproduced, not defects)

- **O1, `E19`:** offering exactly `riskyAbove` (60,000) is always safe and returns the tourist's hidden maximum as the counter, so always asking 60,000 and accepting is dominant. S07 `index.js` `offer_water` branch.
- **O2, `E17`:** `REQUIRED_PURCHASES` lists firewood but not charcoal. Charcoal works end to end (`R02`, `C1-04`).
- **O3, `S04`, updated:** the rider's route changed again with S01 `fae3c41`. It is now 21 vertices over 790 m, spanning x 478 to 1250. 1 of 10 shops is within 150 m straight-line, and the worst is `fuel-east` at 409 m (about 71 s sprinting, no stamina). Straight-line lower bound. S01 reports an encounter-cadence check for this route, which I did not rerun.

## Needs integration (no claim either way)

- Ghost capture reaching `loseTeamLife` exactly once, and two players caught on the same tick (`G01`).
- Closed walls, flashlight readability, item readability in the real scene and lights (`V01`-`V03`).
- `GameAuthority.tick` refuses `dt > 0.25`, so the browser Game must substep long frames (`V04`).
- C1 data and C2 props running inside Game. Both were exercised only against S07, S08 and fixtures.
- A captured player's drops all land at the first cash site, which on the real map may be across the river.
- Replay and teardown, real network, voice, physical devices (`V05`, `V06`, `M01`, `P01`-`P03`).
