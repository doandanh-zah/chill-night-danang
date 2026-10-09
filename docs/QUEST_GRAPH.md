# B — Quest graph / integration contract

09/10/2026 · `codex/interiors-quests` · schema `gameplay-3-interiors`.

```mermaid
flowchart TD
  arrive[Arrive: wet bag / hairpin] --> bike[Optional cash + bikes / cross bridge]
  bike --> search[Landing: torn ledger + brass key]
  search --> door[Unlock current OSM house]
  door --> rooms[Search 3–6 pieces across three dark rooms]
  rooms --> more{More seeded houses?}
  more -->|Yes: next key + address| door
  more -->|No: 2–4 houses complete| assemble[Last desk: order bell / departure / sinking]
  assemble -->|Wrong order: loud bell| assemble
  assemble -->|Correct: lantern found| vigil[Distinct survivors / distinct cords / 12 continuous seconds]
  vigil -->|Release, stale lease, death or departure: reset| vigil
  vigil --> shrine[Return hairpin to mother's shrine]
  shrine --> call[Lantern carrier calls Thu: hunt starts]
  call --> release[Carry burning lantern to river]
  release --> dawn[Power returns / survivors escape]
```

## C: real footprints / reserved entrances

`level.interiors` is deterministic from the level seed and static OSM data. Each
entry exports `id`, `osmId`, `footprint` (unmodified OSM polygon), `bounds`,
`door:{x,z,nx,nz,ux,uz,width,outside,inside,edge}`, `rooms`, `walls`, `searches`,
`pads`, and `desk`. Doors are 2.4 m wide, opened by the physical brass-key carrier at the entrance.

C must skip ordinary building/facade generation for selected `osmId`s and keep
at least the aperture plus the 4 m outside approach free of shutters, planters,
railings, steps, scooters and decorative collision. Use `door.nx/nz` for the
outward normal. B owns the selected house shell, ceiling, room walls, cabinets,
cords and door panels. Existing city chunks are filtered in QuestProps as a
compatibility bridge until C skips these IDs at source; no C files are modified.
B owns collision and AI/nav connectivity. The next key is carried by the last searcher; a pre-positioned teammate cannot unlock with it remotely. Keys drop on death/disconnect and are recoverable. Do not add another solid box over a
selected footprint. Neighbouring houses and nonselected city geometry remain.

The footprint is real; entrance placement, room plan, story addresses and ceiling
height are fictional. There are no invented claims about actual residents.
One floor; three rooms per house, each with a wardrobe and dark circulation.
Bikes remain outside even after unlocking. The ghost uses the same doorway and
partition collision, and may enter an unlocked house.

## F: difficulty / protocol

`QuestState(level,{playerCount,difficultyFactor})` accepts F's function directly.
Game supplies the initial roster count. When `config.js` exports
`difficultyFactor`, it is used automatically; the standalone B branch uses the
same current F contract as fallback: `1 + 0.08 * (count - 1)`.

Evidence per house: `min(6, 3 + ceil((factor - 1) * 6))`. Initial roster freezes
the evidence budget. With F's 8-player integration this gives 3/4/4/5/5/6/6/6
pieces for 1…8 players. B's base main supports four players; this PR does not
change lobby capacity. Snapshots carry the budget, unlocked IDs, evidence IDs,
current house, carried/dropped key and vigil progress. Missing events repair doors too.

Concurrent cords require `min(initialRoster, livingSurvivors, 4)` distinct actors
on distinct pads. Each actor sends a short lease while holding E; the host checks
alive, on foot, unhidden, range and line of sight each tick. Leases expire after
0.65 simulated seconds. A release or quorum change resets progress; 12 seconds
must then be held again. One survivor can finish without dead teammates. No
client-provided duration is trusted for this cooperation gate.

Use schema **`gameplay-3-interiors`** after merging F's `gameplay-2`; resolve the
single config version conflict to this value. Peers with old schemas are rejected.

## A/E: state and integration

New stages: `interiors` (threat 3), `assemble` (4), `vigil` (4); shrine now 4 and
call 5. Existing `arrive/bike/search/release/dawn` IDs and final hunt remain.
New audio hooks follow the existing `questCue` contract:
`unlock`, `roomSearch`, `assemble`, `wrongOrder`, `vigil`.
`vigilProgress` is synchronization only and produces no repeating audio/feed.

The family am, carried hairpin/lantern, bike wallet, death/disconnect drops,
`collectFuse(0)` at call and `setPower(true)` at dawn retain their contracts.
