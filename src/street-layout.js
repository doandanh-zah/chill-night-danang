import { CITY, closestSegment } from './geography.js';

// Actual OSM crossing/signal nodes, oriented to their nearest carriageway.
const roads = CITY.roads.filter(
  (r) => !r.bridge && r.width >= 6 && !['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'service'].includes(r.kind),
);
export const STREET_DETAILS = CITY.streetNodes
  .map((node) => {
    const [x, z] = node.point;
    if (x < 20 || x > 1580 || z < 20 || z > 1180) return null;
    let best = null;
    for (const road of roads)
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1],
          b = road.points[i];
        if (
          x < Math.min(a[0], b[0]) - 20 ||
          x > Math.max(a[0], b[0]) + 20 ||
          z < Math.min(a[1], b[1]) - 20 ||
          z > Math.max(a[1], b[1]) + 20
        )
          continue;
        const p = closestSegment(x, z, a, b);
        if (best && p.d >= best.distance) continue;
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.1) continue;
        best = {
          ...node,
          x: p.x,
          z: p.z,
          distance: p.d,
          width: road.width,
          ux: (b[0] - a[0]) / len,
          uz: (b[1] - a[1]) / len,
          road: road.name,
        };
      }
    return best && best.distance < best.width / 2 + 2 ? best : null;
  })
  .filter(Boolean);
