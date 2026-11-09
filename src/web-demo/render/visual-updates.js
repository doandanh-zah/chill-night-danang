import * as THREE from 'three';
import { renderBudget } from './quality.js';

// Opt-in scheduler ONLY for animation/pose/decorative callbacks. Call gameplay,
// AI, physics, clock, interpolation, audio and networking independently, always.
// Supplied bounds must enclose every animation pose in ROOT-local coordinates.
// We never hide roots or gate authoritative updates.
export class VisualUpdateBudget {
  constructor(quality = 'medium') {
    this.budget = renderBudget(quality);
    this.entries = new Set();
    this.frustum = new THREE.Frustum();
    this.matrix = new THREE.Matrix4();
    this.sphere = new THREE.Sphere();
    this.eye = new THREE.Vector3();
  }

  register(root, bounds, update) {
    if (!bounds?.isSphere || !(bounds.radius >= 0) || !Number.isFinite(bounds.radius)) throw new TypeError('Conservative finite local Sphere required');
    if (typeof update !== 'function') throw new TypeError('Visual callback required');
    const entry = { root, bounds: bounds.clone(), update, elapsed: 0, first: true, wasOnscreen: false };
    this.entries.add(entry);
    return () => this.entries.delete(entry);
  }

  update(dt, camera) {
    camera.updateWorldMatrix(true, false);
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix, camera.coordinateSystem, camera.reversedDepth);
    const stats = { updated: 0, deferred: 0, onscreen: 0 };
    for (const entry of this.entries) {
      const { root } = entry;
      root.updateWorldMatrix(true, false);
      this.sphere.copy(entry.bounds).applyMatrix4(root.matrixWorld);
      const onscreen = this.frustum.intersectsSphere(this.sphere);
      let visible = true;
      for (let p = root; p; p = p.parent) if (!p.visible) { visible = false; break; }
      const inView = visible && onscreen;
      const distance = Math.max(0, this.eye.distanceTo(this.sphere.center) - this.sphere.radius);
      const hz = !inView ? this.budget.offscreenHz : distance > this.budget.farDistance ? this.budget.farHz : Infinity;
      entry.elapsed += Math.max(0, Number.isFinite(dt) ? dt : 0);
      if (inView) stats.onscreen++;
      // Refresh immediately on re-entry; never show an old pose for one frame.
      if (entry.first || (inView && !entry.wasOnscreen) || entry.elapsed >= 1 / hz) {
        entry.update(entry.elapsed, { onscreen: inView, distance });
        entry.elapsed = 0;
        entry.first = false;
        stats.updated++;
      } else stats.deferred++;
      entry.wasOnscreen = inView;
    }
    return stats;
  }

  dispose() { this.entries.clear(); }
}
