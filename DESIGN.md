# Chill Night Danang

Co-op ghost horror in the browser, set around the Dragon Bridge (Cầu Rồng) in Da Nang at 2 a.m. during a district-wide blackout. 1–8 players, 15–25 minute target rounds, PC and phone, Vietnamese and English.

## Map

Static OpenStreetMap geography at 1:1 scale around the Dragon Bridge. Seeded
randomness still controls the blackout, quest locations, hiding places and street furniture.
See [docs/DANANG_MAP.md](docs/DANANG_MAP.md) for accuracy limits and evidence.

- **Han river:** actual curved banks, islands and piers; about 566 m across the Dragon crossing in this extract.
- **Dragon Bridge:** existing CC BY model in real metres, aligned with OSM, original deck profile and approaches joining the real road endpoints. The dragon rides the median; players walk either carriageway. LEDs still cycle colours.
- **Other bridges:** procedural Han River swing bridge about 1.2 km north and Tran Thi Ly cable-stayed bridge about 1.2 km south. They are non-walkable scenery; Nguyen Van Troi is visible beside Tran Thi Ly.
- **West bank:** Bach Dang, Tran Phu, Nguyen Van Linh, APEC open lattice roof on its OSM outline and an approximate U-shaped Cham museum.
- **East bank:** Tran Hung Dao / Vo Van Kiet, actual buildings, carp statue and Love pier north of the Dragon's head.
- **Streets:** separate roads and sidewalks, lane markings, OSM crossing stripes and signal locations, street-name signs, awnings and balconies, planted riverfront, quays and railings. Houses use OSM footprints, with estimated heights wherever tags are missing and procedural facade decoration.
- **Playable bounds:** 1,600 × 1,200 m, with the rest visible as scenery. Ghost/objectives stay on the reachable component; the story starts on the west bank, crosses to an east-bank landing and returns west.
- **Mood:** district blackout at 2 a.m.; most local street lamps dark or flickering, bridge LEDs and pier hearts glowing. Distant city windows use simplified emissive surfaces.

## Story: "Chuyến đò cuối" (The last ferry)

Fiction inspired by documented Vietnamese folk belief; characters, the 1998 drowning,
the ferry landing and the roadside shrine are invented. Full bible, quest graph and
sources: [docs/STORY_BIBLE.md](docs/STORY_BIBLE.md), [docs/STORY_SOURCES.md](docs/STORY_SOURCES.md).

Ghost Festival night, 02:17: friends sleeping in rented house 17 hear a voice from
the river. They find a wet bag; opening it turns out the lights and draws them
into Thu's repeating dream. Their own voices still sleep behind the locked door.
Thu, 17, never came ashore from the last ferry in 1998. Help her find the way home
so everyone can wake. Cinematics are temporarily disabled; start directly outside
the house and show the two waking outcomes as result text.
## Round flow

| Stage (`game.quest.stage`) | What players do | Why |
|---|---|---|
| `arrive` | Leave house 17, reach the riverside bag, hold E | Ticket, hairpin, blackout; 30-second grace starts when the bag opens |
| `home` | Return to house 17, hold E to try the door | Locked from inside; the group hears its own voices |
| `bike` | Use brought cash to rent a bike, or walk | Three racks/12 bikes; three water machines; old landing on the east bank |
| `search` | Search the landing for the torn ledger and brass key | Reveals the first house, not the lantern |
| `interiors` | Unlock 2–4 seeded OSM houses in sequence; search different rooms for 3–6 evidence pieces per house | Each completed house reveals the next key; budget grows with roster difficulty |
| `assemble` | Reconstruct bell → departure → sinking at the last house's desk using journal clues | Wrong order rings loudly; correct order yields the lantern |
| `vigil` | Hold separate bell cords simultaneously for 12 continuous seconds | Requires different living players; solo/survivor fallback needs one cord |
| `shrine` | The hairpin carrier lays it on her mother's roadside shrine (west bank) | Return the keepsake |
| `call` | The lantern carrier holds E for 4 s: incense, lantern lit, calling "Thu" | Calling a name at night is taboo because the dead hear it: she hunts everyone |
| `release` | Carry the lit lantern to the river edge, hold E to release it | She follows the light home |
| `dawn` | Power returns; result text says everyone wakes at 06:12 | A wet hairpin remains on the pillow. If all are caught first, wake at 02:17 and sleep again |

Guidance only points at what the group knows: the bag first, then house 17, racks/landing,
the containers, house investigation, shrine after the bell-cord vigil, river after the ritual.
J / Journal keeps every clue for the whole group. Threat (ghost speed, hearing, lamps
failing) rises with the stage, 0–6, like the old incense count did.

## Money, items and bikes

- Team wallet held by the host: 10.000đ per player, plus 10.000đ in a landing
  container. No street cash drops. Each of three water machines sells one serving
  for 5.000đ. Rental 10.000đ; return to any rack with space for 5.000đ back.
  These are game balance prices and fictional rental racks.
- Hairpin and lantern have one carrier each; a carrier caught by the ghost or
  disconnecting drops them where they were, still lit if lit. Anyone can pick them up.
- Bikes: three racks with four bikes each (12 total). Paying unlocks one and seats the payer; unlocked bikes can be
  ridden by anyone. W/joystick-up pedal, Shift/full stick pedal hard (stamina), S brake
  and walk back, A/D steer, E get off (a safe standing spot is required) or return at the
  rack. Two-wheel collision against buildings/water/props, bridge slopes from `heightAt`,
  crash stop on hard impacts. Bikes are noisy and lit; she glides at 6.3 m/s after riders
  (cruise 6.4, hard pedalling 8.2). Riding is optional: the round can be walked.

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

Encounter director (host): if nobody has been within 32 m of her and she is not chasing, she re-forms 28–50 m from a random survivor after 48 s at the start, shrinking to 16 s in the last stages and 12 s during the final hunt. She prefers a spot out of everyone's sight and ahead of where they are heading; in open ground, behind them in the dark. Then she investigates their position with a moan. Clients snap to the new spot. Riding away no longer leaves her a kilometre behind.

The white figure at the edge of vision (local apparition) plays a sting when it appears: a close breath, a low thump, and a slowed wail and screech from where it stands. The heartbeat answers.

Senses: vision (further with your flashlight on, shorter when crouching or in a dark cell; the river does not block sight) and hearing (sprinting, walking, lighting incense, hiding spot doors, voice chat loudness, breathing while hidden). She drifts through furniture but not buildings or water.

## Hiding

Wooden wardrobes (tủ gỗ) against shopfronts, and stainless tables at street-food spots. Enter unseen to break a chase; hold your breath when she comes close.

## Co-op

Peer-to-peer through PeerJS with a 5-character room code; the host simulates the ghost and the round. Caught players die and spectate. Party voice chat with mute at a constant, normal level (no distance fade); caught players keep talking to the whole group while they spectate.

## Controls

PC: WASD, mouse, Shift sprint, C crouch, F flashlight, E interact (hold for bag/search/ritual/release), Space hold breath, V mute, M map, J journal, Esc menu. On a bike: W pedal, Shift hard, S brake, A/D steer, E get off/return.
Touch: left joystick (on a bike: up pedal, down brake, sideways steer; full push pedals hard), drag right side to look, on-screen buttons; hold E for hold actions; Map and Journal buttons top-left.

## Audio

Quiet continuous river, wind and low drone have their own Ambience setting (default 60%). Chase warnings, heartbeat, ghost sounds and interaction feedback follow the main volume. High-frequency synthetic cricket tones and repeating altar/exit bells have been removed. Ambience resumes when starting another round.

## Pickups

Seeded pickups on reachable streets: water and paper tourist maps. One map is
near spawn. E / interact picks up an item and uses it immediately. Water refills the
recipient's stamina; a paper map shows hiding places within 150 m for the whole team for
90 seconds (no story secrets). Host validates range, visibility and living/unhidden,
on-foot state, consumes each drop once and synchronises collection/timer.

Enterable houses retain real OSM footprints; the rooms, doors and story addresses are fictional. See STORY_BIBLE section 4 for scaling, shared C/F contracts and timing validation limits.
