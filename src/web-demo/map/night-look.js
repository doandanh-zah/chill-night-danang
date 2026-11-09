import * as THREE from 'three';
import { NIGHT1_MAP } from './layout.js';

const clamp = v => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const smooth = v => { const k = clamp(v); return k * k * (3 - 2 * k); };
export function night1VisualState({ stage = 'prologue', showTime = -1, dawn = 0 } = {}, frame) {
  const dark = stage !== 'prologue' || showTime >= 14;
  let cut = 1e6;
  if (dark) cut = -1e6;
  else if (showTime >= 8.5) cut = THREE.MathUtils.lerp(frame.deckX1, frame.deckX0, smooth((showTime - 8.5) / 4.8));
  else if (showTime >= 0 && showTime < 2.5 && (showTime * 4) % 1 >= 0.5) cut = (frame.deckX0 + frame.deckX1) / 2;
  let fire = 0;
  for (const [at, duration, strength] of [[4.2, 0.34, 1], [5.15, 0.26, 0.72], [5.95, 0.18, 0.45]]) {
    if (!dark && showTime >= at && showTime < at + duration) fire = strength;
  }
  return { blackout: dark, ledCut: cut, fire, smoke: !dark && showTime >= 4.2 && showTime < 8.5, ember: stage === 'dawn', dawn: Math.pow(clamp(dawn), 1.8) };
}

// Static safe stalls + cached lighting state. No authority, DOM, timers, network
// or asset fetches. Owned and disposed by World with the rest of its geometry.
export class Night1Environment {
  constructor(world) {
    this.world = world;
    this.state = { stage: 'prologue', showTime: -1, dawn: 0 };
    this.baseLights = world.level.light.slice();
    this.fog = world.scene.fog;
    this.fogDensity = this.fog?.density;
    this.fogColor = this.fog?.color.clone();
    this.unlit = [];
    this.emissive = [];
    const seen = new Set();
    // Capture once, before adding safe lanterns. Windows, distant bridge LEDs
    // and building light strips dim together. Moon/stars stay celestial.
    world.group.traverse(o => {
      if (o.userData.celestial) return;
      for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
        if (seen.has(m)) continue;
        seen.add(m);
        if (m.isMeshBasicMaterial || m.isLineBasicMaterial) this.unlit.push({ m, color: m.color.clone() });
        if (m.emissiveIntensity > 0 && !m.userData.dragonLED) this.emissive.push({ m, intensity: m.emissiveIntensity });
      }
    });
    this.stallGroup = new THREE.Group();
    this.stallGroup.name = 'night1-safe-stalls';
    world.add(this.stallGroup);
    this.buildStalls();
    this.set(this.state);
  }
  buildStalls() {
    const w = this.world;
    const wood = w.mat({ color: 0x705037, roughness: 0.9 });
    const top = w.mat({ color: 0xbfb299, roughness: 0.8 });
    const cloth = w.mat({ color: 0x8c2e1f, roughness: 1, side: THREE.DoubleSide });
    const stool = w.mat({ color: 0x33598c, roughness: 0.7 });
    const lantern = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.16) });
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const sphere = new THREE.SphereGeometry(1, 10, 8);
    const seat = new THREE.CylinderGeometry(0.15, 0.15, 0.4, 8);
    for (const [id, s] of NIGHT1_MAP.stalls.entries()) {
      const root = new THREE.Group(); root.name = `night1-stall-${id}`;
      root.position.set(s.x, w.level.visualHeightAt(s.x, s.z), s.z);
      this.stallGroup.add(root);
      const box = (x, y, z, sx, sy, sz, mat) => {
        const mesh = new THREE.Mesh(cube, mat); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); root.add(mesh);
      };
      box(0, 0.45, 0, 1.8, 0.9, 0.8, wood);
      box(0, 0.93, 0, 1.9, 0.06, 0.9, top);
      for (const x of [-0.9, 0.9]) box(x, 1.25, 0.4, 0.06, 2.5, 0.06, wood);
      box(0, 2.5, 0.1, 2.2, 0.05, 1.4, cloth);
      for (const x of [-0.7, 0.7]) {
        const lamp = new THREE.Mesh(sphere, lantern); lamp.position.set(x, 2.05, -0.35); lamp.scale.set(0.18, 0.22, 0.18); root.add(lamp);
        box(x, 2.3, -0.35, 0.02, 0.2, 0.02, wood);
      }
      for (const x of [-0.8, 0, 0.8]) {
        const mesh = new THREE.Mesh(seat, stool); mesh.position.set(x, 0.2, -1); root.add(mesh);
      }
    }
  }
  set(state) {
    this.state = { ...this.state, ...state };
    const visual = night1VisualState(this.state, this.world.level.frame);
    this.applyBlackout(visual.blackout);
    this.applyDawn(visual.dawn);
    this.world.dragon.night1State = visual;
    this.visual = visual;
  }
  applyBlackout(on) {
    if (this.blackout === on) return;
    this.blackout = on;
    const w = this.world, L = w.level;
    L.light.set(this.baseLights); L.dream = false;
    if (on) L.enterDream();
    for (const { m, color } of this.unlit) m.color.copy(color).multiplyScalar(on ? 0.05 : 1);
    for (const { m, intensity } of this.emissive) m.emissiveIntensity = intensity * (on ? 0.05 : 1);
    w.nextLightUpdate = -1;
  }
  applyDawn(dawn) {
    const w = this.world;
    if (this.fog && this.fogDensity !== undefined) {
      this.fog.density = this.fogDensity * (this.blackout ? 2.4 : 1) * (1 - 0.55 * dawn);
      this.fog.color.copy(this.fogColor).lerp(new THREE.Color(0x8dabbf), dawn);
    }
    w.sky.userData.setNightLook?.(this.blackout, dawn);
    w.waterU.uDawn.value = dawn;
  }
  // Add warm texels after cold street lights, retaining height in alpha.
  paintStalls() {
    const w = this.world, L = w.level;
    for (const s of NIGHT1_MAP.stalls) {
      const cx = Math.floor(s.x / 4), cz = Math.floor(s.z / 4);
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x >= L.W || z >= L.H) continue;
        const k = dx === 0 && dz === 0 ? 1 : Math.max(Math.abs(dx), Math.abs(dz)) === 1 ? 0.45 : 0.18;
        const c = z * L.W + x, off = c * 4;
        for (const [channel, value] of [255, 140, 50].entries()) w.lm.data[off + channel] = Math.min(255, w.lm.data[off + channel] + value * k);
        // Reuse World's bounded point light pool, including in blackout.
        if (dx === 0 && dz === 0) {
          w.lightValue[c] = 1;
          w.emit.set([1, 0.55, 0.16], c * 3);
        }
      }
    }
  }
  dispose() {
    if (this.fog && this.fogDensity !== undefined) { this.fog.density = this.fogDensity; this.fog.color.copy(this.fogColor); }
  }
}
