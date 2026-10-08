# Chill Night Danang

Co-op ghost horror in the browser, set around the Dragon Bridge (Cầu Rồng) in Da Nang at 2 a.m. during a district-wide blackout. 1–4 players, 10–20 minute rounds, PC and phone, Vietnamese and English.

## Map

Static OpenStreetMap geography at 1:1 scale around the Dragon Bridge. Seeded
randomness still controls the blackout, altars, hiding places and street furniture.
See [docs/DANANG_MAP.md](docs/DANANG_MAP.md) for accuracy limits and evidence.

- **Han river:** actual curved banks, islands and piers; about 566 m across the Dragon crossing in this extract.
- **Dragon Bridge:** existing CC BY model in real metres, aligned with OSM, original deck profile and approaches joining the real road endpoints. The dragon rides the median; players walk either carriageway. LEDs still cycle colours.
- **Other bridges:** procedural Han River swing bridge about 1.2 km north and Tran Thi Ly cable-stayed bridge about 1.2 km south. They are non-walkable scenery; Nguyen Van Troi is visible beside Tran Thi Ly.
- **West bank:** Bach Dang, Tran Phu, Nguyen Van Linh, APEC open lattice roof on its OSM outline and an approximate U-shaped Cham museum.
- **East bank:** Tran Hung Dao / Vo Van Kiet, actual buildings, carp statue and Love pier north of the Dragon's head.
- **Streets:** separate roads and sidewalks, lane markings, OSM crossing stripes and signal locations, street-name signs, awnings and balconies, planted riverfront, quays and railings. Houses use OSM footprints, with estimated heights wherever tags are missing and procedural facade decoration.
- **Playable bounds:** 1,600 × 1,200 m, with the rest visible as scenery. Ghost/objectives stay on the reachable component; six altars split three per bank.
- **Mood:** district blackout at 2 a.m.; most local street lamps dark or flickering, bridge LEDs and pier hearts glowing. Distant city windows use simplified emissive surfaces.

## Round flow

1. Everyone spawns in a west-bank alley. 45 s of quiet, then someone starts crying by the river: the ghost is awake.
2. Find the **6 altars** (street shrines, Thần Tài floor altars), three per bank, and light incense at each. HUD points along a walkable route to the nearest unlit altar; M / Map shows that route. The first altar is a short walk from spawn. A quiet bell confirms lighting incense; altars and the exit do not repeat locator bells.
3. Each stick lit makes her faster and more perceptive and kills more street lamps.
4. With all six lit the **Dragon turns blood red and breathes fire**, and she hunts: always drifting toward the nearest survivor.
5. Escape by reaching the **Dragon's head** at the east end of the bridge. Win if at least one player escapes; lose if everyone is caught.

## The ghost (ma nữ áo trắng)

White áo dài, long black hair hanging over her face, floating rather than walking, head tilted, sudden twitches. Lamps flicker around her and a hummed lullaby carries from where she is. Jumpscare: she rushes in and the hair parts to show her face.

| State | Behaviour |
|---|---|
| dormant | Grace period |
| wander | Roams; biased toward cells near survivors |
| investigate | Goes to the last heard noise, listens |
| chase | Line of sight to a player; tracks them for 2 s after losing sight |
| search | Lost the target: sweeps nearby cells, then leaves for a distant area |
| grab | Saw a player hide, or heard them breathing inside a hiding spot |
| feed | Just caught someone |

Senses: vision (further with your flashlight on, shorter when crouching or in a dark cell; the river does not block sight) and hearing (sprinting, walking, lighting incense, hiding spot doors, voice chat loudness, breathing while hidden). She drifts through furniture but not buildings or water.

## Hiding

Wooden wardrobes (tủ gỗ) against shopfronts, and stainless tables at street-food spots. Enter unseen to break a chase; hold your breath when she comes close.

## Co-op

Peer-to-peer through PeerJS with a 5-character room code; the host simulates the ghost and the round. Caught players die and spectate. Proximity voice chat with mute; survivors cannot hear the dead.

## Controls

PC: WASD, mouse, Shift sprint, C crouch, F flashlight, E interact, Space hold breath, V mute, M map, Esc menu.
Touch: left joystick, drag right side to look, on-screen buttons.

## Audio

Quiet continuous river, wind and low drone have their own Ambience setting (default 60%). Chase warnings, heartbeat, ghost sounds and interaction feedback follow the main volume. High-frequency synthetic cricket tones and repeating altar/exit bells have been removed. Ambience resumes when starting another round.

## Pickups

17 seeded pickups on reachable streets (12 water bottles, 5 map fragments in the verified seeds). One map is near spawn. E / interact picks up an item and uses it immediately. Water refills the recipient's sprint stamina and clears exhaustion. A map marks all six altars for the whole team for 90 seconds. The nearest-objective guidance remains available when the map expires. Host validates range, visibility and living/unhidden state, consumes each drop once and synchronises collection/timer. No inventory or respawn.
