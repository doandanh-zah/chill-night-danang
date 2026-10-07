# NOCLIP — Level 0

Co-op browser horror game set in the Backrooms (Level 0). 1–4 players, 10–20 minute rounds.

## Round flow

1. Everyone spawns together. 45 s grace period, then the lights stutter and the entity wakes up somewhere far away.
2. The level (26×26 cells of 3.6 m) is generated from a shared seed each round: corridors, open-plan rooms, pillars, doorways, dark zones with dead lights.
3. Find **6 fuses** (shared team count). Each fuse makes the entity faster and more perceptive, and kills a few more lights.
4. With all 6 fuses the EXIT door is powered: a bell rings at the door and the entity switches to **hunt mode** (always drifts toward the nearest survivor).
5. Win if at least one player escapes through EXIT. Lose if everyone is caught.

## The entity ("The Hollow")

Tall (2.6 m), thin, pitch black, glowing eyes, twitchy gait. States:

| State | Behaviour |
|---|---|
| dormant | Grace period, not in the world |
| wander | Roams; biased toward cells near survivors |
| investigate | Walks to the last heard noise, listens |
| chase | Has line of sight to a player; tracks them for 2 s after losing sight |
| search | Lost the target: sweeps nearby cells for ~12 s, then leaves for a distant area |
| grab | Saw a player enter a hiding spot, or heard them breathe inside one: opens it |
| feed | Just caught someone; stands still for a moment |

Senses: vision (range grows with flashlight on, shrinks when crouching or standing in a dark zone) and hearing (sprint footsteps, walking, item pickup, hiding spot doors, voice chat loudness, breathing while hidden).

Speeds: player walk 3.0, sprint 5.8 (limited stamina), crouch 1.5. Entity chase 4.3 + 0.13 per fuse + 0.12 per extra player.

## Hiding

Lockers and desks. Entering a spot unseen breaks the chase. When the entity comes close, hold the breath key: the breath bar drains; breathing (not holding) near it, or running out of breath (gasp), gives the spot away.

## Co-op

- Peer-to-peer through PeerJS. The host creates a room and gets a 5-character code; the host simulates the entity and the round state, clients send their own position.
- Caught players die and spectate survivors until the round ends.
- Proximity voice chat with a mute toggle. Survivors cannot hear the dead. Loud voices are noise the entity can hear.

## Controls

PC: WASD, mouse, Shift sprint, C crouch, F flashlight, E interact, Space hold breath, V mute mic, Esc menu.
Touch: left-side joystick, drag right side to look, on-screen buttons.

UI in Vietnamese and English.
