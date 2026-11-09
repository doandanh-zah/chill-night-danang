# S01 anchored economy art adapter

Based on S01 `4a9aae86186d3071c0d60bbb8ac27f2c668ef3a7`; branch `codex/miquang-v2-s01-economy-view`. New implementation is only `src/miquang/city/economy-view.js`, plus owned CPU test/report/evidence. No Game/main/quest/C2/S04/economy/network edits. No GPU run.

Audit of integration `9bae3d8f677c769cbb21c8ee8a30b77d79883510`: `QuestProps` delegates to ritual view, `streetView` handles riders/tourists, and decorative city shopfronts do not bind to the actual S01 shop/cash IDs. Those economic sites therefore lack their own anchored art. **World fuel already has an owner:** `src/miquang/gameplay/world-fuel.js:createWorldFuelView`, instantiated by Game as `fuelView`. The new view defaults to cash sites only for ground drops; do not pass fuelAnchors while fuelView owns those piles.

## Exact S02 hook

```js
import {createEconomyView} from './miquang/city/economy-view.js';
// Game constructor, after flashPool and propAssets are ready:
this.economyView=createEconomyView({
  scene:this.scene, anchors:this.anchors,
  assets:this.propAssets, createItemVisual:modules.props.createItemVisual,
  quality:this.quality,
  // Use drawn paving height: raw level.heightAt can bury cash under sidewalks.
  heightAt:(x,z)=>this.level.visualHeightAt(x,z),
  prepare:root=>this.flashPool.prepare(root),
  onAssetGap:gap=>console.info('[miquang] economy art gap',gap),
});
// Existing render(state, dt), beside props/streetView updates:
this.economyView.update(state.economy,dt,this.camera);
// Game.destroy(), before shared prop library/torch-pool teardown:
this.economyView.dispose();
```

`update` accepts a public economy projection or full run `{economy}`. It never mutates either, dispatches actions, creates colliders or derives authority from visibility. Default heightAt is intentionally required; invalid terrain heights are reported and skipped. An optional `fuelAnchors` array can extend the approved drop-site map only if this view becomes the sole owner of those piles. Leave it empty for current Game/fuelView integration.

## Visible content and bounds

Ten actual anchor IDs get compact slatted wood counters, lower shelf, legs/uprights, muted striped cloth canopy/valance and a shared paper-sign atlas: NƯỚC MÁT; MÌ/THỊT/TÔM; NỒI/TÔ/BẾP; CỦI/THAN; NHANG/HOA/NẾN. Each stall faces its approved approach. Every stand vertex stays inside the approved0.65m radius; measured maximum0.60412m including actual C2 display items. No neon, lights, particles, generic item cubes or invented vendor/action IDs. Mobile vendor is skipped so streetView retains it.

Finished C2 items are injected, scaled to the display footprint and visible according to snapshot stock; duplicate bottle samples respect stock1 versus2. Low quality uses at most2 samples per stall; other qualities at most3. Cash availability renders C2 `cash_drop`; recovered cash renders the same asset, recovered goods use their actual item visual. Drop.siteId resolves only through approved S01 cash sites (and explicitly supplied fuel sites), never guessed snapshot coordinates. Pickups/depletion hide visuals on the next projection. Small pile offsets remain within approved0.35m cash clearance; tested maximum0.27195m.

Hard caps:16 fixed shops,8 cash sites,32 reusable drop slots,8 displayed drop types per site. With actual ten/six anchors low quality has at most58 C2 instances, high at most66. Above-budget drops select nearer sites when a camera is supplied, then stable IDs; diagnostics counts omitted visual drops. This affects art only, not pickup/proximity/economy state. Native Three frustum remains enabled. No per-frame factory recreation or shader preparation on stable snapshots.

## Resource contract and checks

Factory is `createItemVisual({itemId,assets,quality})->{root,dispose}`. Missing packs raise bounded onAssetGap diagnostics and do not become placeholder blocks. Retry waits for asset library item/version changes; await C2 load before constructing the normal view. Counter geometry/materials and sign texture are shared per view and disposed by this view. C2 instances are disposed through their adapter; `assets.dispose()` is never called. Caller disposes the library after all other consumers finish.

`prepare(root)` is called only when a newly encountered material set requires it. Direct S04 `prepareTorchMaterials` leases returned as function/restore/dispose are released by this view. `flashPool.prepare` returns void and its pool keeps ownership of those bounded leases until pool teardown.

`node tools/miquang-economy-view-verify.mjs /path/to/combined-checkout` PASS using actual C2 GLB geometry/material constants and actual S04 prepare/restore callbacks. Tests include low/high footprint, approach-facing signs, stock0/1/restock, cash availability, recovered cash/item drops, unknown-site rejection, frozen snapshot immutability,256-drop overflow, pooled reuse, missing-pack retry bounds, shader restoration and repeated disposal/library sibling survival. Evidence: `S01-evidence/economy-view-cpu.json` with exact source/GLB hashes, radii and mesh/triangle counts.

The test strips texture references **in memory only** to parse GLBs without a browser; source assets are untouched. Scene mesh/triangle counts are CPU estimates, not measured draw calls/FPS. Sign pixel readability, texture appearance, lighting and actual combined ghost-shop/item presentation remain S02/root's later GPU acceptance. No visual acceptance or gameplay completion claim here.
