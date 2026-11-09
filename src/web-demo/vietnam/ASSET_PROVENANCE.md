# S05 asset and content provenance

2026-11-09. No asset, image, character model, voice sample, map data or library was downloaded for S05. No paid generation/provider is used.

| Element | Source and ownership | Implementation / limits |
|---|---|---|
| Bun cart, steamer, seller, scooter, plastic stools, three youths, cloth-capped prop, awning cord | New procedural geometry authored in this repository for S05 | `view.js`; boxes, low-segment spheres/cylinders, merged vertex colours. Placeholders, not a selected/final character model. |
| Preview stall, pavement, warm bulbs | New procedural preview set | `preview.js`; isolated from World. Runtime leaves S01's safe stalls and furniture in place. Warm colour is confined to the safe-stall bulbs. |
| Vendor call and small foley | New Web Audio oscillator/filter/envelope patches | `AudioEngine.streetCue`; call is a nonverbal, cadenced speech-like sketch, **not an intelligible Vietnamese recording**. Exact Vietnamese/English words are conveyed by subtitles. No third-party voice, OS voice or cloud TTS. Replace audio after owner chooses/records it. |
| Night 1 string structure and IDs | Existing reconstructed handoff `docs/unity-parity/night1-strings.json`, revised by S05 under owner Vietnam-first instruction | `night1-base.json`: all 110 keys in VI/EN. `sunja/donghyun/saja` retained solely as wire/save identifiers. Korean identities, cuisine, garments and framing are replaced. This is not verbatim parity with current Unity dialogue. |
| Four souls, street dialogue, comedy | New fictional characters/writing | Hạnh: rice-paper maker; Lộc: ferryman; Sương: seamstress; Đông: radio repairer. No real shop/person/brand is portrayed. Supernatural rules explicitly belong to this game's fiction, not an assertion about local religion or folklore. |
| Shop sign words | New deterministic combinations using generic Vietnamese food/trade words and fictional names | `signage.js`, applied by `frontages.js`. Does not display imported OSM business names; geometry and road/place map data are unchanged. Coincidental name overlap is possible for generic words; no identifying addresses/logos/contact details are generated. |
| Existing city geography / landmarks | Existing repo assets remain under their original terms | S05 does not edit or relicense them. Map © OpenStreetMap contributors, ODbL; existing Dragon Bridge model “SMS CAU RONG”, lenhnvl, CC BY 4.0. Preserve repo CREDITS and attribution UI. |

No war topics, gore, lethal combat, real religious-site scare, trademarked shop imagery or identifiable satire targets were introduced. The rowdy vignette uses conspicuously blunt cloth-covered stage props; no weapon mechanic, damage, inventory or attack input exists.
