import * as THREE from 'three';
import { mulberry32 } from './rng.js';
import { navigationClear } from './object-placement.js';

// A local impression only: no collider, network message, AI or quest mutation.
export class Apparitions {
  constructor(parent, level, viewer = '') {
    this.level = level;
    let hash = 0;
    for (const c of String(viewer)) hash = Math.imul(hash ^ c.charCodeAt(0), 31);
    this.rng = mulberry32(level.seed ^ hash ^ 0xa990);
    this.root = new THREE.Group();
    this.root.name = 'Peripheral impression (local visual only)';
    this.root.visible = false;
    parent.add(this.root);
    this.materials = [];
    const material = (color) => {
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
      this.materials.push(m);
      return m;
    };
    const cloth = material(0x8a949e), hair = material(0x111720);
    const dress = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.36, 1.38, 9, 3), cloth);
    dress.position.y = 0.8;
    this.root.add(dress);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), hair);
    head.scale.set(0.85, 1.25, 0.85);
    head.position.set(0.03, 1.63, 0);
    head.rotation.z = 0.28;
    this.root.add(head);
    const veil = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.67, 8), hair);
    veil.position.set(0.01, 1.38, 0.08);
    this.root.add(veil);
    this.direction = new THREE.Vector3();
    this.clock = 0;
    this.nextAt = 50 + this.rng() * 20;
    this.shown = 0;
    this.disposed = false;
  }
  hide() {
    this.root.visible = false;
    this.active = null;
  }
  schedule() { this.nextAt = this.clock + 65 + this.rng() * 45; }
  update(dt, camera, { alive = true, chasing = false, hidden = false, enabled = true, realMonster = null, questStage = null } = {}) {
    if (this.disposed) return;
    this.clock += Math.max(0, Math.min(dt, 0.1));
    if (!alive || chasing || hidden || !enabled) {
      if (this.active) { this.hide(); this.schedule(); }
      // Never accumulate a queued scare during death, pause or chase.
      this.nextAt = Math.max(this.nextAt, this.clock + 30);
      return;
    }
    const p = camera.position;
    camera.getWorldDirection(this.direction);
    if (this.active) {
      const a = this.active, dx = this.root.position.x - p.x, dz = this.root.position.z - p.z;
      const d = Math.hypot(dx, dz);
      const facing = (dx * this.direction.x + dz * this.direction.z) / Math.max(d, 0.01);
      if (facing > 0.98) a.gaze += dt;
      a.age += dt;
      if (a.age > a.duration || a.gaze > 0.24 || d < 16 || !this.level.los(p.x, p.z, this.root.position.x, this.root.position.z)) {
        this.hide();
        this.schedule();
        return;
      }
      const opacity = Math.min(1, a.age / 0.32, (a.duration - a.age) / 0.45) * 0.46;
      for (const m of this.materials) m.opacity = Math.max(0, opacity);
      this.root.rotation.y = Math.atan2(p.x - this.root.position.x, p.z - this.root.position.z);
      this.root.position.y = a.y + Math.sin(a.age * 1.7) * 0.025;
      return;
    }
    if (this.clock < this.nextAt || Math.hypot(this.direction.x, this.direction.z) < 0.4) return;
    const yaw = Math.atan2(this.direction.x, this.direction.z);
    for (let i = 0; i < 18; i++) {
      const offset = (0.43 + this.rng() * 0.27) * (this.rng() < 0.5 ? -1 : 1);
      const angle = yaw + offset, distance = 26 + this.rng() * 26;
      const x = p.x + Math.sin(angle) * distance, z = p.z + Math.cos(angle) * distance;
      const y = this.level.heightAt(x, z);
      if (!navigationClear(this.level, x, z, 0.75, 0.75) || Math.abs(y - (p.y - 1.62)) > 2.5) continue;
      if (!this.level.los(p.x, p.z, x, z)) continue;
      if (realMonster && Math.hypot(realMonster.x - x, realMonster.z - z) < 24) continue;
      if ([...this.level.props, ...this.level.hides, ...this.level.fuses].some(o => Math.hypot(o.x - x, o.z - z) < 1.8)) continue;
      this.root.position.set(x, y, z);
      this.root.visible = true;
      this.active = { age: 0, gaze: 0, duration: 1.4 + this.rng() * 0.9, y, questStage };
      for (const m of this.materials) m.opacity = 0;
      this.shown++;
      return;
    }
    this.nextAt = this.clock + 12 + this.rng() * 8;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.hide();
    this.root.removeFromParent();
    this.root.traverse(o => o.geometry?.dispose());
    for (const m of this.materials) m.dispose();
  }
}
