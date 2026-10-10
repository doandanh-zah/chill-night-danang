import data from './map-data.js';
import { BRIDGE_MODEL } from './config.js';
import { fitBuildingsToRoads } from './building-fit.js';

// APEC's open lattice roof legitimately spans the plaza paths.
export const BUILDING_FIT = fitBuildingsToRoads(data, new Set(['way/1247733893']));
export const CITY = data;
// Same raw OSM, but database v2 adds infill footprints that change collision.
export const MAP_VERSION = `danang-3-${data.sourceSha256.slice(0, 16)}-db${data.version}`;
export const project = (lat, lon) => {
  const r = (6378137 * Math.PI) / 180,
    o = data.origin;
  return [o.x + (lon - o.lon) * r * Math.cos((o.lat * Math.PI) / 180), o.z + (o.lat - lat) * r];
};
export function bounds(points) {
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const [x, z] of points) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  return { x0, z0, x1, z1 };
}
export function inside(x, z, points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}
export function closestSegment(x, z, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    d2 = dx * dx + dz * dz;
  const t = d2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / d2)) : 0;
  return { x: a[0] + dx * t, z: a[1] + dz * t, t, d: Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) };
}
export function roadDistance(x, z, points) {
  let best = { d: Infinity };
  for (let i = 1; i < points.length; i++) {
    const p = closestSegment(x, z, points[i - 1], points[i]);
    if (p.d < best.d) best = p;
  }
  return best;
}
export function bridgeAxis(pattern) {
  const roads = data.roads.filter((r) => r.bridge && pattern.test(r.name));
  if (!roads.length) throw new Error(`Missing OSM bridge: ${pattern}`);
  const points = roads.flatMap((r) => r.points);
  const west = points.reduce((a, b) => (b[0] < a[0] ? b : a)),
    east = points.reduce((a, b) => (b[0] > a[0] ? b : a));
  // Average the two carriageways; don't place the dragon on one traffic lane.
  const wb = points.filter((p) => Math.abs(p[0] - west[0]) < 5),
    eb = points.filter((p) => Math.abs(p[0] - east[0]) < 5);
  const mean = (p) => p.reduce((s, p) => s + p[1], 0) / p.length;
  const a = [west[0], mean(wb)],
    b = [east[0], mean(eb)],
    length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / length,
    uz = (b[1] - a[1]) / length;
  return { a, b, length, ux, uz, cx: (a[0] + b[0]) / 2, cz: (a[1] + b[1]) / 2, angle: -Math.atan2(uz, ux), roads };
}
export const DRAGON_AXIS = bridgeAxis(/Rồng|Dragon/i);
export const HAN_AXIS = bridgeAxis(/Sông Hàn|Song Han|Han River/i);
export const LY_AXIS = bridgeAxis(/Trần Thị Lý|Tran Thi Ly/i);

// Anchor the west deck to street datum, keep the measured source profile and
// join the model's incomplete approaches to the actual OSM road endpoints.
export function dragonFrame() {
  const { profile: P, modelCenterX, k, kz } = BRIDGE_MODEL;
  const { ux, uz, angle } = DRAGON_AXIS;
  const river = CITY.waters.find((w) => w.id === 'relation/1891359');
  const crossings = [];
  for (let s = 0; s <= DRAGON_AXIS.length; s++) {
    const x = DRAGON_AXIS.a[0] + s * ux,
      z = DRAGON_AXIS.a[1] + s * uz;
    if (inside(x, z, river.points)) crossings.push(s);
  }
  if (!crossings.length) throw new Error('Dragon Bridge does not intersect the OSM river');
  const middle = (crossings[0] + crossings.at(-1)) / 2;
  const cx = DRAGON_AXIS.a[0] + ux * middle,
    cz = DRAGON_AXIS.a[1] + uz * middle;
  const offY = (-P.y[0] / 100) * k;
  const local = (x, z) => ({ s: (x - cx) * ux + (z - cz) * uz + modelCenterX, d: -(x - cx) * uz + (z - cz) * ux });
  const world = (s, d = 0) => ({ x: cx + (s - modelCenterX) * ux - d * uz, z: cz + (s - modelCenterX) * uz + d * ux });
  const start = P.x0,
    end = P.x0 + (P.y.length - 1) * P.step;
  const yStart = offY + (P.y[0] / 100) * k,
    yEnd = offY + (P.y.at(-1) / 100) * k;
  const rampWest = Math.max(12, (world(start).x - DRAGON_AXIS.a[0]) / ux);
  const rampEast = Math.max(12, (DRAGON_AXIS.b[0] - world(end).x) / ux);
  const heightAt = (x, z) => {
    const { s, d } = local(x, z);
    // Just past the parapet line (level.js), so walkers beside it stay at street level.
    if (Math.abs(d) > 19 * kz + 0.3) return 0;
    if (s < start - rampWest || s > end + rampEast) return 0;
    if (s < start) return (yStart * (s - start + rampWest)) / rampWest;
    if (s > end) return yEnd * (1 - (s - end) / rampEast);
    const f = (s - start) / P.step,
      i = Math.max(0, Math.min(P.y.length - 2, Math.floor(f))),
      t = Math.max(0, Math.min(1, f - i));
    return offY + ((P.y[i] * (1 - t) + P.y[i + 1] * t) / 100) * k;
  };
  return {
    k,
    theta: 0,
    angle,
    offX: cx - modelCenterX * ux,
    offY,
    offZ: cz - modelCenterX * uz,
    zc: cz,
    halfW: 19 * kz,
    deckX0: world(start).x,
    deckX1: world(end).x,
    start,
    end,
    rampWest,
    rampEast,
    local,
    world,
    heightAt,
  };
}
