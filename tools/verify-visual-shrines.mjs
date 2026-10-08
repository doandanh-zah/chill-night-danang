// Group A: geometry/placement/lifetime checks; does not claim quest validation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { buildShrine, buildShrineHall, SHRINE_FOOTPRINT, SHRINE_HALL_FOOTPRINT, updateShrine } from '../src/shrines.js';
import { generateLevel } from '../src/level.js';
import { navigationClear } from '../src/object-placement.js';

const reports = [];
const fingerprint = (model) => {
  const hash = createHash('sha256');
  model.group.traverse((o) => {
    if (o.geometry) hash.update(Buffer.from(o.geometry.attributes.position.array.buffer));
  });
  return hash.digest('hex');
};
function createWorld(level, quality) {
  const ownedMaterials = [];
  return {
    quality, level, group: new THREE.Group(),
    ownedMaterials,
    tex: { concrete_color: new THREE.Texture(), glowWarm: new THREE.Texture(), smoke: new THREE.Texture() },
    mat: (options) => {
      const material = new THREE.MeshStandardMaterial(options);
      const record = { material, disposed: 0 };
      material.addEventListener('dispose', () => record.disposed++);
      ownedMaterials.push(record);
      return material;
    },
    add(o) { this.group.add(o); },
  };
}
function dispose(world) {
  const geometry = new Set(), materials = new Set();
  world.group.traverse((o) => {
    if (o.geometry) geometry.add(o.geometry);
    if (o.material) materials.add(o.material);
  });
  let count = 0;
  for (const asset of [...geometry, ...materials]) {
    asset.addEventListener('dispose', () => count++);
    asset.dispose();
  }
  assert(world.ownedMaterials.every((record) => record.disposed === 1), 'Referenced and unused standard materials are disposed exactly once');
  assert.equal(count, geometry.size + materials.size, 'All owned GPU assets have a disposal path');
  world.group.clear();
  assert.equal(world.group.children.length, 0);
}
for (const seed of [42, 20261008, 987654]) {
  const L = generateLevel(seed);
  const before = JSON.stringify(L.fuses);
  for (const quality of ['high', 'low']) {
    const world = createWorld(L, quality);
    let triangles = 0, meshes = 0;
    for (const site of L.fuses) {
      const model = buildShrine(world, site);
      model.group.updateMatrixWorld(true);
      assert.equal(model.group.position.y, L.heightAt(site.x, site.z));
      assert.equal(model.group.rotation.y, Math.atan2(site.nx, site.nz));
      assert.deepEqual(model.footprint, SHRINE_FOOTPRINT);
      assert(navigationClear(L, site.x, site.z, 1.3, 1.15, model.group.rotation.y), 'Existing site clearance still fits');
      const pos = { x: site.x + site.nx * 0.8, z: site.z + site.nz * 0.8 };
      const start = { ...pos };
      L.collide(pos, 0.3);
      assert(Math.hypot(pos.x - start.x, pos.z - start.z) < 0.05, 'Interaction approach remains reachable');
      const bounds = new THREE.Box3();
      model.group.traverse((o) => {
        if (!o.isMesh) return;
        const g = o.geometry;
        const p = g.attributes.position;
        const local = model.group.matrixWorld.clone().invert().multiply(o.matrixWorld);
        for (let i = 0; i < p.count; i++) {
          const point = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(local);
          bounds.expandByPoint(point);
          if (point.y <= 1.65) {
            assert(Math.abs(point.x) <= 0.35 + 1e-6 && Math.abs(point.z) <= 0.35 + 1e-6, 'Body at player height fits actual 0.7 square collider');
          }
        }
        triangles += (g.index?.count ?? p.count) / 3;
        meshes++;
      });
      assert(bounds.max.x <= 0.65 && bounds.min.x >= -0.65 && bounds.min.z >= -0.575 && bounds.max.z <= 0.575, 'Full canopy fits clearance');
      assert.equal(model.sticks.visible, false);
      assert.equal(model.lit, false);
      model.setLit(true);
      assert.equal(model.sticks.visible, true);
      updateShrine(model, 14, 1 / 60);
      for (const s of model.smoke) assert(s.sp.material.opacity >= 0 && s.sp.material.opacity <= 0.24);
      model.setLit(false);
      assert.equal(model.sticks.visible, false);
      const duplicate = buildShrine(world, site);
      assert.equal(fingerprint(model), fingerprint(duplicate), 'Geometry is stable per site');
      const slow = buildShrine(world, site), fast = buildShrine(world, site);
      slow.setLit(true); fast.setLit(true);
      for (let i = 0; i < 30; i++) slow.update(i / 30, 1 / 30);
      for (let i = 0; i < 120; i++) fast.update(i / 120, 1 / 120);
      assert(Math.abs(slow.smoke[0].t - fast.smoke[0].t) < 1e-9, 'Smoke speed is frame-rate independent');
    }
    assert(meshes <= L.fuses.length * 10, 'Static detail remains material-batched');
    assert(triangles < (quality === 'low' ? 11000 : 18000), 'Six-site triangle budget');
    assert.equal(JSON.stringify(L.fuses), before, 'Visuals do not complete or mutate gameplay objectives');
    dispose(world);
    reports.push({ seed, quality, sites: L.fuses.length, meshes, triangles });
  }
}
for (const quality of ['high', 'low']) {
  const L = generateLevel(42), world = createWorld(L, quality);
  const [x, z] = L.center(L.spawnCell);
  const small = buildShrine(world, { id: 'shrine-1', style: 'shrine', x, z, nx: 0, nz: 1 });
  const smallCopy = buildShrine(world, { id: 'shrine-1', style: 'shrine', x, z, nx: 0, nz: 1 });
  assert.equal(fingerprint(small), fingerprint(smallCopy), 'String IDs retain deterministic geometry');
  small.setLit(true); small.update(21, 1 / 60);
  small.group.traverse((o) => {
    if (o.geometry?.attributes.color) assert([...o.geometry.attributes.color.array].every(Number.isFinite), 'String ID does not produce NaN patina');
  });
  for (const s of small.smoke) assert(Number.isFinite(s.sp.position.x) && Number.isFinite(s.sp.material.opacity), 'String ID does not produce NaN animation');
  const hall = buildShrineHall(world, { id: 'mieu-hall-1', x, z, nx: 0, nz: 1 });
  assert.equal(hall.footprint, SHRINE_HALL_FOOTPRINT);
  hall.group.updateMatrixWorld(true);
  let triangles = 0, meshes = 0;
  const bounds = new THREE.Box3();
  hall.group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const p = o.geometry.attributes.position;
    const local = hall.group.matrixWorld.clone().invert().multiply(o.matrixWorld);
    triangles += (o.geometry.index?.count ?? p.count) / 3;
    for (let i = 0; i < p.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(local);
      assert([point.x, point.y, point.z].every(Number.isFinite));
      bounds.expandByPoint(point);
      if (point.y > 0.181 && point.y <= 1.65) {
        assert(SHRINE_HALL_FOOTPRINT.colliders.some((c) => point.x >= c.minx - 0.012 && point.x <= c.maxx + 0.012 && point.z >= c.minz - 0.012 && point.z <= c.maxz + 0.012), 'Hall occupied geometry matches proposed local collision boxes');
      }
      if (o.name === 'hall-tile') assert(point.y >= 3.20, 'Roof under-tile transforms stay overhead');
    }
  });
  assert(bounds.min.x >= -2.8 && bounds.max.x <= 2.8 && bounds.min.z >= -2.7 && bounds.max.z <= 2.7, 'Hall canopy fits proposed clearing');
  assert(meshes <= 11 && triangles < 5000, 'Optional hall is material-batched with a limited geometry budget');
  for (const p of [SHRINE_HALL_FOOTPRINT.approach, SHRINE_HALL_FOOTPRINT.interaction]) {
    assert(!SHRINE_HALL_FOOTPRINT.colliders.some((c) => p.x > c.minx - 0.3 && p.x < c.maxx + 0.3 && p.z > c.minz - 0.3 && p.z < c.maxz + 0.3), 'Proposed hall approach/interaction is outside collision boxes');
  }
  hall.setLit(true); hall.update(17, 1 / 60);
  for (const s of hall.smoke) assert(Number.isFinite(s.sp.position.x) && Number.isFinite(s.sp.material.opacity));
  dispose(world);
  reports.push({ quality, optionalHall: true, meshes, triangles, colliderBoxes: SHRINE_HALL_FOOTPRINT.colliders.length });
}
console.log(JSON.stringify({ group: 'A', checks: 'small shrine footprint, approach, deterministic geometry, smoke, visual-only state, disposal', reports }, null, 2));
