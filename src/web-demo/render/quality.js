// Caps, not automatic scene rewrites. Preserve gameplay-relevant lighting and
// translucent ghosts; exceeding a scene budget is reported to its owner.
export const RENDER_BUDGETS = Object.freeze({
  high: Object.freeze({ maxDPR: 1.25, maxPixels: 1296000, samples: 2, bloomEdge: 0, poolLights: 7, shadowLights: 0, transparentMeshes: 48, offscreenHz: 8, farHz: 15, farDistance: 90 }),
  medium: Object.freeze({ maxDPR: 1, maxPixels: 921600, samples: 0, bloomEdge: 0, poolLights: 3, shadowLights: 0, transparentMeshes: 36, offscreenHz: 6, farHz: 12, farDistance: 70 }),
  low: Object.freeze({ maxDPR: 0.75, maxPixels: 518400, samples: 0, bloomEdge: 0, poolLights: 0, shadowLights: 0, transparentMeshes: 28, offscreenHz: 4, farHz: 8, farDistance: 50 }),
});

export function renderBudget(quality) { return RENDER_BUDGETS[quality] || RENDER_BUDGETS.medium; }

export function boundedPixelRatio(w, h, requested, quality) {
  const b = renderBudget(quality);
  const width = Number.isFinite(w) ? Math.max(1, w) : 1;
  const height = Number.isFinite(h) ? Math.max(1, h) : 1;
  return Math.min(Number.isFinite(requested) && requested > 0 ? requested : 1, b.maxDPR, Math.sqrt(b.maxPixels / (width * height)));
}

export function auditRenderBudget(scene, quality) {
  const budget = renderBudget(quality), actual = { lights: 0, shadowLights: 0, transparentMeshes: 0 };
  scene.traverseVisible(o => {
    if (o.isLight) { actual.lights++; if (o.castShadow) actual.shadowLights++; }
    if (o.isMesh || o.isSprite) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some(m => m?.transparent)) actual.transparentMeshes++;
    }
  });
  return { budget, actual, exceeded: ['shadowLights', 'transparentMeshes'].filter(k => actual[k] > budget[k]) };
}
