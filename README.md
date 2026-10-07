# NOCLIP — Level 0

Co-op Backrooms horror for the browser (1–4 players, PC and phone, Vietnamese/English).
Find 6 fuses, power the EXIT, and get out before the entity finds you. See [DESIGN.md](DESIGN.md).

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
| `src/level.js` | Seeded level generation, collision, line of sight, A* |
| `src/world.js` | Meshes, grid lightmap shader patch, flickering lights, props, fuses, EXIT |
| `src/characters.js` | Quaternius model loading, entity and survivor views |
| `src/monsterAI.js` | Host-only entity brain (wander / investigate / chase / search / grab / feed) |
| `src/player.js` | First-person controller, stamina, hiding, breath |
| `src/game.js` | Round state, host authority, events, spectating, jumpscare, HUD |
| `src/net.js`, `src/voice.js` | PeerJS rooms and proximity voice chat |
| `src/audio.js` | Positional SFX, reverb, synthesized ambience |
| `src/postfx.js` | VHS post-processing |
| `src/main.js` | Boot, menus, lobby, render loop |

Asset sources and licences: [CREDITS.md](CREDITS.md).
