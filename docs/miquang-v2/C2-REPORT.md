# C2 report: finished item props

Source checkpoint: `a1a45c2bd471c2d0f8e0efa67c32e5afdfcd73f1`. Art head: `439cb984a88815e5cb4ce602cf579779a339ae34` (includes the C3 fixes below). PR: https://github.com/doandanh-zah/chill-night-danang/pull/42

This stream delivers item art and its adapter. It does not touch `Game`, `main`, world code or any Codex-owned file. Nothing here means the full game is integrated.

## Done

- 21 contract items plus the non-contract `cash_drop`, each with lod0 and lod1. All are original geometry and textures, authored from code in Blender 4.5.7.
- Adapter, four lazily loaded GLB packs, shared atlases per pack, manifest, provenance, contact sheets and an automated verifier.

## Exports (`src/miquang/claude/props/index.js`)

| Export | Purpose |
|---|---|
| `loadPropAssets({baseUrl,onProgress,packs,loader})` | Resolves to the shared library. `packs` defaults to all of `street`, `food`, `kitchen`, `altar`. `onProgress` receives `{pack,loaded,total,fraction}`. |
| `createItemVisual({itemId,assets,quality})` | Returns `{root,dispose}`. `quality: 'low'` uses lod1; `'medium'`, `'high'` or anything else uses lod0. Throws on an unknown id or a pack that is not loaded. |
| `PACK_ITEMS`, `PROP_VISUAL_IDS`, `EXTRA_VISUAL_IDS`, `defaultPropBaseUrl()` | Metadata. `EXTRA_VISUAL_IDS` is `['cash_drop']`. It is not a contract item id. |

Library extras: `assets.loadPack(name)`, `assets.hasItem(id)`, `assets.packOf(id)`, `assets.createItemVisual`, `assets.dispose()`.

`root` is a `THREE.Group` in metres with Y up, origin at the foot and front towards +Z. `root.userData` holds `{itemId,quality,nodes,interaction}`. `interaction` holds `{size,center,min,max,radius,promptHeight}`, computed from lod0 geometry so it does not change between qualities. `nodes.lid` on `pot` is a separate group that can be hidden or moved.

Instance `dispose()` only detaches that instance. Geometry, materials and textures belong to the library until `assets.dispose()`, which should run once at teardown after instances are gone.

## Integration calls

```js
import { loadPropAssets, createItemVisual } from './miquang/claude/props/index.js';
const assets = await loadPropAssets({ onProgress: ({ fraction }) => setBar(fraction) });
const view = createRitualView({ scene, assets, quality, createItemVisual });
const cash = createItemVisual({ itemId: 'cash_drop', assets, quality });
scene.add(cash.root); // later: cash.dispose(); at round teardown: assets.dispose();
```

- S08 view offsets were read from the WIP `view.js` and checked by measurement: altar top 0.98 m, offering tray floor 0.05 m at the centre and at both offering positions, stove grate 0.29 m, pot rest 0.43 m. Firewood is 0.126 m tall and charcoal 0.113 m, so both clear the pot from fuel height 0.3 m.
- S07 and S05 can use the same factory for shop stock and drops. `banh_bao` here is the item on a plate, not the vendor's steamer. The rider, motorbike and steamer stay with S06.
- The default base URL is `${import.meta.env.BASE_URL}assets/miquang/claude/`. Vite bundling of the adapter passed.

## Tests actually run

Headless Chromium with three.js 0.186, assets loaded through the adapter. `tools/miquang-claude-props-verify.mjs` passed on the shipped files:

- 22 visuals, both LODs: finite positions, unit normals, UVs in range, roughness and metalness in range, alpha only on the bottle's clear material, atlas PBR maps present, emissive only on the candle flame, base within 2 cm of y=0, no inward-wound closed component.
- Disposing one instance leaves its sibling and the library intact. 160 create-and-dispose rounds per item left renderer resources flat at 50 geometries and 13 textures. Library disposal freed 50 geometries and 12 textures, and later use throws.
- Unknown id throws, an unloaded pack gives a clear error, and lazy pack loading works.
- Negative control: restoring the inward winding on the firewood made the verifier fail, then the fix was restored.
- All contact sheets and assembled altar and stove renders were reviewed by eye and revised over several passes.

## Budgets (from the manifest)

| Measure | Result |
|---|---|
| Total GLB bytes | 3,492,796 (target ≤ 12 MB) |
| Highest lod0 | 5,960 triangles (`mi_quang`) |
| Highest lod1 | 2,202 triangles |
| Draw calls per item | 1 or 2 |
| Atlases | street 1024, food 1536, kitchen 1536, altar 1792 px colour, normal and metal-roughness at half size |
| Geometry total | 58,312 triangles if one of every item is drawn at lod0 |

## C3 review

C3 reviewed head `6c1f002` and found no high or medium issues and three low ones. All three are fixed in `439cb98`, which was rebuilt and passed the verifier. The placement checks read grate 0.290 m and pot rest 0.430 m.

| Finding | Fix | Checked on the sheets |
|---|---|---|
| L1, `bottled_water` label: "500 ml" overlapped "UỐNG", side text cut at the seam | Three front lines fit a wider white band, and the side text moved clear of the seam. `text_cov` now fails the build if a line is clipped or touches another. | Fixed. No overlap from the front, and no text at the seam from the back. |
| L2, `stove_frame` read as a wooden tub | Rebuilt as a fired-clay brazier: bellied body, rolled lip, arched firebox mouth, dark interior, inward pot rests. No iron hoops or vertical streaks. Terracotta with soot painted near the rim and the mouth. | Fixed at high and low quality. |
| L3, `rice_noodles` lod1 showed the leaf through gaps | lod1 has a noodle bed under the skein, 11 wider ribbons instead of 7. 1,794 triangles, 0.34 of lod0. | Fixed. No leaf visible through the skein at low quality. |

The new text check also caught the same crowding on the fish sauce label, so that label's lines were respaced. `focus-*.jpg` in `docs/miquang-v2/claude-art/` show these three items in neutral, streetlight and flashlight at high and low quality, plus a back view.

## Provenance

Original work, no third-party models or images. Label text is rasterised from Inter (SIL OFL), which ships with Blender. Markings are fictional. Details and rebuild commands: `docs/miquang-v2/claude-art/PROVENANCE.md`. Per-item hashes and metrics: `public/assets/miquang/claude/manifest.json`.

## Still missing or unverified

- Not rendered in the real game scene, under the game's lighting or post-processing.
- Not tested on a physical phone. No frame-time measurement. If all packs load, GPU texture memory is highest with the colour atlases.
- No collider data. `interaction` is a prompt and radius hint only.
- The candle flame and incense embers are static meshes. Smoke and flicker belong to the render side.
- The door of the stove is a true opening with a static interior. Fire and embers while cooking are not modelled.
- Vertex colours never reach the shipped GLBs. All four packs have no `COLOR_0`, so every `shade=` value in the build script has no effect at runtime, and any darkening in the sheets comes from painted tiles. The stove fix uses tiles for this reason. Exporting them would change the look of every item, so it was left for a separate reviewed pass.
- No contract change was needed. `cash_drop` is a visual key only, so if the coordinator wants it in `ITEM_IDS`, that is a contract decision.
