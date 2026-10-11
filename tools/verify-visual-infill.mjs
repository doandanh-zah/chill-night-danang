// Geometric audit of the invented infill lots (node only, no browser):
// every lot stays off street corridors + sidewalks, water, parks, piers, OSM
// footprints and other lots, and the OSM `buildings` array is untouched.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CITY, inside, closestSegment } from '../src/geography.js';

const raw = JSON.parse(await readFile(new URL('../public/assets/data/danang-map.json', import.meta.url), 'utf8'));
assert.equal(raw.buildings.length, CITY.osmBuildingCount, 'OSM buildings array is not mixed with infill on disk');
assert(raw.buildings.every((b) => !String(b.id).startsWith('infill/')), 'No infill ids inside the OSM array');
const lots = CITY.infillLots.filter(b => b.infill); // Legacy scenery outside the baked playable blocks.
assert(lots.length > 10000, `Expected dense infill, got ${lots.length}`);

const hash = (items, boxOf) => {
  const cells = new Map();
  for (const item of items) {
    const [x0, z0, x1, z1] = boxOf(item);
    for (let x = Math.floor(x0 / 32); x <= Math.floor(x1 / 32); x++)
      for (let z = Math.floor(z0 / 32); z <= Math.floor(z1 / 32); z++) {
        const k = `${x},${z}`;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(item);
      }
  }
  return (box) => {
    const out = new Set();
    for (let x = Math.floor(box[0] / 32); x <= Math.floor(box[2] / 32); x++)
      for (let z = Math.floor(box[1] / 32); z <= Math.floor(box[3] / 32); z++) for (const i of cells.get(`${x},${z}`) || []) out.add(i);
    return out;
  };
};
const boxOf = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segDist = (a, b, c, d) =>
  cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
    ? 0
    : Math.min(closestSegment(...a, c, d).d, closestSegment(...b, c, d).d, closestSegment(...c, a, b).d, closestSegment(...d, a, b).d);
// Polygons overlap by more than a 5 cm sliver if a shrunk corner lies inside the other.
const shrink = (pts, k = 0.06) => {
  const c = pts.slice(0, -1).reduce((s, p, _, a) => [s[0] + p[0] / a.length, s[1] + p[1] / a.length], [0, 0]);
  return pts.map(([x, z]) => {
    const d = Math.hypot(x - c[0], z - c[1]) || 1;
    return [x - ((x - c[0]) / d) * k, z - ((z - c[1]) / d) * k];
  });
};
const overlap = (p, q) => {
  const a = shrink(p),
    b = shrink(q);
  if (a.some(([x, z]) => inside(x, z, b)) || b.some(([x, z]) => inside(x, z, a))) return true;
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) if (segDist(a[i - 1], a[i], b[j - 1], b[j]) === 0) return true;
  return false;
};

const segments = [];
for (const r of CITY.roads) {
  const reach = r.bridge ? r.width / 2 + (/Rồng/.test(r.name) ? 22 : 7) : r.width / 2 + 3;
  for (let i = 1; i < r.points.length; i++) segments.push({ a: r.points[i - 1], b: r.points[i], reach, id: r.id });
}
const roadNear = hash(segments, (s) => [Math.min(s.a[0], s.b[0]) - s.reach, Math.min(s.a[1], s.b[1]) - s.reach, Math.max(s.a[0], s.b[0]) + s.reach, Math.max(s.a[1], s.b[1]) + s.reach]);
const osm = CITY.buildings.filter((b) => !b.infill && !b.procedural);
const osmNear = hash(osm, (b) => boxOf(b.points));
const lotNear = hash(lots, (b) => boxOf(b.points));
const river = CITY.waters.find((w) => w.id === 'relation/1891359');
const fails = { road: [], water: [], open: [], osm: [], lot: [] };
let inBox = 0;
for (const lot of lots) {
  const q = lot.points,
    box = boxOf(q);
  if (q.every(([x, z]) => x >= 0 && x <= 1600 && z >= 0 && z <= 1200)) inBox++;
  for (const s of roadNear(box)) {
    const d = Math.min(...[0, 1, 2, 3].map((i) => segDist(q[i], q[i + 1], s.a, s.b)), inside(...s.a, q) ? 0 : Infinity);
    if (d < s.reach - 0.05) fails.road.push([lot.id, s.id, +(s.reach - d).toFixed(2)]);
  }
  const c = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
  for (const w of CITY.waters) if (inside(...c, w.points) && !(w.holes || []).some((h) => inside(...c, h))) fails.water.push(lot.id);
  for (const p of [...CITY.parks, ...CITY.piers]) if (inside(...c, p.points)) fails.open.push(lot.id);
  for (const b of osmNear(box)) if (overlap(q, b.points)) fails.osm.push([lot.id, b.id]);
  for (const o of lotNear(box)) if (o !== lot && o.id < lot.id && overlap(q, o.points)) fails.lot.push([lot.id, o.id]);
}
const report = Object.fromEntries(Object.entries(fails).map(([k, v]) => [k, v.length]));
console.log(JSON.stringify({ lots: lots.length, rows: CITY.infill.rows.length, inPlayableBox: inBox, osmBuildings: osm.length, riverPresent: !!river, failures: report, samples: Object.fromEntries(Object.entries(fails).map(([k, v]) => [k, v.slice(0, 3)])) }, null, 1));
for (const [k, v] of Object.entries(fails)) assert.equal(v.length, 0, `infill lots overlapping ${k}`);
console.log('PASS legacy scenery infill audit; npm run verify:streets checks the new playable block geometry.');
