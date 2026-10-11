import { CITY, bounds, inside, closestSegment, roadDistance } from './geography.js';
// Infill lots already know their street edge (edge 0, f0→f1); keep the
// nearest-road search to the 4k OSM outlines.
const buildings = CITY.buildings.filter((b) => !b.infill && !b.procedural).map((b) => ({ ...b, box: bounds(b.points) }));
const assigned = new Map();
const homeless = [];
for (const place of CITY.places || []) {
  const [x, z] = place.point;
  let best;
  for (const b of buildings) {
    if (x < b.box.x0 - 14 || x > b.box.x1 + 14 || z < b.box.z0 - 14 || z > b.box.z1 + 14) continue;
    const contained = inside(x, z, b.points);
    for (let i = 1; i < b.points.length; i++) {
      const q = closestSegment(x, z, b.points[i - 1], b.points[i]);
      const score = q.d - (contained ? 100 : 0);
      if ((contained || q.d < 14) && (!best || score < best.score)) best = { id: b.id, edge: i - 1, score, place };
    }
  }
  if (best && !assigned.has(best.id)) assigned.set(best.id, best);
  else homeless.push(place);
}
// OSM shop points with no free mapped footprint go on the closest invented lot
// front within 12 m. The lot is still invented; only the name comes from OSM.
const lotCells = new Map();
for (const lot of CITY.infillLots || []) {
  const edge = lot.frontage?.edge ?? 0, a = lot.points[edge], b = lot.points[edge + 1],
    key = `${Math.floor((a[0] + b[0]) / 64)},${Math.floor((a[1] + b[1]) / 64)}`;
  if (!lotCells.has(key)) lotCells.set(key, []);
  lotCells.get(key).push(lot);
}
for (const place of homeless) {
  const [x, z] = place.point;
  let best = null;
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++)
      for (const lot of lotCells.get(`${Math.floor(x / 32) + dx},${Math.floor(z / 32) + dz}`) || []) {
        if (assigned.has(lot.id)) continue;
        const edge = lot.frontage?.edge ?? 0;
        const d = closestSegment(x, z, lot.points[edge], lot.points[edge + 1]).d;
        if (d < 12 && (!best || d < best.d)) best = { lot, d };
      }
  if (best) assigned.set(best.lot.id, { id: best.lot.id, edge: best.lot.frontage?.edge ?? 0, place });
}
export const FRONTAGES = new Map();
for (const b of buildings) {
  const named = assigned.get(b.id);
  let edge = named?.edge,
    road;
  if (edge === undefined) {
    let distance = Infinity;
    for (let i = 1; i < b.points.length; i++) {
      const a = b.points[i - 1],
        q = b.points[i],
        x = (a[0] + q[0]) / 2,
        z = (a[1] + q[1]) / 2;
      for (const r of CITY.roads) {
        if (r.bridge || !r.name || r.kind === 'service') continue;
        if (!r.points.some((p) => Math.abs(p[0] - x) < 60 && Math.abs(p[1] - z) < 60)) continue;
        const d = roadDistance(x, z, r.points).d - r.width / 2;
        if (d < distance) {
          distance = d;
          edge = i - 1;
          road = r;
        }
      }
    }
  }
  const name = named?.place.name || (b.name && /hotel|khách sạn|bank|ngân hàng|cafe|cà phê/i.test(b.name) ? b.name : null);
  FRONTAGES.set(b.id, { edge: edge ?? 0, name, kind: named?.place.kind || 'residential', road: road?.name || '' });
}
for (const lot of CITY.infillLots || []) {
  const named = assigned.get(lot.id);
  if (lot.frontage || named) FRONTAGES.set(lot.id, { ...lot.frontage, edge: lot.frontage?.edge ?? 0, name: named?.place.name || lot.frontage?.name, kind: named?.place.kind || lot.frontage?.kind || 'residential', road: lot.frontage?.road || '' });
}
export const SIGN_NAMES = [...new Set([...FRONTAGES.values()].map((f) => f.name).filter(Boolean))];
export const SIGN_COLUMNS = 8;
export const SIGN_ROWS = Math.max(1, Math.ceil(SIGN_NAMES.length / SIGN_COLUMNS));
