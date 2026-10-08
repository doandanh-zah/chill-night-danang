# Chill Night Danang

Co-op ghost horror in the browser, set around the Dragon Bridge (Cầu Rồng) in Da Nang at 2 a.m. during a district-wide blackout. 1–4 players, 10–20 minute rounds, PC and phone, Vietnamese and English.

## Map

Generated from a seed each round; stylized, not to scale.

- **Han river** runs north–south through the middle (120 m wide in game), with concrete embankments and railings.
- **Dragon Bridge** crosses it at the centre: the "SMS CAU RONG" model, scaled to 22% and tilted so both ends meet street level, leaving a gentle hump. The dragon rides the median; players walk on either carriageway. Its LEDs cycle colours.
- **West bank (Bạch Đằng):** riverside promenade with trees, benches and lamps, then a street, then blocks of tube houses cut by narrow alleys (hẻm).
- **East bank (Trần Hưng Đạo / An Hải):** the Cá Chép Hóa Rồng statue north of the bridge head, the Love Lock pier (Cầu Tình Yêu) with red heart lanterns south of it, then more blocks and alleys.
- Shopfronts have rolling shutters and Vietnamese signs; balconies, AC units, rooftop water tanks, tangled power lines, parked scooters, stainless street-food tables with red plastic stools.
- Most street lamps are dead or flickering; the bridge, the pier hearts and the distant districts still glow.

## Round flow

1. Everyone spawns in a west-bank alley. 45 s of quiet, then someone starts crying by the river: the ghost is awake.
2. Find the **6 altars** (street shrines, Thần Tài floor altars), three per bank, and light incense at each. Unlit altars ring a faint bell.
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

PC: WASD, mouse, Shift sprint, C crouch, F flashlight, E interact, Space hold breath, V mute, Esc menu.
Touch: left joystick, drag right side to look, on-screen buttons.
