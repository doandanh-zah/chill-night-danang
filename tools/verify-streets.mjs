import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import clip, { area, totalArea, bufferLine, box, overlaps, FOOT, distance } from './street-geometry.mjs';
import { CITY, inside, MAP_VERSION } from '../src/geography.js';
import { exposedBuildingEdges } from '../src/building-massing.js';
import { generateLevel } from '../src/level.js';
const source = JSON.parse(await readFile('public/assets/data/danang-map.json', 'utf8'));
const streets = CITY.streets;
const { layoutSha256, ...body } = streets;
assert.equal(createHash('sha256').update(JSON.stringify(body)).digest('hex'), layoutSha256, 'Bake integrity');
assert.equal(streets.sourceSha256, source.sourceSha256, 'Bake source');
assert(MAP_VERSION.includes(layoutSha256.slice(0, 12)), 'Peers reject another street layout');
const infill = streets.infill.map((b) => [b.points]);
assert.equal(
  new Set(CITY.buildings.map((b) => b.id)).size,
  CITY.buildings.length,
  'Every rendered/colliding house has a unique stable identity',
);
const cars = source.roads.filter((r) => !r.bridge && !FOOT.has(r.kind));
const roadObstacles = cars.map((r) => {
  const p = bufferLine(r.points, r.width / 2 + 3),
    b = box(r.points);
  return { r, p, b: box(p[0]), near: { x0: b.x0 - 35, x1: b.x1 + 35, z0: b.z0 - 35, z1: b.z1 + 35 } };
});
let invadedArea = 0,
  minClearance = Infinity;
for (const b of streets.infill) {
  assert(b.points.length >= 4 && area(b.points) >= 10, 'No degenerate infill');
  assert(!b.holes, 'Generated houses have solid footprints');
  assert(b.points.flat().every(Number.isFinite), 'Finite coordinates');
  assert.deepEqual(b.points[0], b.points.at(-1), 'Closed collision/roof footprint');
  const bb = box(b.points),
    near = roadObstacles.filter((o) => overlaps(bb, o.near)).map((o) => o.r);
  for (const r of near)
    for (let i = 1; i < r.points.length; i++)
      for (const p of b.points) minClearance = Math.min(minClearance, distance(p, r.points[i - 1], r.points[i]) - r.width / 2);
  for (const o of roadObstacles) {
    if (overlaps(bb, o.b)) invadedArea += totalArea(clip.intersection([b.points], o.p));
  }
}
console.log('Full infill footprints checked against streets.');
assert(minClearance >= 2.99, `3 m sidewalks clear: ${minClearance}`);
assert(invadedArea < 0.1, `Infill never enters sidewalks: ${invadedArea} m²`);
const exclusions = [
  ...source.waters.map((w) => [w.points, ...(w.holes || [])]),
  ...source.parks.map((p) => [p.points]),
  ...streets.buildings.map((b) => [b.points]),
];
const overlapGeometry = clip.intersection(infill, exclusions);
const overlap = totalArea(overlapGeometry);
const residualWidth = (p) => {
  const perimeter = p[0].slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[0][i][0], q[1] - p[0][i][1]), 0);
  return (2 * totalArea([p])) / perimeter;
};
const maxResidualWidth = Math.max(0, ...overlapGeometry.map(residualWidth));
console.log('Overlap residual:', overlap, 'max mean width:', maxResidualWidth);
console.log('Water, parks and mapped-building overlap checked.');
assert(overlap < 2 && maxResidualWidth < 0.003, `Only millimetre clipping residuals against mapped buildings/water/parks: ${overlap} m²`);
// Check pairs directly. A single aggregate area cannot distinguish overlap
// from nested holes when thousands of parcel outlines touch at junctions.
const neighbourCells = new Map(),
  neighbours = streets.infill.map((b) => ({ p: [b.points], box: box(b.points) }));
let neighbourOverlap = 0,
  maxNeighbourResidualWidth = 0;
for (let i = 0; i < neighbours.length; i++) {
  const item = neighbours[i],
    bb = item.box,
    near = new Set();
  for (let z = Math.floor(bb.z0 / 32); z <= Math.floor(bb.z1 / 32); z++)
    for (let x = Math.floor(bb.x0 / 32); x <= Math.floor(bb.x1 / 32); x++) {
      const key = `${x},${z}`;
      for (const j of neighbourCells.get(key) || []) near.add(j);
      if (!neighbourCells.has(key)) neighbourCells.set(key, []);
      neighbourCells.get(key).push(i);
    }
  for (const j of near) {
    const q = neighbours[j];
    if (!overlaps(bb, q.box)) continue;
    const intersection = clip.intersection(item.p, q.p);
    neighbourOverlap += totalArea(intersection);
    for (const p of intersection) maxNeighbourResidualWidth = Math.max(maxNeighbourResidualWidth, residualWidth(p));
  }
}
assert(
  neighbourOverlap < 2 && maxNeighbourResidualWidth < 0.003,
  `Neighbours share party walls without occupied overlap: ${neighbourOverlap} m²`,
);
console.log('Neighbour pairs checked.');
// Unequal heights and a subdivided party wall keep the taller exposed part.
const wall = exposedBuildingEdges([
  {
    id: 'a',
    height: 15,
    points: [
      [0, 0],
      [6, 0],
      [6, 10],
      [0, 10],
      [0, 0],
    ],
  },
  {
    id: 'b',
    height: 9,
    points: [
      [6, 0],
      [12, 0],
      [12, 5],
      [6, 5],
      [6, 0],
    ],
  },
  {
    id: 'c',
    height: 12,
    points: [
      [6, 5],
      [12, 5],
      [12, 10],
      [6, 10],
      [6, 5],
    ],
  },
]);
const shared = wall.get('a').filter((e) => e.a[0] === 6 && e.b[0] === 6);
assert.deepEqual(
  shared.map((e) => e.base).sort((a, b) => a - b),
  [9.8, 12.8],
);
assert(!wall.get('b').some((e) => e.a[0] === 6 && e.b[0] === 6), 'Buried walls are not drawn twice');
const L = generateLevel(48271);
const narrowA = L.cellAt(418, 846), narrowB = L.cellAt(422, 846);
assert(!L.neighbours(narrowA).includes(narrowB), 'Navigation cannot cut through a narrow perimeter footprint between open grid centres');
let checked = 0,
  sidewalks = 0;
for (const b of streets.infill.filter((_, i) => i % 11 === 0)) {
  const p = b.points.slice(0, -1),
    x = p.reduce((s, p) => s + p[0], 0) / p.length,
    z = p.reduce((s, p) => s + p[1], 0) / p.length;
  if (x < 12 || x > 1588 || z < 12 || z > 1188 || !inside(x, z, b.points)) continue;
  assert(L.solidAt(x, z), 'Rendered infill blocks movement and sight');
  checked++;
}
for (const b of streets.infill.filter((_, i) => i % 19 === 0)) {
  const i = b.frontage.edge,
    a = b.points[i],
    q = b.points[i + 1],
    len = Math.hypot(q[0] - a[0], q[1] - a[1]);
  if (len < 2) continue;
  let nx = -(q[1] - a[1]) / len,
    nz = (q[0] - a[0]) / len;
  const x = (a[0] + q[0]) / 2,
    z = (a[1] + q[1]) / 2;
  if (inside(x + nx * 0.1, z + nz * 0.1, b.points)) {
    nx = -nx;
    nz = -nz;
  }
  const pos = { x: x + nx * 1.1, z: z + nz * 1.1 };
  if (pos.x < 15 || pos.x > 1585 || pos.z < 15 || pos.z > 1185 || L.heightAt(pos.x, pos.z) > 0.3 || L.bridgeSolidAt(pos.x, pos.z)) continue;
  const before = { ...pos };
  L.collide(pos, 0.3, true);
  // Curved corners / frontage inset fragments may face another house; only
  // an exact asphalt/sidewalk point is a sidewalk traversal assertion.
  const onPaving = streets.sidewalk.some((p) => inside(before.x, before.z, p[0]) && !p.slice(1).some((h) => inside(before.x, before.z, h)));
  if (onPaving) {
    assert(Math.hypot(pos.x - before.x, pos.z - before.z) < 0.05, `Sidewalk collision at ${before.x},${before.z}`);
    sidewalks++;
  }
}
assert(checked > 250 && sidewalks > 100, 'Broad visual/collision sampling across both banks');
// Area-only overlap checks miss hairline spikes that still block a player.
// Seed 42 exercises the west-bank doorway previously crossed by such a spike.
for (const level of [L, generateLevel(42)]) {
  level.interiorUnlocked = new Set(level.interiors.map((h) => h.id));
  for (const h of level.interiors) for (let k = 0; k <= 4; k += 0.15) {
    const before = { x: h.door.x + h.door.nx * k, z: h.door.z + h.door.nz * k }, pos = { ...before };
    level.collide(pos, 0.3);
    assert(Math.hypot(pos.x - before.x, pos.z - before.z) < 0.03, `Clear physical doorway: seed ${level.seed}, house ${h.id}, offset ${k}`);
  }
}
const report = {
  version: MAP_VERSION,
  ...streets.stats,
  coveragePercent: (100 * streets.stats.infillArea) / streets.stats.frontageArea,
  minClearance,
  invadedArea,
  overlap,
  maxResidualWidth,
  neighbourOverlap,
  maxNeighbourResidualWidth,
  collisionSamples: checked,
  sidewalkSamples: sidewalks,
};
await mkdir('raw/verification/streets-after', { recursive: true });
await writeFile('raw/verification/streets-after/geometry-report.json', JSON.stringify(report, null, 2));
// Clear top-down evidence of block rims and protected public spaces.
const path = (points) => 'M' + points.map((p) => p.join(',')).join('L') + 'Z';
const polygon = (p, fill) => `<path d="${p.map(path).join(' ')}" fill="${fill}" fill-rule="evenodd"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200"><rect width="1600" height="1200" fill="#252a2d"/>${source.waters.map((w) => polygon([w.points, ...(w.holes || [])], '#294653')).join('')}${source.parks.map((p) => polygon([p.points], '#445c42')).join('')}${streets.sidewalk.map((p) => polygon(p, '#777468')).join('')}${streets.carriage.map((p) => polygon(p, '#3e4448')).join('')}${streets.buildings.map((b) => polygon([b.points], '#a6aaa8')).join('')}${streets.infill.map((b) => polygon([b.points], '#c59b6b')).join('')}<rect x="16" y="16" width="650" height="48" fill="#171c20"/><text x="30" y="47" fill="white" font-family="sans-serif" font-size="20">OSM buildings: grey · Added terraces: ochre · Sidewalks: beige</text></svg>`;
await writeFile('raw/verification/streets-after/block-plan.svg', svg);
console.log(JSON.stringify(report, null, 2));
