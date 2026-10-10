import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { generateLevel, BRIDGE, BUILDING, WATER } from '../src/level.js';
import { DRAGON_AXIS, HAN_AXIS, LY_AXIS, CITY, inside } from '../src/geography.js';
import { MonsterAI } from '../src/monsterAI.js';
import { mulberry32 } from '../src/rng.js';
import { createHash } from 'node:crypto';
import { APEC_CENTER, APEC_SUPPORTS, MUSEUM_ROOMS, museumWorld } from '../src/landmark-data.js';
import { BIKE_SIZE, footprintClear, navigationClear } from '../src/object-placement.js';

const fingerprint = (L) =>
  createHash('sha256')
    .update(L.kind)
    .update(L.light)
    .update(JSON.stringify({ f: L.fuses, q: L.quest, h: L.hides, p: L.props, d: L.drops, s: L.spawnCell }))
    .digest('hex');
const river = CITY.waters.find((w) => w.id === 'relation/1891359');
assert(river && river.points.length > 1000, 'Complete river relation is required');
assert(
  CITY.piers.some((p) => inside(1063.8, 396.8, p.points)),
  'Carp landmark must stand on its actual pier',
);
assert(HAN_AXIS.cz < DRAGON_AXIS.cz && LY_AXIS.cz > DRAGON_AXIS.cz, 'Bridge north/south order');
assert(HAN_AXIS.cz < DRAGON_AXIS.cz - 1000 && LY_AXIS.cz > DRAGON_AXIS.cz + 1000, 'Scenery uses real kilometre distances');
for (const seed of [42, 20261008, 987654]) {
  const t = performance.now(),
    L = generateLevel(seed),
    copy = generateLevel(seed);
  assert.equal(fingerprint(L), fingerprint(copy), 'Peers must generate exactly the same gameplay');
  // One ritual site (the mother's shrine); the rest of the story lives in L.quest.
  assert.equal(L.fuses.length, 1);
  assert.equal(L.fuses[0].role, 'mother-shrine');
  assert.equal(L.hides.filter((h) => h.house === undefined).length, 50);
  assert.equal(L.hides.length, 50 + L.interiors.reduce((n, h) => n + h.rooms.length, 0));
  assert(L.isOpen(L.cellAt(...APEC_CENTER)), 'APEC pavilion is open underneath, not a solid box');
  for (const [x, z] of APEC_SUPPORTS) assert.equal(L.kind[L.cellAt(x, z)], BUILDING, 'Pavilion columns block movement');
  for (const [x, z] of MUSEUM_ROOMS) {
    const p = museumWorld(x, z);
    assert.equal(L.kind[L.cellAt(p.x, p.z)], BUILDING, 'Museum rooms share visual/collision footprints');
  }
  const reachable = L.bfs(L.spawnCell);
  assert(reachable[L.cellAt(L.quest.bag.x, L.quest.bag.z)] * 4 >= 40 && reachable[L.cellAt(L.quest.bag.x, L.quest.bag.z)] * 4 <= 260, 'Bag is a river discovery away from the doorstep');
  assert(reachable[L.quest.home.cell] * 4 <= 40, 'House is next to spawn');
  assert(reachable[L.fuses[0].cell] * 4 <= 420, 'Shrine is reachable on the west bank');
  for (const p of [...L.quest.machines, ...L.quest.stations, L.quest.ferry, ...L.quest.ferry.containers, ...L.quest.release])
    assert(reachable[L.cellAt(p.x, p.z)] < 1e9, 'Quest location reachable from spawn');
  const bikes = L.props.filter((p) => p.type === 'bike');
  assert(bikes.length > 30 && bikes.length <= 120);
  for (const p of bikes)
    assert(
      navigationClear(L, p.x, p.z, BIKE_SIZE.width, BIKE_SIZE.depth, p.rot),
      'Complete scooter footprint avoids real walls/water',
    );
  assert(L.drops.length >= 15);
  assert(
    L.drops.some((d) => d.type === 'map' && L.cellDist(d.cell, L.spawnCell) < 6),
    'Starter map is near spawn',
  );
  for (const d of L.drops) {
    assert(reachable[d.cell] < 1e9 && footprintClear(d.x, d.z, 0.7, 0.7), 'Drop is reachable and outside real buildings');
    const p = { x: d.x, z: d.z };
    L.collide(p, 0.7);
    assert(Math.hypot(p.x - d.x, p.z - d.z) < 0.01, 'Pickup approach is clear of props');
  }
  assert(reachable[L.exit.cell] < 1e9, 'Exit reachable from spawn');
  for (const f of L.fuses) {
    assert(reachable[f.cell] < 1e9, 'Shrine reachable');
    const pos = { x: f.x + f.nx * 0.8, z: f.z + f.nz * 0.8 },
      before = { ...pos };
    L.collide(pos, 0.3);
    assert(Math.hypot(pos.x - before.x, pos.z - before.z) < 0.05, 'Shrine interaction approach must be clear');
  }
  for (const h of L.hides) {
    const hideRoutes = h.house === undefined ? reachable : (() => {
      const old = L.interiorUnlocked; L.interiorUnlocked = new Set([h.house]);
      const routes = L.bfs(L.spawnCell); L.interiorUnlocked = old; return routes;
    })();
    assert(hideRoutes[h.cell] < 1e9, 'Hiding spot reachable once its house is unlocked');
    const pos = { x: h.exitX, z: h.exitZ },
      before = { ...pos };
    L.collide(pos, 0.3);
    assert(Math.hypot(pos.x - before.x, pos.z - before.z) < 0.05, 'Hiding exit must not trap a player');
  }
  const frame = L.frame;
  assert.equal(frame.k, 1);
  for (const d of [-10, 10]) {
    let prev = null;
    for (let s = frame.start - frame.rampWest + 3; s < frame.end + frame.rampEast - 3; s += 2) {
      const p = frame.world(s, d),
        cell = L.cellAt(p.x, p.z),
        y = L.heightAt(p.x, p.z);
      assert.equal(L.kind[cell], BRIDGE, 'Both full bridge carriageways connect to the banks');
      assert(Number.isFinite(y) && y >= 0, 'Finite bridge elevation');
      if (prev !== null) assert(Math.abs(y - prev) < 0.35, 'Continuous ramp/profile');
      prev = y;
      const before = { ...p };
      L.collide(p, 0.3, true);
      assert(Math.hypot(before.x - p.x, before.z - p.z) < 0.05, 'Ghost can cross the full bridge');
    }
  }
  const ai = new MonsterAI(L, mulberry32(seed));
  const [x, z] = L.center(L.spawnCell);
  ai.wake([{ x, z }]);
  assert(L.isOpen(L.cellAt(ai.x, ai.z)), 'Ghost wakes on reachable land');
  for (let i = 0; i < 20; i++) assert(L.isOpen(L.cellAt(...Object.values(ai.pickWanderGoal([])))), 'Wander goal is reachable');
  const path = L.path(L.spawnCell, L.exit.cell);
  assert(path && path.every((c) => L.isOpen(c)));
  console.log(
    `seed ${seed}: deterministic, reachable quest chain and shrine, ${L.hides.length} clear hiding exits (including unlocked houses), ${path.length * 4} m spawn→head route, ${(performance.now() - t).toFixed(0)} ms for two builds + checks`,
  );
}
console.log('Map contracts passed. This does not prove physical phone performance or real-device voice.');
