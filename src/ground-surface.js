import { CITY, closestSegment } from './geography.js';
import { onDragonApproach, parkRow } from './street-space.js';

// Top of the rendered city ground (city.js): raised sidewalks and kerbs,
// piers, the riverside park and asphalt sit a few centimetres above y = 0.
// Visual only, for setting items and props on the paving; collision, player
// height, navigation and network state keep Level.heightAt.
export const SURFACE = { kerb: 0.17, paving: 0.14, pier: 0.12, parkWalk: 0.08, lawn: 0.06, asphalt: 0.02, park: 0.015 };
const ROW = 2,
  KERB_HALF = 0.09;

// Edges of every ring, bucketed by 2 m rows of z: a ray cast along +x only
// tests its own row, and an odd crossing count is inside (holes included).
function rows(polygons, pad = 0) {
  const out = new Map();
  for (const polygon of polygons)
    for (const ring of polygon)
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1],
          b = ring[i];
        if (a[0] === b[0] && a[1] === b[1]) continue;
        const r1 = Math.floor((Math.max(a[1], b[1]) + pad) / ROW);
        for (let r = Math.floor((Math.min(a[1], b[1]) - pad) / ROW); r <= r1; r++) {
          if (!out.has(r)) out.set(r, []);
          out.get(r).push(a, b);
        }
      }
  return out;
}
// Pier and park outlines may come open; close them so the parity is exact.
const closed = (p) => (p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1] ? p : [...p, p[0]]);
function within(layer, x, z) {
  const edges = layer.get(Math.floor(z / ROW));
  if (!edges) return false;
  let hit = false;
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i],
      b = edges[i + 1];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}
// Kerbs run along the carriageway outline, except on the Dragon Bridge approach.
function onKerb(layer, x, z) {
  const edges = layer.get(Math.floor(z / ROW));
  if (!edges) return false;
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i],
      b = edges[i + 1];
    if (x < Math.min(a[0], b[0]) - KERB_HALF || x > Math.max(a[0], b[0]) + KERB_HALF) continue;
    if (closestSegment(x, z, a, b).d <= KERB_HALF) return !onDragonApproach(x, z, 0.3);
  }
  return false;
}

let layers = null;
function build() {
  const s = CITY.streets;
  return {
    kerb: rows(s.carriage, KERB_HALF),
    paving: rows([...s.sidewalk, ...s.walking]),
    pier: rows(CITY.piers.map((p) => [closed(p.points)])),
    asphalt: rows(s.asphalt),
    park: rows(CITY.parks.map((p) => [closed(p.points)])),
  };
}

// Height of the highest ground layer drawn at (x, z), or 0 on bare land.
export function pavingHeight(x, z) {
  const L = (layers ||= build());
  if (onKerb(L.kerb, x, z)) return SURFACE.kerb;
  if (within(L.paving, x, z)) return SURFACE.paving;
  if (within(L.pier, x, z)) return SURFACE.pier;
  const row = parkRow(z);
  if (row) {
    if (row.runs.some(([a, b]) => x >= a && x <= b)) return SURFACE.lawn;
    const walkFrom = row.runs.length ? row.runs.at(-1)[1] : row.inland;
    if (row.xr - row.inland > 0.5 && x >= walkFrom && x <= row.xr) return SURFACE.parkWalk;
  }
  if (within(L.asphalt, x, z)) return SURFACE.asphalt;
  if (within(L.park, x, z)) return SURFACE.park;
  return 0;
}
