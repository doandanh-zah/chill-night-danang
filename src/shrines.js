import { realismModel, fitRealismModel } from './realism-assets.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function visualSeed(id) {
  const numeric = Number(id ?? 0);
  if (Number.isFinite(numeric)) return numeric;
  let hash = 2166136261;
  for (const char of String(id)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % 4093;
}

// Small fictional sites, not miniature copies of an actual đình/chùa. The
// current Level only supplies a 0.7 m square collider inside 1.3 × 1.15 clearance.
export const SHRINE_FOOTPRINT = Object.freeze({
  clearance: Object.freeze({ width: 1.3, depth: 1.15 }),
  collider: Object.freeze({ width: 0.7, depth: 0.7 }),
  approach: Object.freeze({ x: 0, z: 0.8, radius: 0.3 }),
  roof: Object.freeze({ width: 1.2, depth: 1.04, underside: 1.72 }),
});

// A proposal for B to place after checking the entire clearing and supplying
// these local collision boxes. Never automatically inserted at a fuse site.
export const SHRINE_HALL_FOOTPRINT = Object.freeze({
  clearance: Object.freeze({ width: 5.6, depth: 5.4 }),
  approach: Object.freeze({ x: 0, z: 3.1, radius: 0.45 }),
  interaction: Object.freeze({ x: 0, z: 0.65 }),
  colliders: Object.freeze([
    Object.freeze({ minx: -2.18, maxx: -2.00, minz: -1.90, maxz: 1.78 }),
    Object.freeze({ minx: 2.00, maxx: 2.18, minz: -1.90, maxz: 1.78 }),
    Object.freeze({ minx: -2.18, maxx: 2.18, minz: -1.90, maxz: -1.72 }),
    Object.freeze({ minx: -1.49, maxx: -1.31, minz: 1.42, maxz: 1.60 }),
    Object.freeze({ minx: 1.31, maxx: 1.49, minz: 1.42, maxz: 1.60 }),
    Object.freeze({ minx: -0.94, maxx: 0.94, minz: -1.20, maxz: -0.42 }),
    Object.freeze({ minx: -0.405, maxx: 0.405, minz: -1.635, maxz: -1.53 }),
  ]),
});

// Batch all static pieces by material. No new texture, light, timer, listener,
// network state or collision object is created by this visual module.
export function buildShrine(world, site) {
  const low = world.quality === 'low';
  const group = new THREE.Group();
  const outdoor = site.style === 'shrine';
  group.name = outdoor ? `am-tho-${site.id}` : `ban-tho-gia-dinh-${site.id}`;
  const buckets = new Map();
  const materials = {
    stone: world.mat({ color: 0xa49b85, map: world.tex.concrete_color, roughness: 0.98, vertexColors: true }),
    wood: world.mat({ color: 0x61352b, roughness: 0.88, vertexColors: true }),
    red: world.mat({ color: 0x943b2c, roughness: 0.82, vertexColors: true }),
    tile: world.mat({ color: 0x77604a, roughness: 0.96, side: THREE.DoubleSide, vertexColors: true }),
    brass: world.mat({ color: 0xa58852, metalness: 0.42, roughness: 0.68, vertexColors: true }),
    ceramic: world.mat({ color: 0xb6c0b5, roughness: 0.48, vertexColors: true }),
    dark: world.mat({ color: 0x252a23, roughness: 0.98, vertexColors: true }),
  };
  let part = 0;
  function piece(geometry, key, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    geometry.applyMatrix4(matrix);
    // Stable uneven patina; visual variation does not mutate the shared seed.
    const shade = 0.73 + ((part++ * 37 + visualSeed(site.id) * 13) % 19) / 70;
    const colors = new Float32Array(geometry.attributes.position.count * 3).fill(shade);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(geometry);
  }
  const box = (w, h, d, key, x, y, z, rx, ry, rz) => piece(new THREE.BoxGeometry(w, h, d), key, x, y, z, rx, ry, rz);
  const cylinder = (r1, r2, h, key, x, y, z) => piece(new THREE.CylinderGeometry(r1, r2, h, low ? 8 : 12), key, x, y, z);
  const sphere = (r, key, x, y, z) => piece(new THREE.SphereGeometry(r, low ? 6 : 10, low ? 4 : 6), key, x, y, z);
  const ring = (r, tube, key, x, y, z) => piece(new THREE.TorusGeometry(r, tube, 4, low ? 8 : 16), key, x, y, z, Math.PI / 2);
  let topY;
  if (outdoor) {
    // An elevated roadside am: open niche, masonry pedestal, timber frame.
    box(0.66, 0.12, 0.64, 'stone', 0, 0.06, 0);
    box(0.31, 0.84, 0.30, 'stone', 0, 0.54, -0.01);
    box(0.68, 0.08, 0.64, 'stone', 0, 1.00, 0);
    topY = 1.04;
    box(0.64, 0.60, 0.04, 'red', 0, 1.34, -0.27);
    for (const x of [-0.30, 0.30]) {
      box(0.04, 0.58, 0.54, 'red', x, 1.33, -0.02);
      cylinder(0.035, 0.04, 0.62, 'wood', x, 1.35, 0.25);
      cylinder(0.046, 0.046, 0.045, 'brass', x, 1.08, 0.25);
      // Small console/bracket beneath the front tie beam.
      box(0.025, 0.18, 0.025, 'wood', x > 0 ? x - 0.05 : x + 0.05, 1.58, 0.25, 0, 0, x > 0 ? -0.6 : 0.6);
    }
    box(0.68, 0.07, 0.59, 'wood', 0, 1.67, 0);
    box(0.035, 0.07, 0.58, 'wood', 0, 1.73, 0);
    for (const z of [-0.22, 0.22]) box(0.59, 0.035, 0.035, 'wood', 0, 1.72, z);
    addTiledRoof(piece, low);
    // Ceramic ridge, modest curled end caps, not invented sacred lettering.
    box(0.98, 0.045, 0.065, 'tile', 0, 2.02, 0);
    for (const x of [-0.51, 0.51]) {
      piece(new THREE.TorusGeometry(0.046, 0.017, 5, 8, Math.PI * 1.25), 'ceramic', x, 2.04, 0, 0, x > 0 ? 0 : Math.PI);
      box(0.018, 0.04, 0.032, 'ceramic', x, 2.014, 0);
    }
    // A few chips/damp marks against the masonry, not an entire black overlay.
    for (const x of [-0.105, 0.055, 0.13]) box(0.018, 0.10, 0.003, 'dark', x, 0.22 + (x + 0.12) * 1.8, 0.141);
  } else {
    // Domestic floor cabinet: distinct from outdoor am, no building roof.
    topY = 0.52;
    box(0.66, 0.08, 0.60, 'wood', 0, 0.04, 0);
    box(0.62, 0.38, 0.54, 'red', 0, 0.27, -0.02);
    box(0.68, 0.06, 0.64, 'wood', 0, 0.49, 0);
    box(0.63, 0.58, 0.035, 'wood', 0, 0.81, -0.27);
    for (const x of [-0.30, 0.30]) {
      cylinder(0.025, 0.03, 0.56, 'red', x, 0.81, 0.23);
      box(0.018, 0.48, 0.008, 'brass', x, 0.81, 0.256);
    }
    box(0.66, 0.065, 0.59, 'red', 0, 1.12, -0.005);
    box(0.66, 0.05, 0.59, 'wood', 0, 1.19, -0.005);
    for (const x of [-0.22, 0.22]) {
      box(0.17, 0.23, 0.006, 'wood', x, 0.28, 0.253);
      box(0.12, 0.17, 0.006, 'red', x, 0.28, 0.26);
    }
    // Stylised seated pair distinguishes a Thần Tài–Ông Địa cabinet. These
    // are silhouettes, not replicas of sacred statues or portraits.
    for (const x of [-0.105, 0.105]) {
      cylinder(0.043, 0.052, 0.105, 'red', x, topY + 0.070, -0.125);
      sphere(0.032, 'stone', x, topY + 0.145, -0.125);
      for (const dx of [-0.038, 0.038]) sphere(0.017, 'stone', x + dx, topY + 0.073, -0.096);
      box(0.072, 0.027, 0.069, 'wood', x, topY + 0.018, -0.12);
    }
    box(0.072, 0.035, 0.057, 'wood', -0.105, topY + 0.178, -0.125);
    box(0.011, 0.035, 0.007, 'brass', -0.105, topY + 0.185, -0.092);
    piece(new THREE.ConeGeometry(0.014, 0.054, 6), 'dark', -0.105, topY + 0.116, -0.094, Math.PI);
    sphere(0.034, 'stone', 0.105, topY + 0.072, -0.088);
  }
  // Plain tablet and patinated frame; no fictitious inscriptions or deity model.
  box(0.27, 0.34, 0.02, 'red', 0, topY + 0.27, -0.225);
  for (const x of [-0.135, 0.135]) box(0.012, 0.35, 0.012, 'brass', x, topY + 0.27, -0.21);
  for (const y of [topY + 0.10, topY + 0.44]) box(0.27, 0.012, 0.012, 'brass', 0, y, -0.21);
  // Ceramic censer, ash, feet and separate rim make the bowl read as hollow.
  const scannedCenser = realismModel('censer', params => world.mat(params));
  if (scannedCenser) {
    const censer = fitRealismModel(scannedCenser, [.165, .113, .165]);
    censer.position.set(0, topY, .085);
    group.add(censer);
  } else {
    cylinder(0.082, 0.052, 0.105, 'ceramic', 0, topY + 0.059, 0.085);
    ring(0.078, 0.007, 'brass', 0, topY + 0.117, 0.085);
  }
  cylinder(0.062, 0.062, 0.006, 'dark', 0, topY + 0.105, 0.085);
  // Three tea cups, fruit offering, vase and restrained leaves.
  for (const x of [-0.065, 0, 0.065]) {
    cylinder(0.022, 0.016, 0.036, 'ceramic', x, topY + 0.018, 0.24);
    cylinder(0.016, 0.016, 0.003, 'dark', x, topY + 0.037, 0.24);
  }
  cylinder(0.07, 0.055, 0.012, 'ceramic', -0.22, topY + 0.007, -0.02);
  for (const [x, z] of [[-0.24, -0.015], [-0.19, -0.025], [-0.22, 0.025]]) sphere(0.027, 'brass', x, topY + 0.037, z);
  cylinder(0.025, 0.046, 0.105, 'ceramic', 0.22, topY + 0.058, -0.10);
  cylinder(0.025, 0.018, 0.04, 'ceramic', 0.22, topY + 0.13, -0.10);
  for (const i of [-1, 0, 1]) {
    box(0.005, 0.15, 0.005, 'dark', 0.22 + i * 0.012, topY + 0.21, -0.10, 0, 0, -i * 0.15);
    box(0.025, 0.055, 0.008, 'dark', 0.22 + i * 0.032, topY + 0.245, -0.10, 0, 0, -i * 0.45);
  }
  const candles = [];
  for (const x of [-0.22, 0.22]) {
    cylinder(0.031, 0.038, 0.055, 'brass', x, topY + 0.028, 0.17);
    cylinder(0.018, 0.018, 0.11, 'red', x, topY + 0.11, 0.17);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: world.tex.glowWarm, color: 0xffb76a, blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, opacity: 0.45,
    }));
    glow.position.set(x, topY + 0.18, 0.17);
    glow.scale.set(0.19, 0.28, 1);
    group.add(glow);
    candles.push(glow);
  }
  for (const [key, geometries] of buckets) {
    const geometry = mergeGeometries(geometries);
    if (!geometry) throw new Error(`Shrine ${key}: inconsistent geometry attributes`);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, materials[key]);
    mesh.name = `shrine-${key}`;
    group.add(mesh);
    for (const g of geometries) g.dispose();
  }
  // Domestic altars do not use roof tiles. Dispose any unreferenced material so
  // World traversal owns every remaining asset and replay cannot leak it.
  for (const [key, material] of Object.entries(materials)) if (!buckets.has(key)) material.dispose();
  const sticks = new THREE.Group(), tips = [], smoke = [];
  sticks.name = 'incense';
  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.29, 4), world.mat({ color: 0x9e6350, roughness: 0.95 }));
    mesh.position.set((i - 1) * 0.025, topY + 0.255, 0.085);
    mesh.rotation.z = (i - 1) * 0.065;
    sticks.add(mesh);
    const tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: world.tex.glowWarm, color: 0xd9824a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    tip.scale.setScalar(0.035);
    tip.position.set((i - 1) * 0.035, topY + 0.40, 0.085);
    sticks.add(tip);
    tips.push(tip);
  }
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: world.tex.smoke, color: 0xbac5c7, depthWrite: false, transparent: true, opacity: 0 }));
    sp.position.set(0, topY + 0.43, 0.085);
    sp.scale.set(0.025, 0.08, 1);
    sticks.add(sp);
    smoke.push({ sp, t: i / (low ? 4 : 7) });
  }
  sticks.visible = false;
  group.add(sticks);
  group.position.set(site.x, world.level.heightAt(site.x, site.z), site.z);
  group.rotation.y = Math.atan2(site.nx, site.nz);
  world.add(group);
  const model = { id: site.id, group, candles, sticks, tips, smoke, topY, lit: false,
    footprint: SHRINE_FOOTPRINT, siteType: outdoor ? 'roadside-am' : 'domestic-altar' };
  model.setLit = (on) => { model.lit = Boolean(on); sticks.visible = model.lit; };
  model.update = (time, dt) => updateShrine(model, time, dt);
  return model;
}

function addTiledRoof(piece, low) {
  // Alternating barrel cover tiles and flat under-tiles. Grid is merged into one
  // mesh/material; low quality changes tessellation, never site dimensions.
  const columns = low ? 8 : 10, rows = low ? 3 : 4, arcs = low ? 4 : 6;
  const roofY = (x, z) => 1.74 + 0.25 * (1 - Math.abs(z) / 0.51) + 0.018 * (Math.abs(z) / 0.51) ** 6 + 0.012 * (Math.abs(x) / 0.6) ** 6;
  const width = 1.2 / columns;
  for (const side of [-1, 1]) {
    for (let col = 0; col < columns; col++) {
      const x = -0.6 + (col + 0.5) * width;
      for (let row = 0; row < rows; row++) {
        const pos = [], uv = [], indices = [];
        for (let end = 0; end < 2; end++) {
          const z = side * ((row + end) * 0.51 / rows);
          for (let arc = 0; arc <= arcs; arc++) {
            const angle = arc / arcs * Math.PI;
            const tx = x + Math.cos(angle) * width * 0.47;
            pos.push(tx, roofY(tx, z) + Math.sin(angle) * 0.016, z);
            uv.push(arc / arcs, end);
          }
        }
        for (let arc = 0; arc < arcs; arc++) {
          const a = arc, b = arc + arcs + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        piece(geometry, 'tile');
      }
    }
    // Continuous under-tile sheet closes the tiny gaps between cover tiles.
    const pitch = Math.atan2(0.25, 0.51);
    const length = Math.hypot(0.25, 0.51);
    piece(new THREE.BoxGeometry(1.2, 0.025, length), 'tile', 0, 1.86, side * 0.255, side * pitch);
  }
}

export function updateShrine(model, time, dt = 1 / 60) {
  const phase = visualSeed(model.id) * 2.7;
  for (const candle of model.candles) candle.material.opacity = 0.37 + Math.sin(time * 8 + phase) * 0.07 + Math.sin(time * 17.3 + phase) * 0.03;
  if (!model.lit) return;
  for (const tip of model.tips) tip.material.opacity = 0.62 + Math.sin(time * 6.2 + phase) * 0.18;
  for (const s of model.smoke) {
    s.t = (s.t + Math.max(0, Math.min(dt, 0.1)) * 0.19) % 1;
    const p = s.t;
    s.sp.position.set(Math.sin(p * 5.8 + time * 0.5 + phase) * 0.06 * p, model.topY + 0.43 + p * 1.05, 0.085 + Math.sin(p * 7 + phase) * 0.025 * p);
    s.sp.scale.set(0.025 + p * 0.14, 0.075 + p * 0.30, 1);
    s.sp.material.opacity = Math.sin(p * Math.PI) * 0.24;
  }
}

// Standalone fictional single-bay miếu, staged for the new quest placement
// contract. This is not Đình Nại Nam/Hải Châu, and not a Buddhist chùa.
export function buildShrineHall(world, site) {
  const low = world.quality === 'low', group = new THREE.Group();
  group.name = `mieu-hu-cau-${site.id}`;
  const parts = new Map();
  const options = {
    stone: { color: 0xa69e8c, map: world.tex.concrete_color, roughness: 0.98 },
    plaster: { color: 0xb8af90, map: world.tex.plaster_color || world.tex.concrete_color, roughness: 0.95 },
    wood: { color: 0x623b2c, roughness: 0.87 },
    red: { color: 0x863c30, roughness: 0.8 },
    tile: { color: 0x675743, roughness: 0.96, side: THREE.DoubleSide },
    brass: { color: 0xa4884b, metalness: 0.38, roughness: 0.73 },
    ceramic: { color: 0xb9c1b5, roughness: 0.52 },
    dark: { color: 0x343c30, roughness: 1 },
  };
  function piece(g, key, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(g);
  }
  const box = (w, h, d, key, x, y, z, rx, ry, rz) => piece(new THREE.BoxGeometry(w, h, d), key, x, y, z, rx, ry, rz);
  const cyl = (r1, r2, h, key, x, y, z) => piece(new THREE.CylinderGeometry(r1, r2, h, low ? 8 : 12), key, x, y, z);
  box(4.50, 0.18, 4.04, 'stone', 0, 0.09, 0);
  // Ground-level approach and shallow threshold avoid inventing a stair/ramp
  // height collision API. Floor top stays at ground datum supplied by B.
  box(3.8, 0.04, 0.35, 'stone', 0, 0.16, 2.04);
  for (const x of [-2.09, 2.09]) box(0.18, 2.81, 3.68, 'plaster', x, 1.585, -0.06);
  box(4.36, 2.81, 0.18, 'plaster', 0, 1.585, -1.81);
  for (const x of [-1.40, 1.40]) {
    cyl(0.09, 0.09, 0.12, 'stone', x, 0.24, 1.51);
    cyl(0.066, 0.078, 2.76, 'red', x, 1.66, 1.51);
    cyl(0.087, 0.087, 0.07, 'brass', x, 0.40, 1.51);
    box(0.14, 0.38, 0.14, 'wood', x + (x < 0 ? 0.11 : -0.11), 2.97, 1.51, 0, 0, x < 0 ? -0.55 : 0.55);
  }
  box(4.30, 0.14, 0.16, 'wood', 0, 3.11, 1.50);
  box(4.30, 0.14, 0.16, 'wood', 0, 3.11, -1.65);
  for (const x of [-1.40, 0, 1.40]) {
    box(0.095, 0.13, 3.24, 'wood', x, 3.15, -0.08);
    for (const side of [-1, 1]) box(0.08, 0.095, 1.75, 'wood', x, 3.48, side * 0.76, side * 0.28);
    box(0.11, 0.43, 0.11, 'wood', x, 3.41, 0);
  }
  // Reuse the same barrel-tile construction with a larger structure, not a
  // scaled-up miniature shrine body. Roof only is transformed here.
  addTiledRoof((geometry, key, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    geometry.scale(4.5, 2.2, 4.5);
    geometry.translate(0, -0.55, 0);
    piece(geometry, key);
  }, low);
  box(4.75, 0.10, 0.13, 'tile', 0, 3.91, 0);
  for (const x of [-2.34, 2.34]) piece(new THREE.TorusGeometry(0.17, 0.047, 5, 10, Math.PI * 1.2), 'ceramic', x, 3.98, 0, 0, x < 0 ? Math.PI : 0);
  const topY = 0.96;
  box(1.88, 0.12, 0.78, 'wood', 0, topY - 0.06, -0.81);
  for (const x of [-0.79, 0.79]) box(0.11, 0.74, 0.12, 'red', x, 0.55, -0.81);
  box(1.45, 0.10, 0.05, 'red', 0, 0.63, -0.44);
  box(0.75, 0.82, 0.07, 'red', 0, 1.43, -1.60);
  for (const x of [-0.39, 0.39]) box(0.03, 0.87, 0.045, 'brass', x, 1.43, -1.55);
  for (const y of [1.00, 1.86]) box(0.81, 0.03, 0.045, 'brass', 0, y, -1.55);
  // Censer and tea bowl composition; no named deity or forged Hán Nôm text.
  cyl(0.13, 0.09, 0.16, 'ceramic', 0, topY + 0.08, -0.68);
  cyl(0.118, 0.118, 0.008, 'dark', 0, topY + 0.164, -0.68);
  for (const x of [-0.09, 0, 0.09]) cyl(0.029, 0.021, 0.05, 'ceramic', x, topY + 0.025, -0.49);
  for (const x of [-0.61, 0.61]) {
    cyl(0.055, 0.075, 0.19, 'ceramic', x, topY + 0.095, -0.97);
    cyl(0.03, 0.027, 0.07, 'ceramic', x, topY + 0.225, -0.97);
  }
  // Uneven damp line around low masonry, restricted to occupied walls.
  for (const x of [-2.00, 2.00]) box(0.012, 0.14, 3.2, 'dark', x, 0.31, -0.12);
  for (const [key, geometries] of parts) {
    const geometry = mergeGeometries(geometries);
    const mesh = new THREE.Mesh(geometry, world.mat(options[key]));
    mesh.name = `hall-${key}`;
    geometry.computeBoundingSphere();
    group.add(mesh);
    for (const g of geometries) g.dispose();
  }
  // Existing incense animation fields and shared textures retain World disposal
  // compatibility. No implicit ritual completion or large-site placement.
  const sticks = new THREE.Group(), smoke = [], tips = [], candles = [];
  for (const x of [-0.03, 0, 0.03]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.32, 4), world.mat({ color: 0x9e6350, roughness: 0.95 }));
    stick.position.set(x, topY + 0.30, 0.085);
    sticks.add(stick);
  }
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: world.tex.smoke, color: 0xbac5c7, depthWrite: false, transparent: true, opacity: 0 }));
    sticks.add(sp); smoke.push({ sp, t: i / (low ? 4 : 7) });
  }
  // Shift the incense's local origin back to the hall table. updateShrine only
  // moves individual smoke sprites, so the group offset remains stable.
  sticks.position.z = -0.765;
  sticks.visible = false;
  group.add(sticks);
  group.position.set(site.x, world.level.heightAt(site.x, site.z) - 0.18, site.z);
  group.rotation.y = Math.atan2(site.nx, site.nz);
  world.add(group);
  const model = { id: site.id, group, sticks, smoke, tips, candles, topY, lit: false, footprint: SHRINE_HALL_FOOTPRINT, siteType: 'fictional-mieu-hall' };
  model.setLit = (on) => { model.lit = Boolean(on); sticks.visible = model.lit; };
  model.update = (time, dt) => updateShrine(model, time, dt);
  return model;
}
