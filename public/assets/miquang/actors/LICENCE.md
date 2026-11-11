# Actor asset licences and attribution

## Selected pursuer

**Zombiegirl W Kurniawan** and the zombie motions (Zombie Idle, Walking, Zombie Run, Zombie Scream, Zombie Headbutt, Zombie Death, Zombie Turn), downloaded from **Adobe Mixamo** (https://www.mixamo.com) with the project owner's Adobe account on 2026-11-10.

- Licence: Adobe Mixamo terms. Adobe's published FAQ allows royalty-free use of characters and animations in personal and commercial projects such as games, and does not allow redistributing them as standalone assets. Do not publish these GLBs or the source FBX on their own.
- Source FBX files stay outside the repository. Derivative files: `pursuer-high.glb`, `pursuer-low.glb`.
- Changes: merged to two skinned meshes, end bones pruned, scale set to metres, walk and run root motion removed (the game owns travel), walk played 2.2x and run 1.3x, scream trimmed to 0.55-2.35 s, a chase copy of run added, textures resized and repacked. Rebuild with `tools/miquang-actors/mixamo`.

## Original vehicle/rider geometry and motion code

`src/miquang/actors/vehicle.js`, the unbranded underbone, rider, stacked steamer, rack, cargo box, horn and fictional convoy carriage prop: original procedural artwork authored for this project. Project contributor dedicates these authored additions to CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/.

Photo reference only: https://soha.vn/chang-trai-ban-banh-bao-dao-gay-sot-voi-nhung-chia-se-dac-biet-2018081018290548.htm . No photograph, real person's likeness, brand, audio or third-party vehicle mesh is redistributed. The article text and linked steamer-on-motorbike photographs informed the general assembly, not a replica of a real person.

## Development fallback human

Player and tourist currently reuse the existing `assets/models/realism/player.glb`, unchanged. Its separate `player.licence.json` documents MakeHuman/MPFB/system assets and existing Quaternius motion as CC0. This is a development fallback, not the newly requested player model; no new selected player file was found in `glb new` or approved model-selection documents at this checkpoint. No N1/Cô Ba asset is included in this package.
