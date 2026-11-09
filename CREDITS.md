# Credits

## Map database (ODbL 1.0)

**© OpenStreetMap contributors.** Street centre lines, building footprints, river
and island outlines, parks, piers, crossing/signal nodes, business names and landmark coordinates come from
[OpenStreetMap](https://www.openstreetmap.org/copyright), under the
[Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

The adapted database is freely available at
[`public/assets/data/danang-map.json`](public/assets/data/danang-map.json)
and at `assets/data/danang-map.json` on any deployment. It remains ODbL 1.0.
Changes: filtered tags, projected latitude/longitude into local metre coordinates,
rounded coordinates to 0.1 m, assembled multipolygon outer and inner rings,
and supplied estimated widths for roads without width/lanes tags. Untagged building
heights and facade decoration are procedural estimates in the renderer.

The derived street/block layout is also freely available at
[`public/assets/data/danang-streets.json`](public/assets/data/danang-streets.json)
(deployment: `assets/data/danang-streets.json`), under ODbL 1.0. It joins street
surfaces, trims mapped buildings to reserve sidewalks, and adds explicitly
procedural perimeter terraces where building coverage is missing. These houses
are gameplay scenery, not surveyed addresses. The offline bake uses
[Javascript Clipper](https://github.com/junmer/clipper-lib) (Boost Software License).

Source extract: [OSM API bbox](https://api.openstreetmap.org/api/0.6/map?bbox=108.216,16.044,108.241,16.077)
plus [complete Hàn river relation 1891359](https://www.openstreetmap.org/relation/1891359).
Downloaded 2026-10-08 with the owner's permission. Original XML/JSON stays in
ignored `raw/`; the conversion scripts are in `tools/`.

## Attribution required (CC BY 4.0)

- **"SMS CAU RONG"** (the Dragon Bridge model) by **lenhnvl**, https://sketchfab.com/3d-models/sms-cau-rong-980807efbf974fab966428e3fa1597e7, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: geometry simplified and compressed, materials replaced, centimetres converted to metres at 1:1 scale, aligned to the OSM crossing, translated to the game's street elevation.

## CC0 1.0 (public domain)

Attribution is not required but given gladly.

| Asset | Author | Source | Used for |
|---|---|---|---|
| Road 012 A | ambientCG | https://ambientcg.com/view?id=Road012A | Asphalt streets |
| Paving Stones 128 | ambientCG | https://ambientcg.com/view?id=PavingStones128 | Riverside promenade, pier |
| Painted Plaster 006 | ambientCG | https://ambientcg.com/view?id=PaintedPlaster006 | Tube-house walls |
| Concrete 034 | ambientCG | https://ambientcg.com/view?id=Concrete034 | Alleys, embankments, bridge concrete |
| Corrugated Steel 005 | ambientCG | https://ambientcg.com/view?id=CorrugatedSteel005 | Metal details |
| Impact Sounds | Kenney | https://kenney.nl/assets/impact-sounds | Footsteps, metal hits, temple bell |
| RPG Audio | Kenney | https://kenney.nl/assets/rpg-audio | Wardrobe latch, creaks, doors |
| Interface Sounds | Kenney | https://kenney.nl/assets/interface-sounds | UI clicks, pickups, glitches |
| 80 CC0 creature SFX | rubberduck | https://opengameart.org/content/80-cc0-creature-sfx | Distant howls, dog barks, night sounds |
| Ghost Monster Voice Moaning & Growling | qubodup | https://opengameart.org/content/ghost-monster-voice-moaning-growling | Ghost moans |
| Female High-pitched scream SFX | WuxiaScrub | https://opengameart.org/node/131040 | Jumpscare screams |
| Scary High-pitched Ghost | Fupi | https://opengameart.org/content/scary-high-pitched-ghost | Ghost shriek |
| crying woman.wav | AlucardsBride | https://freesound.org/people/AlucardsBride/sounds/172738/ | CC0: recorded female sobbing, riverside/positional crying; public HQ preview normalized, filtered and converted to mono MP3 |
| Evil Cackle Laugh 2 | AuraVoice / Nocturnal_Vanguard | https://opengameart.org/content/evil-cackle-laugh-2 | CC0: main female chase cackle, layered with uneven reflections and a quiet double |
| Ghostly Cackle Laugh 1 | AuraVoice / Nocturnal_Vanguard | https://opengameart.org/content/ghostly-cackle-laugh-1 | CC0: quieter answering female ghost laughter layered behind Evil Cackle Laugh 2 |
| Animated Human | Quaternius | https://opengameart.org/content/animated-human-low-poly | Original CC0 motion source, retargeted to the MPFB player and apparition used by the Night 1 demo |

Libraries: [three.js](https://threejs.org) (MIT), [PeerJS](https://peerjs.com) (MIT), [Vite](https://vite.dev) (MIT).
Font: [VT323](https://fonts.google.com/specimen/VT323) (OFL), loaded from Google Fonts.

The three occasional exploration pieces are original compositions and synthesized soft keys/pads in `src/ambient-music.js`. No third-party music or Minecraft recording/melody is used.

River, wind, distant motorbikes, the dragon's fire, heartbeat and low string/pulse chase score are synthesized at runtime with the Web Audio API. Positional/riverside crying uses the credited female sobbing recording at natural pitch. Chase laughter layers credited female cackles with uneven reflections and a quiet detuned shadow; the main performance retains its source pitch. Both have spaced phrases. No animal/monster vocal layers or generated voices. Event scream and ritual APIs also edit shipped recordings. These are fictional sound design, not recorded liturgy. Source files, hashes and preparation: [docs/GHOST_VOICES.md](docs/GHOST_VOICES.md) and `scripts/prepare-female-ghost-voices.py`. Business signboards (names from OSM), shutters, window grilles and other street textures are drawn procedurally.

APEC pavilion, Cham museum, Han/Tran Thi Ly bridges and the carp sculpture are procedural approximations created in code. Architectural references (viewed only, not copied into assets) are linked in [docs/DANANG_MAP.md](docs/DANANG_MAP.md).


Group A added procedural roadside am, domestic Thần Tài–Ông Địa cabinet and a
fictional single-bay miếu model (the larger hall is staged, not placed live).
Roof/frame/ceramics/offerings/wear and local apparition geometry are generated
in code. Architecture references were read only; no new image/model/audio/data
was downloaded. Source distinctions and links: [docs/A_SHRINES.md](docs/A_SHRINES.md).

Lighting/torch pass (09/10/2026) changed only code constants, the night grade and
the torch beam shader; no asset was added. Replacement survivor models are proposed
in [docs/CHARACTER_MODELS.md](docs/CHARACTER_MODELS.md) and **not downloaded**.
Note: Quaternius now publishes its own Quaternius Asset License v1.0 (no
redistribution of the assets); check the licence inside any new Quaternius
download before committing it. The Animated Human above was obtained as CC0
from OpenGameArt.

## Realism props (2026-10-14)

- Small Plastic Torch — Abiyyu Panggalih (Abiyyu_xyz), https://polyhaven.com/a/small_plastic_torch; CC0 1.0. Converted to GLB, resized for gameplay, materials adapted to the game lighting.
- Wooden Crate 01 — James Ray Cock, https://polyhaven.com/a/wooden_crate_01; CC0 1.0. Converted to GLB, resized for gameplay, materials adapted to the game lighting.
- Brass Pot 01 — Rico Cilliers, https://polyhaven.com/a/brass_pot_01; CC0 1.0. Converted to GLB, resized for gameplay, materials adapted to the game lighting.

Bottle, folded illustrative map, fictional prop banknotes, canvas bag details, ticket and floral hair clip are authored geometry and canvas graphics. They do not reproduce real banknotes or commercial labels.

## MPFB characters (2026-10-17)

Player and female apparition use MakeHuman/MPFB human mesh and CC0 system assets: Asian skin presets, eyes, eyebrows, short/long hair, casual clothing and shoes. Sources: [MPFB](https://github.com/makehumancommunity/mpfb2), [system assets and CC0 manifest](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), [eyes](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data/eyes). MPFB is a build tool; its executable/add-on code is not distributed in the game.

Changes: adult phenotypes generated in Blender, morphs baked, five existing Quaternius motions retargeted, WebGL alpha modes corrected, opaque colour maps compressed to JPEG; runtime hand grips and ghost colouring. The ghost's white outfit and animated robe panels are an artistic interpretation, not a scanned áo dài. See per-model licence and SHA256 files in `public/assets/models/realism/`.

The earlier female-voice and ambient-composition credits above describe retained assets/source. Night 1 currently uses its reviewed ambience and nonverbal street-event sound design; the earlier sparse music/chase and recorded female-voice hooks are deferred, rather than silently mixed into the new story.
