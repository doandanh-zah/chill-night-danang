# Chill Night Danang

Co-op ghost horror for the browser around the Dragon Bridge in Da Nang (1–4 players, PC and phone, Vietnamese/English).
Light incense at 6 altars, wake the Dragon, and reach its head before the woman in white finds you. See [DESIGN.md](DESIGN.md). Next steps for contributors: [HANDOFF.md](HANDOFF.md).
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
| `src/navigation.js`, `src/drops.js` | Route guidance/minimap and water/map pickups |
| `src/street-layout.js` | OSM crossing/signal nodes aligned with carriageways |
| `src/level.js` | Seeded city/river generation, bridge placement and deck height, collision, line of sight, A* |
| `src/world.js` | Streets, tube houses, river, lamps and wires, props, altars, RGB grid lightmap |
| `src/dragon.js` | Dragon Bridge model loading, LED colours, fire |
| `src/sky.js`, `src/textures.js` | Night sky and skyline; procedural shutters, signs, windows |
| `src/characters.js` | Quaternius model loading, the ghost and survivor views |
| `src/monsterAI.js` | Host-only ghost brain (wander / investigate / chase / search / grab / feed) |
| `src/player.js` | First-person controller, stamina, hiding, breath |
| `src/game.js` | Round state, host authority, events, spectating, jumpscare, HUD |
| `src/net.js`, `src/voice.js` | PeerJS rooms and proximity voice chat |
| `src/audio.js` | Positional SFX, reverb, synthesized night ambience and lullaby |
| `src/postfx.js` | VHS post-processing |
| `src/main.js` | Boot, menus, lobby, render loop |

Asset sources and licences: [CREDITS.md](CREDITS.md). The Dragon Bridge model is CC BY 4.0 and must stay credited.

The bridge model in `public/assets/models/cau-rong.glb` was simplified from the 68 MB Sketchfab download (735k → 155k triangles, meshopt-compressed) and its deck height profile is stored in `BRIDGE_MODEL` in `src/config.js`.


Map validation: `npm run verify:map`. Browser and two-tab PeerJS checks are in
`tools/verify-browser.mjs`, `tools/verify-multiplayer.mjs` and `tools/verify-built.mjs` (Playwright required).
Regenerate the checked-in database from the ignored original with
`node tools/fetch-danang.mjs --offline`; the game does not fetch OSM at runtime.
A fresh external data/model download and production deployment need owner approval.

Settings → Ambience controls continuous river/wind/drone separately from chase warnings and interactions. Repeating locator bells and the old electronic cricket chirps are removed.

M / Map opens the walking route. Pick up water for stamina or a map fragment to mark all altars for the team for 90 seconds. The first altar and a starter map are close to spawn.
