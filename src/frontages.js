import { CITY, bounds, inside, closestSegment, roadDistance } from './geography.js';
import { fictionalSign } from './web-demo/vietnam/signage.js';
const buildings = CITY.buildings.map((b) => ({ ...b, box: bounds(b.points) }));
const assigned = new Map();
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
}
export const FRONTAGES = new Map();
for (const b of buildings) {
  const named = assigned.get(b.id);
  if (b.frontage) {
    const original = named?.place.name || b.frontage.name;
    const kind = named?.place.kind || b.frontage.kind;
    FRONTAGES.set(b.id, { ...b.frontage, name: original ? fictionalSign(b.id, kind, original) : null, kind });
    continue;
  }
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
  const kind = named?.place.kind || 'residential';
  FRONTAGES.set(b.id, { edge: edge ?? 0, name: name ? fictionalSign(b.id, kind, name) : null, kind, road: road?.name || '' });
}
export const SIGN_NAMES = [...new Set([...FRONTAGES.values()].map((f) => f.name).filter(Boolean))];
export const SIGN_COLUMNS = 8;
export const SIGN_ROWS = Math.max(1, Math.ceil(SIGN_NAMES.length / SIGN_COLUMNS));
