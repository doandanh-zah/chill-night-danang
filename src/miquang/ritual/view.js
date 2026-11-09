import * as THREE from 'three';
import { createRitualProp } from './props.js';

/** C2 factory injection: createItemVisual({itemId,assets,quality})->{root,dispose}.
 * No import from the uncommitted Claude namespace. Assets remain caller-owned.
 */
export function createRitualView({ scene, assets = {}, quality = 'medium', createItemVisual, onAssetGap = () => {} } = {}) {
  if (!scene?.add) throw new Error('scene required');
  const root = new THREE.Group(); root.name = 'miquang-ritual'; scene.add(root);
  const visuals = new Map(), gaps = new Set(); let disposed = false;
  const factory = createItemVisual ?? assets.createItemVisual;
  const put = (key, itemId, anchor, offset = [0, 0, 0]) => {
    let visual = visuals.get(key);
    if (visual && visual.itemId !== itemId) {
      visual.root.removeFromParent(); visual.dispose(); visuals.delete(key); visual = null;
    }
    if (!visual) {
      try { visual = factory?.({ itemId, assets, quality }); }
      catch { visual = null; }
      if (!visual?.root || typeof visual.dispose !== 'function') {
        if (!gaps.has(itemId)) { gaps.add(itemId); onAssetGap({ itemId, reason: 'finished_prop_unavailable', fallback: 'original_procedural_silhouette' }); }
        visual = createRitualProp({ itemId, assets, quality });
      }
      visual = { ...visual, itemId };
      visuals.set(key, visual); root.add(visual.root);
    }
    const heading = Number.isFinite(anchor.heading) ? anchor.heading : 0;
    visual.root.position.set(anchor.x + offset[0] * Math.cos(heading) + offset[2] * Math.sin(heading), (anchor.y ?? 0) + offset[1], anchor.z - offset[0] * Math.sin(heading) + offset[2] * Math.cos(heading));
    visual.root.rotation.y = heading;
  };
  return { root, get assetGaps() { return [...gaps]; },
    update(snapshot, dt) {
      if (disposed || !snapshot) return;
      // A new round/reset removes previous immutable placed objects immediately.
      const expected = new Set();
      const add = (key, ...args) => { expected.add(key); put(key, ...args); };
      const k = snapshot.kitchen, a = snapshot.altar;
      const kitchen = snapshot.anchors.kitchenSites.find(s => s.id === k.siteId);
      if (kitchen && k.stove) {
        add('stove', 'stove_frame', kitchen);
        if (k.fuel) add('fuel', k.fuel, kitchen, [0, .3, 0]);
        if (k.pot) add('pot', 'pot', kitchen, [0, .43, 0]);
      }
      const altar = snapshot.anchors.altar;
      const positions = { altar_table: [0, 0, 0], incense: [0, .98, -.16], candles: [-.43, .98, -.12], flowers: [.46, .98, -.12], offering_plate: [0, .98, .2], mi_quang: [-.16, 1.03, .2], banh_bao: [.19, 1.03, .2] };
      for (const itemId of [...a.items, ...a.offerings]) add(`altar:${itemId}`, itemId, altar, positions[itemId]);
      for (const [key, visual] of visuals) if (!expected.has(key)) { visual.root.removeFromParent(); visual.dispose(); visuals.delete(key); }
    },
    dispose() { if (disposed) return; disposed = true; for (const visual of visuals.values()) { visual.root.removeFromParent(); visual.dispose(); } visuals.clear(); root.removeFromParent(); }
  };
}
