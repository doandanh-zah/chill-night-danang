# Chill Night Danang

Co-op ghost horror for the browser around the Dragon Bridge in Da Nang (1–8 players, PC and phone, Vietnamese/English).
A 54-second opening follows friends staying in a rented house: a voice at 02:17 leads them to the river. Opening a soaked bag draws them into Thu's repeating dream; their own voices still sleep behind the locked house door. Cross the Dragon Bridge, learn who never came home and set her lantern on the river. Win to wake in daylight with a wet hairpin on the pillow; lose to wake at 02:17 and fall asleep again. See [DESIGN.md](DESIGN.md); story and sources in [docs/STORY_BIBLE.md](docs/STORY_BIBLE.md) and [docs/STORY_SOURCES.md](docs/STORY_SOURCES.md). Implementation and evidence: [Phase 0–1](docs/OPENING_PHASE_0_1.md), [Phase 2](docs/DREAM_GAMEPLAY_PHASE_2.md). Next steps for contributors: [HANDOFF.md](HANDOFF.md).
Current 1:1 OSM map and verification limits: [docs/DANANG_MAP.md](docs/DANANG_MAP.md).

## Run

```bash
npm install
npm run dev
```

Open the printed URL. To test multiplayer on one machine, open a second browser window, create a room in one and join with the code in the other.

## Build & deploy

```bash
npm run build
```

`dist/` is a static site (relative paths), deployable to Vercel, Netlify, GitHub Pages or any static host. Multiplayer uses the free public PeerJS signalling server and Google STUN; players behind strict NATs may fail to connect without a TURN server.

## Code map

| File | Role |
|---|---|
| `src/map-data.js`, `src/geography.js`, `public/assets/data/danang-map.json` | Baked ODbL city geography, projected metres and bridge transforms |
| `src/city.js` | Real road surfaces, OSM building footprints, chunked facades, quays and piers |
| `src/landmark-data.js`, `src/landmarks.js` | APEC open roof, approximate Cham museum and carp sculpture; shared landmark collision footprints |
| `src/object-placement.js`, `src/scooter.js` | Complete footprint clearance and instanced scooter geometry |
| `src/frontages.js` | OSM business names matched to nearby building frontages |
| `src/navigation.js`, `src/drops.js` | Route guidance to known objectives, minimap; water/map pickups |
| `src/opening.js`, `src/opening-scene.js`, `src/opening-timeline.js` | Opening and waking cinematics, accessible controls, isolated camera/audio/resource lifecycle |
| `src/quest.js`, `src/quest-sites.js` | Story stages, host validation, wallet/items/bike ownership, snapshots; seeded quest locations |
| `src/bike.js`, `src/quest-props.js` | Bicycle physics/collision/dismount; procedural bikes, rental rack, vending machine, ferry landing, keepsakes |
| `src/street-layout.js` | OSM crossing/signal nodes aligned with carriageways |
| `src/level.js`, `src/building-fit.js` | Seeded city/river generation, bridge deck height and solid sides, outline-accurate building collision and line of sight (4 m grid only for A*); OSM façades moved out of carriageways |
| `src/world.js` | Streets, tube houses, river, lamps and wires, props, ritual shrine, RGB grid lightmap |
| `src/dragon.js` | Dragon Bridge model loading, LED colours, fire |
| `src/sky.js`, `src/textures.js` | Night sky and skyline; procedural shutters, signs, windows |
| `src/characters.js` | Quaternius model loading, the ghost and survivor views |
| `src/monsterAI.js` | Host-only ghost brain (wander / investigate / chase / search / grab / feed) |
| `src/player.js` | First-person controller, stamina, hiding, breath |
| `src/game.js` | Round state, host authority, quest/bike events and snapshots, riding, hold actions, journal, spectating, jumpscare, HUD |
| `src/net.js`, `src/voice.js`, `src/interp.js` | PeerJS rooms, party voice chat, timestamped replay of remote poses |
| `src/audio.js` | Positional SFX, reverb, synthesized night ambience and lullaby |
| `src/postfx.js` | VHS post-processing |
| `src/main.js` | Boot, menus, lobby, render loop |

Asset sources and licences: [CREDITS.md](CREDITS.md). The Dragon Bridge model is CC BY 4.0 and must stay credited.

The bridge model in `public/assets/models/cau-rong.glb` was simplified from the 68 MB Sketchfab download (735k → 155k triangles, meshopt-compressed) and its deck height profile is stored in `BRIDGE_MODEL` in `src/config.js`.


Map validation: `npm run verify:map`. Browser and two-tab PeerJS checks are in
`tools/verify-browser.mjs`, `tools/verify-multiplayer.mjs` and `tools/verify-built.mjs` (Playwright required).
Story/quest/bike checks: `node tools/verify-quest-logic.mjs` (no browser), then with a dev server
`tools/verify-gameplay-solo.mjs` (full round walking/riding + phone touch) and
`tools/verify-gameplay-coop.mjs` (three PeerJS contexts). See [docs/B_HANDOFF.md](docs/B_HANDOFF.md).
Regenerate the checked-in database from the ignored original with
`node tools/fetch-danang.mjs --offline`; the game does not fetch OSM at runtime.
A fresh external data/model download and production deployment need owner approval.

Settings → Ambience controls continuous river/wind/drone separately from chase warnings and interactions. Repeating locator bells and the old electronic cricket chirps are removed.

M / Map opens the walking route. Pick up water for stamina or a map fragment to mark nearby hiding places for the team for 90 seconds. Each player brings 10.000đ into the team wallet; three rental racks offer 12 bicycles and three vending machines sell water for 5.000đ. Story objectives appear as clues reveal them.
