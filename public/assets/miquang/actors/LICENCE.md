# Actor asset licences and attribution

## Selected pursuer

**Ghost (3d-inktober2019)** by **rocco_caprio**.

- Source: https://sketchfab.com/3d-models/ghost-3d-inktober2019-58e1d961afb34cc2bd438526435c216b
- Author: https://sketchfab.com/rocco_caprio
- Licence: Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/
- Original downloaded/provided by the project owner on the SSD. Embedded GLB metadata identifies author, source and licence. Original: 56,081,920 bytes; SHA256 `23213d93c92fc4dd56796d91f89497964c3af0e48a0b965cf5794a7d61d323ed`.
- Derivative files: `pursuer-high.glb`, `pursuer-low.glb`.
- Changes: scale normalized to 1.85 metres; new 21-joint rig and geometric skin weights; seven newly authored in-place clips (idle, walk, run, turn, chase, capture, death); restrained glide locomotion for the robe (walk/run/chase labels are gameplay states, not a human sprint); small unintended cuff/waist cloth islands retargeted to forearm without deleting geometry; mesh decimation; textures resized/repacked; skin/clothing changed to opaque PBR to prevent transparent sorting defects. These motions were not supplied by the source creator and are not captured motion.
- Attribution must remain accessible in the released game's credits. The embedded derivative metadata and this file are supplementary; S02 must expose the credit to players.

## Original vehicle/rider geometry and motion code

`src/miquang/actors/vehicle.js`, the unbranded underbone, rider, stacked steamer, rack, cargo box, horn and fictional convoy carriage prop: original procedural artwork authored for this project. Project contributor dedicates these authored additions and the new ghost motion data to CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/. The underlying selected ghost remains CC BY 4.0.

Photo reference only: https://soha.vn/chang-trai-ban-banh-bao-dao-gay-sot-voi-nhung-chia-se-dac-biet-2018081018290548.htm . No photograph, real person's likeness, brand, audio or third-party vehicle mesh is redistributed. The article text and linked steamer-on-motorbike photographs informed the general assembly, not a replica of a real person.

## Development fallback human

Player and tourist currently reuse the existing `assets/models/realism/player.glb`, unchanged. Its separate `player.licence.json` documents MakeHuman/MPFB/system assets and existing Quaternius motion as CC0. This is a development fallback, not the newly requested player model; no new selected player file was found in `glb new` or approved model-selection documents at this checkpoint. No N1/Cô Ba asset is included in this package.

Low derivative follow-up: skin weights on the body left calf were transferred from the matching High surface (45 vertices). Geometry, UVs, materials, embedded images, bind matrices and all animation clips are unchanged; no new model or source motion was substituted.

Runtime locomotion follow-up: S06 authored suspended-pursuit key poses in `src/miquang/actors/authored-glide.js`, baked to Three AnimationClips at bundle load. Source GLBs, original idle/capture/death clips and skin/geometry are unchanged. This is original authored motion, not source-supplied mocap.
