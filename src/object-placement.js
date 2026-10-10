import { CITY, bounds, inside, closestSegment } from './geography.js';
import { APEC, APEC_SUPPORTS, MUSEUM_FOOTPRINTS, rectangle } from './landmark-data.js';

export const BIKE_SIZE = { width: 0.9, depth: 2.12 };
const cells = new Map(),
  step = 32;
const obstacles = [
  ...CITY.buildings.filter((b) => b.id !== APEC.id).map((b) => b.points),
  ...MUSEUM_FOOTPRINTS,
  ...APEC_SUPPORTS.map(([x, z]) => rectangle(x, z, 2.1, 2.1)),
];
for (const points of obstacles) {
  const b = bounds(points),
    item = { points, ...b };
  for (let z = Math.floor(b.z0 / step); z <= Math.floor(b.z1 / step); z++)
    for (let x = Math.floor(b.x0 / step); x <= Math.floor(b.x1 / step); x++) {
      const key = `${x},${z}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(item);
    }
}
function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
function intersects(a, b, c, d) {
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}
// Check the complete oriented footprint against real outlines, not just its cell.
export function footprintClear(x, z, width, depth, angle = 0, margin = 0.16) {
  const p = rectangle(x, z, width + margin * 2, depth + margin * 2, angle),
    b = bounds(p),
    near = new Set();
  for (let iz = Math.floor(b.z0 / step); iz <= Math.floor(b.z1 / step); iz++)
    for (let ix = Math.floor(b.x0 / step); ix <= Math.floor(b.x1 / step); ix++)
      for (const item of cells.get(`${ix},${iz}`) || []) near.add(item);
  for (const q of near) {
    if (q.x1 < b.x0 || q.x0 > b.x1 || q.z1 < b.z0 || q.z0 > b.z1) continue;
    if (p.some((a) => inside(...a, q.points)) || q.points.some((a) => inside(...a, p))) return false;
    for (let i = 1; i < p.length; i++)
      for (let j = 1; j < q.points.length; j++)
        if (
          intersects(p[i - 1], p[i], q.points[j - 1], q.points[j]) ||
          closestSegment(...p[i - 1], q.points[j - 1], q.points[j]).d < 0.01
        )
          return false;
  }
  return true;
}
export function navigationClear(L, x, z, width, depth, angle = 0) {
  const p = rectangle(x, z, width, depth, angle);
  for (let i = 0; i < 4; i++) {
    for (let t = 0; t <= 1; t += 0.25) {
      const px = p[i][0] * (1 - t) + p[i + 1][0] * t,
        pz = p[i][1] * (1 - t) + p[i + 1][1] * t;
      if (!L.isOpen(L.cellAt(px, pz))) return false;
    }
  }
  // Nothing is placed on the raised deck or the fenced-off ground beneath it.
  if (L.heightAt && L.heightAt(x, z) > 0.3) return false;
  if (L.bridgeSolidAt) {
    // Keep a body's width clear of the bridge embankment walls as well.
    const q = rectangle(x, z, width + 0.8, depth + 0.8, angle);
    for (let i = 0; i < 4; i++)
      for (let t = 0; t < 1; t += 0.25)
        if (L.bridgeSolidAt(q[i][0] * (1 - t) + q[i + 1][0] * t, q[i][1] * (1 - t) + q[i + 1][1] * t)) return false;
    if (L.bridgeSolidAt(x, z)) return false;
  }
  return L.isOpen(L.cellAt(x, z)) && footprintClear(x, z, width, depth, angle);
}
export function wallSite(L, cell, nx, nz, width, depth) {
  const [cx, cz] = L.center(cell),
    rot = Math.atan2(nx, nz);
  for (const off of [2 - depth / 2 - 0.25, 0.8, 0.3, 0]) {
    const x = cx - nx * off,
      z = cz - nz * off;
    if (
      navigationClear(L, x, z, width, depth, rot) &&
      navigationClear(L, x + nx * (depth / 2 + 0.8), z + nz * (depth / 2 + 0.8), 0.65, 0.65)
    )
      return { x, z, nx, nz, rot };
  }
  return null;
}
