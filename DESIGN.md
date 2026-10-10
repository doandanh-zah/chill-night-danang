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

Ghost Festival night (Rằm tháng Bảy), 2 a.m., blackout. The group's phones die at
once and every street bends back to the river ("ma đưa lối"). The ghost is Thu, 17,
who took the last cross-river ferry in 1998 and "never came ashore"; nobody has
called her name since her mother died.

## Round flow

| Stage (`game.quest.stage`) | What players do | Why |
|---|---|---|
| `arrive` | Hold E on a soaked bag near spawn | 1998 ferry ticket, note to her mother, silver hairpin (carried by the opener) |
| `bike` | Pick up dropped cash, shake the vending machine (loud), pay 10.000đ into the rental box, ride | Phones are dead, so cash only; the landing is on the east bank, ~600–900 m by route over the Dragon Bridge |
| `search` | Search the landing for the torn ledger and brass key | Reveals the first house, not the lantern |
| `interiors` | Unlock 2–4 seeded OSM houses in sequence; search different rooms for 3–6 evidence pieces per house | Each completed house reveals the next key; budget grows with roster difficulty |
| `assemble` | Reconstruct bell → departure → sinking at the last house's desk using journal clues | Wrong order rings loudly; correct order yields the lantern |
| `vigil` | Hold separate bell cords simultaneously for 12 continuous seconds | Requires different living players; solo/survivor fallback needs one cord |
| `shrine` | The hairpin carrier lays it on her mother's roadside shrine (west bank) | Return the keepsake |
| `call` | The lantern carrier holds E for 4 s: incense, lantern lit, calling "Thu" | Calling a name at night is taboo because the dead hear it: she hunts everyone |
| `release` | Carry the lit lantern to the river edge, hold E to release it | She follows the light home |
| `dawn` | Power returns, the Dragon lights up and breathes fire; survivors go home (win) | Everyone caught before that loses |

Guidance only points at what the group knows: the bag first, then machine/rack/landing,
the containers, the shrine once the ledger is read, river edges after the ritual.
J / Journal keeps every clue for the whole group. Threat (ghost speed, hearing, lamps
failing) rises with the stage, 0–6, like the old incense count did.

## Money, items and bikes

- Team wallet held by the host. Seeded: 20.000đ at the machine, 10.000đ from shaking it,
  10.000đ at the landing, loose 5.000đ notes on both banks. Rental 10.000đ, returning a
  bike to the rack refunds 5.000đ. Prices are game balance, not real fares; the rack is
  a fictional repair-shop honesty box, not the city's public bike system.
- Hairpin and lantern have one carrier each; a carrier caught by the ghost or
  disconnecting drops them where they were, still lit if lit. Anyone can pick them up.
- Bikes: 4 at the rack. Paying unlocks one and seats the payer; unlocked bikes can be
  ridden by anyone. W/joystick-up pedal, Shift/full stick pedal hard (stamina), S brake
  and walk back, A/D steer, E get off (a safe standing spot is required) or return at the
  rack. Two-wheel collision against buildings/water/props, bridge slopes from `heightAt`,
  crash stop on hard impacts. Bikes are noisy and lit; she glides at 6.3 m/s after riders
  (cruise 6.4, hard pedalling 8.2). Riding is optional: the round can be walked.

## The ghost (ma nữ áo trắng)

White áo dài, long black hair hanging over her face, floating rather than walking, head tilted, sudden twitches. Lamps flicker around her and recorded female sobbing carries from where she is. Jumpscare: she rushes in and the hair parts to show her face.

| State | Behaviour |
|---|---|
| dormant | Grace period |
| wander | Roams; biased toward cells near survivors |
| investigate | Goes to the last heard noise, listens |
| alert | Detects a survivor; gives a 1.6 s warning before moving into the chase |
| chase | Tracks for 2.6 s after losing sight; at most 22 s (18 s in the final hunt) |
| search | Lost the target: sweeps nearby cells, then leaves for a distant area |
| grab | Saw a player hide, or heard them breathing inside a hiding spot |
| feed | Just caught someone |
| retreat | Leaves the encounter; no sight/noise reacquisition or director warp during recovery |

Encounter director (host): if nobody has been within 32 m of her and she is not chasing, she re-forms 28–50 m from a random survivor after 48 s at the start, shrinking with threat and party difficulty but never below 30 s (18 s in the final hunt). After a chase or catch she retreats for 50 s divided by party difficulty, at least 32 s; the final hunt uses 24 s, at least 18 s. She prefers a spot out of everyone's sight and ahead of where they are heading; in open ground, behind them in the dark. Then she investigates their position with a moan. Clients snap to the new spot. Riding away no longer leaves her a kilometre behind.

The white figure at the edge of vision (local apparition) plays a sting when it appears: a close breath, a low thump, and a slowed wail and screech from where it stands. The heartbeat answers.

Senses: vision (further with your flashlight on, shorter when crouching or in a dark cell; the river does not block sight) and hearing (sprinting, walking, lighting incense, hiding spot doors, voice chat loudness, breathing while hidden). She drifts through furniture but not buildings or water.

## Hiding

Wooden wardrobes (tủ gỗ) against shopfronts, and stainless tables at street-food spots. Enter unseen to break a chase; hold your breath when she comes close.

## Co-op

Peer-to-peer through PeerJS with a 5-character room code; the host simulates the ghost and the round. Caught players die and spectate through a living teammate’s eyes, including their lamp and hiding view. Q/click/tap or the Next teammate button cycles survivors. Disconnected/dead targets are skipped. Start/ready/go packets carry a unique round ID, and returning to the lobby cancels the previous round’s loading and timers. Proximity voice chat with mute; survivors cannot hear the dead.

## Controls

PC: WASD, mouse, Shift sprint, C crouch, F flashlight, E interact (hold for bag/search/ritual/release), Space hold breath, V mute, M map, J journal, Esc menu. On a bike: W pedal, Shift hard, S brake, A/D steer, E get off/return.
Touch: left joystick (on a bike: up pedal, down brake, sideways steer; full push pedals hard), drag right side to look, on-screen buttons; hold E for hold actions; Map and Journal buttons top-left.

## Audio

Quiet continuous river, wind and low drone have their own Ambience setting (default 60%). Chase warnings, heartbeat, ghost sounds and interaction feedback follow the main volume. A sharp female cackle with an answering ghost laugh and a low string-and-pulse score start for the detected player during the warning/chase, or while the ghost investigates their hiding spot; both fade out when pursuit ends, on death or round exit. Heartbeat tempo follows fear with `90 + 110 × fear` BPM (up to 200); peak beat gain is 1.0, with the second thump 120 ms later. High-frequency synthetic cricket tones and repeating altar/exit bells have been removed. Ambience resumes when starting another round.

## Pickups

Seeded pickups on reachable streets: water, paper tourist maps and cash. One map is
near spawn. E / interact picks up an item and uses it immediately. Water refills the
recipient's stamina; a paper map shows hiding places within 150 m for the whole team for
90 seconds (no story secrets). Cash goes to the team wallet; picking up street money is
noisy (folk taboo, see the bible). Host validates range, visibility and living/unhidden,
on-foot state, consumes each drop once and synchronises collection/timer.

Enterable houses retain real OSM footprints; the rooms, doors and story addresses are fictional. See STORY_BIBLE section 4 for scaling, shared C/F contracts and timing validation limits.

The chase soundtrack is an original low bowed-string score with a dark pulse under recorded breathing. It begins during the detection warning for the targeted player, fades out when she stops targeting them, and obeys master volume independently of ambience. No new audio asset download.
